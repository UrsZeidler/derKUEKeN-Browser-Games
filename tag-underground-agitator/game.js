'use strict';

// =====================================================================
// Konfiguration – alle Stellschrauben für Balancing und Tuning an einem Ort
// =====================================================================

const TILE = 32;                 // Kantenlänge einer Kachel in Pixeln
const SPRAY_DURATION = 2.5;      // Sekunden, bis ein Symbol fertig gesprüht ist
const DEFAULT_PAR_TIME = 180;    // Par-Zeit, falls ein Level keine angibt

const PLAYER = {
    radius: 10,                    // Kollisionsradius
    speed: 100,                    // normales Tempo (px/s)
    sneakSpeed: 45,                // Tempo mit Shift
    sprintSpeed: 180,              // Tempo mit Leertaste
    staminaMax: 100,
    staminaDrain: 33,              // pro Sekunde beim Sprinten
    staminaRegen: 20,              // pro Sekunde Regeneration
    staminaLow: 20,                // unter diesem Wert färbt sich die HUD-Leiste rot
    sprayReach: 1.8,               // × TILE: Distanz, ab der gesprüht werden kann
    sprayHighlight: 2.2,           // × TILE: Distanz der gelben Ziel-Markierung
};

const POLICE = {
    radius: 10,
    viewRange: 220,                // Sichtweite in px
    viewAngleDeg: 70,              // Sichtkegel in Grad
    detectionRise: 70,             // Detektions-Zuwachs pro Sekunde bei Sicht
    detectionFall: 15,             // Detektions-Abbau pro Sekunde ohne Sicht
    noiseRadiusSprint: 100,        // Sprint-Lärm hört der Cop in diesem Radius
    noiseRadiusSpray: 180,         // Sprüh-Lärm hört der Cop in diesem Radius
    noiseRise: 20,                 // Detektions-Zuwachs pro Sekunde durch Lärm
    noiseCap: 70,                  // Lärm allein hebt Detektion höchstens auf diesen Wert
    patrolSpeed: 60,
    alertSpeed: 80,
    chaseSpeed: 140,
    suspiciousSpeed: 50,           // langsames Untersuchen bei Verdacht
    investigateTurnSpeed: 3,       // rad/s Einschwenken auf lastKnown
    backupTurnSpeed: 5,            // rad/s Einschwenken beim Backup-Ruf
    idleTurnSpeed: 0.9,            // rad/s Drehen ohne Verdacht
    postTurnSpeed: 0.6,            // rad/s Wache drehen am Posten
    stationarySpeed: 70,           // zurück zum Posten
    stationaryInvestigateSpeed: 45,
    stationaryAlertSpeed: 80,      // stationärer Cop im 'move'-Modus, ALERT
    stationaryChaseSpeed: 120,     // stationärer Cop im 'move'-Modus, CHASE
    directChaseStopDist: 20,       // Abstand, ab dem direkte Verfolgung stoppt
    waypointSnap: 5,               // Abstand, ab dem ein Waypoint als erreicht gilt
    catchDistance: 22,             // Abstand, bei dem der Spieler im CHASE gefasst wird
    backupRadius: 650,             // Rufweite für Backup
    backupDetection: 90,           // Detektion, auf die gerufene Cops springen
    backupFlashTime: 1.2,          // Dauer der Backup-Ruf-Animation
    stuckTime: 1.5,                // Sekunden ohne Bewegung → Feststecken erkannt
    stuckDistance: 5,              // minimale Bewegung, die als "fortbewegt" zählt
    stuckNudge: 2,                 // Anstoß in Spieler-Richtung beim Feststecken
};

// Passanten: harmlose Zivilisten mit Stimmungswolke
const PEDESTRIAN = {
    radius: 9,
    speed: 55,                     // Grundtempo (px/s), pro Passant leicht variiert
    pauseMin: 1.0,                 // Sekunden Pause am Ziel
    pauseMax: 3.0,
    happyRadius: TILE * 1.6,       // Nähe zu einem gesprühten Symbol, die aufhellt
    happyFlashTime: 1.5,           // Dauer der Aufhell-Animation
};

// Detektionsschwellen → Zustand des Cops
const DETECTION_SUSPICIOUS = 15;
const DETECTION_ALERT = 50;
const DETECTION_CHASE = 100;

const SCORE = {
    perSymbol: 500,
    levelBonus: 1000,
    ghostBonus: 750,               // nie entdeckt worden
    timeFactor: 10,                // Punkte pro verbliebener Par-Sekunde
    perHappyPedestrian: 100,       // Bonus pro aufgehelltem Passanten
    ranks: [[0.9, 'S'], [0.7, 'A'], [0.5, 'B']],  // Anteil der Maximalpunkte
};

const PARTICLES = {
    count: 20,                     // Partikel pro Sprüh-Vorgang
    life: 0.7,                     // Lebensdauer in Sekunden
    minSpeed: 40,
    maxSpeed: 120,
    friction: 0.92,                // Abbremsung pro Frame
    radius: 3,
};

// Optik des Sichtkegels / Raycasts
const SIGHT = {
    raycastStep: 4,                // Abtastabstand des Sicht-Raycast in px
    coneStep: 5,                   // Abtastabstand eines Kegel-Strahls in px
    coneSegments: 24,              // Anzahl Strahlen pro Sichtkegel
};

// Detektions-Vignette (rote Ränder bei hoher Detektion)
const VIGNETTE = {
    start: 20,                     // ab dieser Detektion sichtbar
    maxAlpha: 0.45,
};

// =====================================================================
// Canvas & globale Spielzustände
// =====================================================================

// Level-Dimensionen sind abhängig vom Level (Default = 30×20)
let COLS = 30, ROWS = 20, W = COLS * TILE, H = ROWS * TILE;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

// DOM-Referenzen (einmalig cachen statt jeden Frame suchen)
const ui = {
    overlay: document.getElementById('overlay'),
    hint: document.getElementById('hint'),
    staminaFill: document.getElementById('stamina-fill'),
    symbolsHud: document.getElementById('symbols-hud'),
    scoreHud: document.getElementById('score-hud'),
};

// =====================================================================
// Tile-Schema
// =====================================================================

// Zentrale Tabelle: Zeichen -> Tile-Typ + optionale Nebenwirkungen
const TILE_TYPES = {
    '.': { type: 'floor' },
    '#': { type: 'wall' },
    'S': { type: 'wall', spray: true },   // Wand + Spray-Ziel
    'T': { type: 'trash', hide: true },   // Mülltonne + Versteck
    'B': { type: 'bush' },
    'C': { type: 'crate' },
    'P': { type: 'floor', marker: 'playerStart' },
    'X': { type: 'floor', marker: 'exit' },
};

// =====================================================================
// Spielzustand
// =====================================================================

let state = 'menu';
let level, player, police, pedestrians = [], particles = [], floaters = [];
let currentLevel = 0;
let score = 0;
let symbolsSprayed = 0;
let totalSymbols = 0;
let happyPedestrians = 0;
let levelStartTime = 0;
let elapsedTime = 0;
let ghostBonus = true;
let lastTime = 0;
let pausedAt = 0;
const keys = {};
let lastDetectionState = 0;

// =====================================================================
// Level-Parsing
// =====================================================================

/**
 * Validiert & parst eine Level-Definition.
 * @returns {object} Vollständig aufgelöstes Level in Tile-Koordinaten.
 * @throws {Error} bei ungültiger Definition
 */
function parseLevelDefinition(def) {
    if (!def || typeof def !== 'object') {
        throw new Error('Ungültige Level-Definition');
    }
    if (!Array.isArray(def.map) || def.map.length === 0) {
        throw new Error(`Level "${def.name || '?'}": "map" fehlt oder ist leer`);
    }

    const rows = def.map.length;
    const cols = def.map[0].length;

    for (let r = 0;r < rows;r++) {
        if (typeof def.map[r] !== 'string' || def.map[r].length !== cols) {
            throw new Error(`Level "${def.name || '?'}": Zeile ${r} hat inkonsistente Breite`);
        }
    }

    const tiles = [];
    const sprayWalls = [];
    const hideSpots = [];
    let playerStart = null;
    let exit = null;

    for (let r = 0;r < rows;r++) {
        tiles[r] = [];
        for (let c = 0;c < cols;c++) {
            const ch = def.map[r][c];
            const spec = TILE_TYPES[ch];
            if (!spec) {
                throw new Error(`Level "${def.name || '?'}": unbekanntes Tile "${ch}" bei (${c},${r})`);
            }

            tiles[r][c] = spec.type;

            if (spec.spray) sprayWalls.push({ c, r, sprayed: false });
            if (spec.hide) hideSpots.push({ c, r });

            if (spec.marker === 'playerStart') {
                if (playerStart) throw new Error(`Level "${def.name}": mehrere Spielerstarts (P)`);
                playerStart = { c, r };
            } else if (spec.marker === 'exit') {
                if (exit) throw new Error(`Level "${def.name}": mehrere Ausgänge (X)`);
                exit = { c, r };
            }
        }
    }

    if (!playerStart) throw new Error(`Level "${def.name || '?'}": kein Spielerstart (P)`);
    if (!exit) throw new Error(`Level "${def.name || '?'}": kein Ausgang (X)`);

    return {
        name: def.name || 'Level',
        cols, rows,
        tiles, sprayWalls, hideSpots,
        playerStart, exit,
        police: parsePolice(def, cols, rows, tiles),
        pedestrians: parsePedestrians(def, cols, rows, tiles),
        parTime: typeof def.parTime === 'number' ? def.parTime : DEFAULT_PAR_TIME,
    };
}

function parsePolice(def, cols, rows, tiles) {
    const policeDefs = Array.isArray(def.police) ? def.police : [];

    return policeDefs.map((p, i) => {
        if (!Array.isArray(p.waypoints) || p.waypoints.length === 0) {
            throw new Error(`Level "${def.name || '?'}": Polizist ${i} hat keine Waypoints`);
        }
        p.waypoints.forEach((wp, wi) => {
            if (!Array.isArray(wp) || wp.length < 2) {
                throw new Error(`Level "${def.name || '?'}": Waypoint ${wi} von Polizist ${i} ist ungültig`);
            }
            const [c, r] = wp;
            if (c < 0 || c >= cols || r < 0 || r >= rows) {
                throw new Error(`Level "${def.name || '?'}": Waypoint ${wi} von Polizist ${i} außerhalb der Karte`);
            }
            if (isMovementBlocker(tiles[r][c])) {
                throw new Error(`Level "${def.name || '?'}": Waypoint ${wi} von Polizist ${i} liegt auf einem blockierten Tile (${c},${r})`);
            }
        });

        return {
            waypoints: p.waypoints.map(([c, r]) => ({ c, r })),
            stationary: !!p.stationary,
            onSuspicious: p.onSuspicious === 'move' ? 'move' : 'call',
        };
    });
}

function parsePedestrians(def, cols, rows, tiles) {
    const defs = Array.isArray(def.pedestrians) ? def.pedestrians : [];

    return defs.map((p, i) => {
        if (!Array.isArray(p.waypoints) || p.waypoints.length === 0) {
            throw new Error(`Level "${def.name || '?'}": Passant ${i} hat keine Waypoints`);
        }
        p.waypoints.forEach((wp, wi) => {
            if (!Array.isArray(wp) || wp.length < 2) {
                throw new Error(`Level "${def.name || '?'}": Waypoint ${wi} von Passant ${i} ist ungültig`);
            }
            const [c, r] = wp;
            if (c < 0 || c >= cols || r < 0 || r >= rows) {
                throw new Error(`Level "${def.name || '?'}": Waypoint ${wi} von Passant ${i} außerhalb der Karte`);
            }
            if (isMovementBlocker(tiles[r][c])) {
                throw new Error(`Level "${def.name || '?'}": Waypoint ${wi} von Passant ${i} liegt auf einem blockierten Tile (${c},${r})`);
            }
        });
        return { waypoints: p.waypoints.map(([c, r]) => ({ c, r })) };
    });
}

// =====================================================================
// Level laden
// =====================================================================

function loadLevel(idx) {
    const def = LEVELS[idx];
    if (!def) throw new Error(`Level ${idx} existiert nicht`);

    const parsed = parseLevelDefinition(def);
    applyLevelDimensions(parsed);

    currentLevel = idx;
    level = {
        name: parsed.name,
        tiles: parsed.tiles,
        sprayWalls: parsed.sprayWalls,
        exit: parsed.exit,
        parTime: parsed.parTime,
    };

    buildWalkGrid();

    player = {
        x: parsed.playerStart.c * TILE + TILE / 2,
        y: parsed.playerStart.r * TILE + TILE / 2,
        r: PLAYER.radius,
        stamina: PLAYER.staminaMax,
        sneak: false, sprint: false, spraying: false, sprayProgress: 0,
        sprayTarget: null, hidden: false, facing: { x: 1, y: 0 },
    };

    police = parsed.police.map(createCop);
    pedestrians = parsed.pedestrians.map(createPedestrian);

    totalSymbols = parsed.sprayWalls.length;
    symbolsSprayed = 0;
    happyPedestrians = 0;
    score = 0;
    ghostBonus = true;
    particles = [];
    floaters = [];
    elapsedTime = 0;
    levelStartTime = performance.now();
    lastDetectionState = 0;
    stopSpraySound();
}

function applyLevelDimensions(parsed) {
    COLS = parsed.cols;
    ROWS = parsed.rows;
    W = COLS * TILE;
    H = ROWS * TILE;
    if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
    }
}

function createCop(def) {
    const start = def.waypoints[0];
    const postX = start.c * TILE + TILE / 2;
    const postY = start.r * TILE + TILE / 2;

    return {
        x: postX, y: postY,
        waypoints: def.waypoints.map(w => ({
            x: w.c * TILE + TILE / 2,
            y: w.r * TILE + TILE / 2,
        })),
        wpIndex: def.waypoints.length > 1 ? 1 : 0,
        angle: 0,
        state: 'PATROL',
        detection: 0,
        viewRange: POLICE.viewRange,
        viewAngle: Math.PI * POLICE.viewAngleDeg / 180,
        stationary: def.stationary,
        onSuspicious: def.onSuspicious,
        post: { x: postX, y: postY },
        canSeePlayer: false,
        lastKnown: null,
        path: null, pathIndex: 0, pathTargetKey: '',
        lastProgress: null,
        backupCalled: false,
        backupFlash: 0,
    };
}

function createPedestrian(def) {
    const start = def.waypoints[0];
    const x = start.c * TILE + TILE / 2;
    const y = start.r * TILE + TILE / 2;

    return {
        x, y,
        r: PEDESTRIAN.radius,
        waypoints: def.waypoints.map(w => ({
            x: w.c * TILE + TILE / 2,
            y: w.r * TILE + TILE / 2,
        })),
        targetIndex: def.waypoints.length > 1 ? 1 : 0,
        angle: 0,
        speed: PEDESTRIAN.speed * (0.85 + Math.random() * 0.3),
        pauseTimer: 0,
        happy: false,
        happyTimer: 0,
        path: null, pathIndex: 0, pathTargetKey: '',
    };
}

// =====================================================================
// Kollision & Raycast
// =====================================================================

function tileAt(px, py) {
    const c = Math.floor(px / TILE), r = Math.floor(py / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return 'wall';
    return level.tiles[r][c];
}

function isMovementBlocker(t) { return t === 'wall' || t === 'trash' || t === 'crate'; }
function isSightBlocker(t) { return t === 'wall' || t === 'trash' || t === 'crate' || t === 'bush'; }

function circleHitsWall(x, y, radius) {
    const minC = Math.floor((x - radius) / TILE), maxC = Math.floor((x + radius) / TILE);
    const minR = Math.floor((y - radius) / TILE), maxR = Math.floor((y + radius) / TILE);
    for (let r = minR;r <= maxR;r++) {
        for (let c = minC;c <= maxC;c++) {
            if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return true;
            if (!isMovementBlocker(level.tiles[r][c])) continue;
            const tx = c * TILE, ty = r * TILE;
            const cx = Math.max(tx, Math.min(x, tx + TILE));
            const cy = Math.max(ty, Math.min(y, ty + TILE));
            const dx = x - cx, dy = y - cy;
            if (dx * dx + dy * dy < radius * radius) return true;
        }
    }
    return false;
}

function raycastBlocked(x1, y1, x2, y2) {
    if (isSightBlocker(tileAt(x2, y2))) return true;
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return false;
    const steps = Math.ceil(dist / SIGHT.raycastStep);
    for (let i = 1;i < steps;i++) {
        const t = i / steps;
        if (isSightBlocker(tileAt(x1 + dx * t, y1 + dy * t))) return true;
    }
    return false;
}

function castRay(x, y, angle, maxDist) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let d = 0;d < maxDist;d += SIGHT.coneStep) {
        if (isSightBlocker(tileAt(x + dx * d, y + dy * d))) return d;
    }
    return maxDist;
}

// =====================================================================
// Bewegungs- & Winkel-Helfer
// =====================================================================

// Kürzester Winkelunterschied zwischen zwei Winkeln (-π … π)
function angleDiff(a, b) {
    let diff = a - b;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff;
}

// Dreht eine Entität schrittweise auf einen Zielwinkel,
// gibt den verbleibenden Winkelabstand zurück.
function turnTowards(entity, targetAngle, maxTurn) {
    const diff = angleDiff(targetAngle, entity.angle);
    entity.angle += Math.sign(diff) * Math.min(Math.abs(diff), maxTurn);
    return Math.abs(diff);
}

// Bewegung mit Wandkollision, Achse für Achse.
// Der Weg wird in Teilschritte von maximal radius/2 zerlegt,
// damit bei hohen Geschwindigkeiten nichts durch Wände tunneln kann.
function moveWithCollision(entity, nx, ny, step, radius) {
    const maxStep = radius * 0.5;
    while (step > 0) {
        const s = Math.min(step, maxStep);
        if (!circleHitsWall(entity.x + nx * s, entity.y, radius)) entity.x += nx * s;
        if (!circleHitsWall(entity.x, entity.y + ny * s, radius)) entity.y += ny * s;
        step -= s;
    }
}

// =====================================================================
// Pathfinding (BFS auf dem Tile-Grid)
// =====================================================================

let walkGrid = null;

function buildWalkGrid() {
    walkGrid = [];
    for (let r = 0;r < ROWS;r++) {
        walkGrid[r] = [];
        for (let c = 0;c < COLS;c++) {
            walkGrid[r][c] = !isMovementBlocker(level.tiles[r][c]);
        }
    }
}

/** BFS auf dem Tile-Grid. Gibt Pfad als [{c,r}, …] zurück (ohne Start, mit Ziel). */
function findPath(sc, sr, tc, tr) {
    if (sc === tc && sr === tr) return [];
    if (!walkGrid[sr]?.[sc] || !walkGrid[tr]?.[tc]) return null;

    const startKey = `${sc},${sr}`;
    const queue = [{ c: sc, r: sr }];
    const visited = new Set([startKey]);
    const parent = new Map();

    while (queue.length) {
        const { c, r } = queue.shift();
        if (c === tc && r === tr) {
            const path = [];
            let key = `${tc},${tr}`;
            while (key !== startKey) {
                const [pc, pr] = key.split(',').map(Number);
                path.unshift({ c: pc, r: pr });
                key = parent.get(key);
                if (key === undefined) break;
            }
            return path;
        }
        for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const nc = c + dc, nr = r + dr;
            if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
            if (!walkGrid[nr][nc]) continue;
            const k = `${nc},${nr}`;
            if (visited.has(k)) continue;
            visited.add(k);
            parent.set(k, `${c},${r}`);
            queue.push({ c: nc, r: nr });
        }
    }
    return null;
}

function tileKeyOf(x, y) {
    return Math.floor(x / TILE) + ',' + Math.floor(y / TILE);
}

/** Weltkoordinaten-Pfad zwischen zwei Punkten. */
function computePathTo(fromX, fromY, toX, toY) {
    const sc = Math.floor(fromX / TILE), sr = Math.floor(fromY / TILE);
    const tc = Math.floor(toX / TILE), tr = Math.floor(toY / TILE);
    const tilePath = findPath(sc, sr, tc, tr);
    if (!tilePath) return null;
    return tilePath.map(p => ({ x: p.c * TILE + TILE / 2, y: p.r * TILE + TILE / 2 }));
}

function resetPath(entity) {
    entity.path = null;
    entity.pathTargetKey = '';
}

// Folgt einem berechneten Pfad zum Ziel; berechnet ihn bei Bedarf neu.
function followPathTo(entity, target, speed, dt) {
    const key = tileKeyOf(target.x, target.y);
    if (!entity.path || entity.pathTargetKey !== key) {
        entity.path = computePathTo(entity.x, entity.y, target.x, target.y);
        entity.pathIndex = 0;
        entity.pathTargetKey = key;
    }

    if (entity.path && entity.pathIndex < entity.path.length) {
        const node = entity.path[entity.pathIndex];
        if (moveTowards(entity, node.x, node.y, speed, dt)) entity.pathIndex++;
    } else {
        moveTowards(entity, target.x, target.y, speed, dt);
    }
}

// Bewegt eine Entität direkt auf einen Punkt zu (mit Kollision).
// true = Ziel erreicht.
function moveTowards(entity, tx, ty, speed, dt) {
    const dx = tx - entity.x, dy = ty - entity.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return true;

    entity.angle = Math.atan2(dy, dx);
    if (dist < 3) return true;

    moveWithCollision(entity, dx / dist, dy / dist, speed * dt, entity.r || POLICE.radius);
    return false;
}

// =====================================================================
// Spieler
// =====================================================================

function playerInput() {
    return {
        dx: (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0),
        dy: (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0),
    };
}

function regenStamina(dt) {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
}

function cancelSpray() {
    player.spraying = false;
    player.sprayProgress = 0;
    player.sprayTarget = null;
    stopSpraySound();
}

function updatePlayer(dt) {
    const { dx, dy } = playerInput();
    const moving = dx !== 0 || dy !== 0;

    if (player.spraying) {
        if (!keys['e'] || moving) {
            cancelSpray();
        } else {
            player.sprayProgress += dt;
            if (player.sprayProgress >= SPRAY_DURATION) completeSpray();
        }
        return;
    }

    if (keys['e'] && !player.hidden) {
        const target = findSprayTarget();
        if (target) {
            player.spraying = true;
            player.sprayTarget = target;
            player.sprayProgress = 0;
            startSpraySound();
            return;
        }
    }

    if (player.hidden) {
        if (moving) {
            player.hidden = false;
        } else {
            regenStamina(dt);
            return;
        }
    }

    if (!moving) {
        regenStamina(dt);
        return;
    }

    const len = Math.hypot(dx, dy);
    player.facing = { x: dx / len, y: dy / len };

    let speed = PLAYER.speed;
    player.sneak = false;
    player.sprint = false;
    if (keys['shift']) {
        speed = PLAYER.sneakSpeed;
        player.sneak = true;
    } else if (keys[' '] && player.stamina > 0) {
        speed = PLAYER.sprintSpeed;
        player.sprint = true;
        player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    }
    if (!player.sprint) regenStamina(dt);

    moveWithCollision(player, player.facing.x, player.facing.y, speed * dt, player.r);
}

function findSprayTarget() {
    let best = null;
    let bestDist = Infinity;
    for (const sw of level.sprayWalls) {
        if (sw.sprayed) continue;
        const cx = sw.c * TILE + TILE / 2, cy = sw.r * TILE + TILE / 2;
        const dist = Math.hypot(player.x - cx, player.y - cy);
        if (dist < TILE * PLAYER.sprayReach && dist < bestDist) {
            best = sw;
            bestDist = dist;
        }
    }
    return best;
}

function completeSpray() {
    const target = player.sprayTarget;
    target.sprayed = true;
    cancelSpray();

    symbolsSprayed++;
    score += SCORE.perSymbol;
    playSound('spray_complete');

    spawnSprayParticles(target.c * TILE + TILE / 2, target.r * TILE + TILE / 2);
}

function spawnBurst(cx, cy, color) {
    for (let i = 0;i < PARTICLES.count;i++) {
        const a = Math.random() * Math.PI * 2;
        const s = PARTICLES.minSpeed + Math.random() * (PARTICLES.maxSpeed - PARTICLES.minSpeed);
        particles.push({
            x: cx, y: cy,
            vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: PARTICLES.life, maxLife: PARTICLES.life,
            color,
        });
    }
}

function spawnSprayParticles(cx, cy) {
    spawnBurst(cx, cy, COLORS.sprayGlow);
}

function spawnHappyParticles(cx, cy) {
    spawnBurst(cx, cy, '#ffd24d');
}

function toggleHide() {
    if (state !== 'playing' || player.spraying) return;
    if (player.hidden) {
        player.hidden = false;
        return;
    }
    if (hasAdjacentTile('trash')) player.hidden = true;
}

function hasAdjacentTile(type) {
    const c = Math.floor(player.x / TILE), r = Math.floor(player.y / TILE);
    for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nc = c + dc, nr = r + dr;
        if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && level.tiles[nr][nc] === type) return true;
    }
    return false;
}

// =====================================================================
// Passanten-KI
// =====================================================================

function updatePedestrians(dt) {
    for (const ped of pedestrians) {
        if (ped.happyTimer > 0) ped.happyTimer = Math.max(0, ped.happyTimer - dt);

        // Aufhell-Check läuft immer – auch während einer Pause.
        checkPedestrianHappy(ped);

        if (ped.pauseTimer > 0) {
            ped.pauseTimer -= dt;
            continue;
        }

        const target = ped.waypoints[ped.targetIndex];
        followPathTo(ped, target, ped.speed, dt);

        if (Math.hypot(target.x - ped.x, target.y - ped.y) < TILE * 0.45) {
            ped.pauseTimer = PEDESTRIAN.pauseMin
                + Math.random() * (PEDESTRIAN.pauseMax - PEDESTRIAN.pauseMin);
            pickNewTarget(ped);
        }
    }
}

function pickNewTarget(ped) {
    const n = ped.waypoints.length;
    if (n <= 1) return;

    let idx = ped.targetIndex;
    let guard = 0;
    while (idx === ped.targetIndex && guard++ < 20) {
        idx = Math.floor(Math.random() * n);
    }
    ped.targetIndex = idx;
    resetPath(ped);
}

// Passant kommt an ein bereits gesprühtes Symbol heran → froh machen.
function checkPedestrianHappy(ped) {
    if (ped.happy) return;

    for (const sw of level.sprayWalls) {
        if (!sw.sprayed) continue;
        const cx = sw.c * TILE + TILE / 2;
        const cy = sw.r * TILE + TILE / 2;
        if (Math.hypot(ped.x - cx, ped.y - cy) < PEDESTRIAN.happyRadius) {
            makePedestrianHappy(ped);
            return;
        }
    }
}

function makePedestrianHappy(ped) {
    ped.happy = true;
    ped.happyTimer = PEDESTRIAN.happyFlashTime;
    happyPedestrians++;

    score += SCORE.perHappyPedestrian;

    playSound('pedestrian_happy');
    spawnHappyParticles(ped.x, ped.y);
    floaters.push({
        x: ped.x, y: ped.y - 22,
        text: '+' + SCORE.perHappyPedestrian,
        life: 1.3, maxLife: 1.3, vy: -28,
    });
}

// =====================================================================
// Polizei-KI
// =====================================================================

function updatePolice(dt) {
    let maxDet = 0;

    for (const cop of police) {
        updatePerception(cop);
        updateDetection(cop, dt);
        applyDetectionState(cop);

        if (cop.backupFlash > 0) {
            cop.backupFlash = Math.max(0, cop.backupFlash - dt);
        }

        maxDet = Math.max(maxDet, cop.detection);

        if (cop.stationary) {
            updateStationaryCop(cop, dt);
            continue;
        }

        updatePatrollingCop(cop, dt);
        handleStuck(cop, dt);
    }

    if (maxDet >= DETECTION_ALERT && lastDetectionState < DETECTION_ALERT) playSound('alert');
    lastDetectionState = maxDet;
}

// Prüft, ob der Cop den Spieler sieht (Sichtweite, Kegel, Raycast)
function updatePerception(cop) {
    cop.canSeePlayer = false;
    if (player.hidden) return;

    const dx = player.x - cop.x, dy = player.y - cop.y;
    if (Math.hypot(dx, dy) >= cop.viewRange) return;
    if (Math.abs(angleDiff(Math.atan2(dy, dx), cop.angle)) >= cop.viewAngle / 2) return;
    if (raycastBlocked(cop.x, cop.y, player.x, player.y)) return;

    cop.canSeePlayer = true;
    cop.lastKnown = { x: player.x, y: player.y };
}

// Detektion erhöhen/senken, Lärm berücksichtigen
function updateDetection(cop, dt) {
    if (cop.canSeePlayer) {
        cop.detection = Math.min(DETECTION_CHASE, cop.detection + POLICE.detectionRise * dt);
    } else {
        cop.detection = Math.max(0, cop.detection - POLICE.detectionFall * dt);
    }

    if (player.hidden) return;

    const noiseRadius = player.sprint ? POLICE.noiseRadiusSprint
        : (player.spraying ? POLICE.noiseRadiusSpray : 0);
    if (noiseRadius === 0) return;

    const d = Math.hypot(player.x - cop.x, player.y - cop.y);
    if (d < noiseRadius && cop.detection < POLICE.noiseCap) {
        cop.detection = Math.min(POLICE.noiseCap, cop.detection + POLICE.noiseRise * dt);
    }
}

// Zustand aus dem Detektionswert ableiten
function applyDetectionState(cop) {
    if (cop.detection >= DETECTION_CHASE) cop.state = 'CHASE';
    else if (cop.detection >= DETECTION_ALERT) cop.state = 'ALERT';
    else if (cop.detection >= DETECTION_SUSPICIOUS) cop.state = 'SUSPICIOUS';
    else cop.state = 'PATROL';

    if (cop.state === 'ALERT' || cop.state === 'CHASE') ghostBonus = false;
}

// Auf lastKnown einschwenken; optional langsam hingehen.
// usedBy: stationäre Cops (SUSPICIOUS) und patrouillierende Cops (SUSPICIOUS)
function investigate(cop, dt, { turnSpeed, moveSpeed, mayMove }) {
    if (!cop.lastKnown) {
        cop.angle += POLICE.idleTurnSpeed * dt;
        return;
    }

    const dx = cop.lastKnown.x - cop.x, dy = cop.lastKnown.y - cop.y;
    const remaining = turnTowards(cop, Math.atan2(dy, dx), turnSpeed * dt);

    if (mayMove && remaining < Math.PI / 3) {
        const d = Math.hypot(dx, dy);
        if (d > TILE) {
            moveWithCollision(cop, dx / d, dy / d, moveSpeed * dt, POLICE.radius);
        }
    }
}

// Aktive Verfolgung: bei Sichtkontakt direkt, sonst über Pfad zum lastKnown.
// alertSpeed/chaseSpeed gelten für den jeweiligen Zustand.
function chaseLastKnown(cop, dt, alertSpeed, chaseSpeed) {
    const speed = cop.state === 'CHASE' ? chaseSpeed : alertSpeed;

    if (cop.canSeePlayer) {
        const dx = player.x - cop.x, dy = player.y - cop.y;
        const dist = Math.hypot(dx, dy);
        cop.angle = Math.atan2(dy, dx);
        if (dist > POLICE.directChaseStopDist) {
            moveWithCollision(cop, dx / dist, dy / dist, speed * dt, POLICE.radius);
        }
        return;
    }

    if (cop.lastKnown) followPathTo(cop, cop.lastKnown, speed, dt);
}

// =====================================================================
// Stationäre Cops (Posten ohne Route)
// =====================================================================

function updateStationaryCop(cop, dt) {
    const moveMode = cop.onSuspicious === 'move';
    const distToPost = Math.hypot(cop.post.x - cop.x, cop.post.y - cop.y);

    if (cop.state === 'PATROL') {
        cop.backupCalled = false;
        if (distToPost > 8) {
            followPathTo(cop, cop.post, POLICE.stationarySpeed, dt);
        } else {
            cop.angle += POLICE.postTurnSpeed * dt;
            resetPath(cop);
        }
    } else if (cop.state === 'SUSPICIOUS') {
        investigate(cop, dt, {
            turnSpeed: POLICE.investigateTurnSpeed,
            moveSpeed: POLICE.stationaryInvestigateSpeed,
            mayMove: moveMode,
        });
        resetPath(cop);
    } else if (cop.state === 'ALERT' || cop.state === 'CHASE') {
        if (!moveMode) {
            // 'call'-Modus: am Posten bleiben, hingucken, Backup rufen
            faceLastKnown(cop, dt, POLICE.backupTurnSpeed);
            if (!cop.backupCalled) {
                callBackup(cop);
                cop.backupCalled = true;
            }
            resetPath(cop);
        } else {
            // 'move'-Modus: aktiv verfolgen wie ein normaler Cop
            chaseLastKnown(cop, dt, POLICE.stationaryAlertSpeed, POLICE.stationaryChaseSpeed);
        }
    }
}

function faceLastKnown(cop, dt, turnSpeed) {
    if (!cop.lastKnown) return;
    turnTowards(cop, Math.atan2(cop.lastKnown.y - cop.y, cop.lastKnown.x - cop.x), turnSpeed * dt);
}

// =====================================================================
// Patrouillierende Cops
// =====================================================================

function updatePatrollingCop(cop, dt) {
    let movementHandled = false;

    // Direkte Verfolgung bei Sichtkontakt
    if (cop.canSeePlayer && cop.state !== 'PATROL') {
        movementHandled = directChase(cop, dt);
    }

    // Verdacht: hinschauen und langsam untersuchen
    if (!movementHandled && cop.state === 'SUSPICIOUS') {
        investigate(cop, dt, {
            turnSpeed: POLICE.investigateTurnSpeed,
            moveSpeed: POLICE.suspiciousSpeed,
            mayMove: true,
        });
        resetPath(cop);
        movementHandled = true;
    }

    // PATROL / ALERT / CHASE ohne Sicht → Pathfinding
    if (!movementHandled) {
        let target = null;
        let speed = POLICE.patrolSpeed;
        if (cop.state === 'PATROL') {
            target = cop.waypoints[cop.wpIndex];
        } else if (cop.lastKnown) {
            target = cop.lastKnown;
            speed = cop.state === 'CHASE' ? POLICE.chaseSpeed : POLICE.alertSpeed;
        }
        if (target) {
            followPathTo(cop, target, speed, dt);
            if (cop.state === 'PATROL') advanceWaypoint(cop);
        }
    }
}

// Direkte Verfolgung des Spielers bei Sichtkontakt.
// true = Bewegung wurde hier abgehandelt.
function directChase(cop, dt) {
    const speed = cop.state === 'CHASE' ? POLICE.chaseSpeed : POLICE.alertSpeed;
    const dx = player.x - cop.x, dy = player.y - cop.y;
    const dist = Math.hypot(dx, dy);
    cop.angle = Math.atan2(dy, dx);

    if (dist <= POLICE.directChaseStopDist) return true;

    const beforeX = cop.x, beforeY = cop.y;
    moveWithCollision(cop, dx / dist, dy / dist, speed * dt, POLICE.radius);

    if (cop.x !== beforeX || cop.y !== beforeY) {
        resetPath(cop);
        return true;
    }
    return false;
}

function advanceWaypoint(cop) {
    const wp = cop.waypoints[cop.wpIndex];
    if (Math.hypot(wp.x - cop.x, wp.y - cop.y) < POLICE.waypointSnap) {
        cop.wpIndex = (cop.wpIndex + 1) % cop.waypoints.length;
        resetPath(cop);
    }
}

// Erkennt Feststecken und befreit den Cop (kleiner Anstoß + neuer Weg)
function handleStuck(cop, dt) {
    if (!cop.lastProgress) cop.lastProgress = { x: cop.x, y: cop.y, timer: 0 };

    const movedDist = Math.hypot(cop.x - cop.lastProgress.x, cop.y - cop.lastProgress.y);
    if (movedDist > POLICE.stuckDistance) {
        cop.lastProgress.x = cop.x;
        cop.lastProgress.y = cop.y;
        cop.lastProgress.timer = 0;
        return;
    }

    cop.lastProgress.timer += dt;
    if (cop.lastProgress.timer <= POLICE.stuckTime) return;

    resetPath(cop);
    cop.lastProgress.timer = 0;
    cop.lastProgress.x = cop.x;
    cop.lastProgress.y = cop.y;

    if (cop.state === 'PATROL') {
        cop.wpIndex = (cop.wpIndex + 1) % cop.waypoints.length;
    }

    const ax = Math.sign(player.x - cop.x), ay = Math.sign(player.y - cop.y);
    if (ax !== 0 && !circleHitsWall(cop.x + ax * POLICE.stuckNudge, cop.y, POLICE.radius)) cop.x += ax * POLICE.stuckNudge;
    if (ay !== 0 && !circleHitsWall(cop.x, cop.y + ay * POLICE.stuckNudge, POLICE.radius)) cop.y += ay * POLICE.stuckNudge;
}

// Backup rufen: nahe Cops auf lastKnown umlenken
function callBackup(cop) {
    if (!cop.lastKnown) return;

    for (const other of police) {
        if (other === cop || other.stationary) continue;
        const d = Math.hypot(other.x - cop.x, other.y - cop.y);
        if (d > POLICE.backupRadius) continue;
        // Nur Cops umlenken, die nicht schon aktiv jagen
        if (other.state === 'PATROL' || other.state === 'SUSPICIOUS') {
            other.detection = Math.max(other.detection, POLICE.backupDetection);
            other.lastKnown = { x: cop.lastKnown.x, y: cop.lastKnown.y };
        }
    }

    cop.backupFlash = POLICE.backupFlashTime;
}

// =====================================================================
// Partikel & Punkte-Popups
// =====================================================================

function updateParticles(dt) {
    for (let i = particles.length - 1;i >= 0;i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= PARTICLES.friction;
        p.vy *= PARTICLES.friction;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function updateFloaters(dt) {
    for (let i = floaters.length - 1;i >= 0;i--) {
        const f = floaters[i];
        f.y += f.vy * dt;
        f.vy *= 0.96;
        f.life -= dt;
        if (f.life <= 0) floaters.splice(i, 1);
    }
}

// =====================================================================
// Sieg / Niederlage
// =====================================================================

function checkWinLose() {
    if (symbolsSprayed >= totalSymbols) {
        const ex = level.exit.c * TILE + TILE / 2, ey = level.exit.r * TILE + TILE / 2;
        if (Math.hypot(player.x - ex, player.y - ey) < TILE) {
            winLevel();
            return;
        }
    }
    for (const cop of police) {
        if (cop.state === 'CHASE' && Math.hypot(player.x - cop.x, player.y - cop.y) < POLICE.catchDistance) {
            loseLevel();
            return;
        }
    }
}

function winLevel() {
    state = 'won';
    stopSpraySound();
    playSound('win');

    const parTime = level.parTime ?? DEFAULT_PAR_TIME;
    const timeBonus = Math.max(0, Math.floor((parTime - elapsedTime) * SCORE.timeFactor));
    const ghost = ghostBonus ? SCORE.ghostBonus : 0;
    const happyBonus = happyPedestrians * SCORE.perHappyPedestrian;
    score += SCORE.levelBonus + timeBonus + ghost;
    const rank = getRank(score);

    showOverlay(`
    <h1>Geschafft!</h1>
    <h2>Level ${currentLevel + 1}: ${level.name}</h2>
    <div class="score">Punkte: ${score}</div>
    <p>Symbole: ${symbolsSprayed} × ${SCORE.perSymbol} = ${symbolsSprayed * SCORE.perSymbol}</p>
    ${happyPedestrians ? `<p>Aufgehellte Passanten: ${happyPedestrians} × ${SCORE.perHappyPedestrian} = ${happyBonus}</p>` : ''}
    <p>Level-Bonus: +${SCORE.levelBonus}</p>
    <p>Zeit-Bonus: +${timeBonus} (${elapsedTime.toFixed(1)}s / Par ${parTime}s)</p>
    ${ghost ? `<p>Geist-Bonus: +${ghost}</p>` : ''}
    <h2 style="color: var(--gold); margin-top: 20px;">Rang: ${rank}</h2>
    <div style="margin-top: 30px;">
      ${currentLevel < LEVELS.length - 1 ? '<button id="nextBtn">Nächstes Level →</button>' : ''}
      <button class="secondary" id="retryBtn">Nochmal</button>
      <button class="secondary" id="menuBtn">Menü</button>
    </div>
  `);

    bindButton('nextBtn', () => startLevel(currentLevel + 1));
    bindButton('retryBtn', () => startLevel(currentLevel));
    bindButton('menuBtn', showTitleScreen);
}

function getRank(s) {
    const parTime = level.parTime ?? DEFAULT_PAR_TIME;
    const max = level.sprayWalls.length * SCORE.perSymbol
        + SCORE.levelBonus
        + parTime * SCORE.timeFactor
        + SCORE.ghostBonus
        + pedestrians.length * SCORE.perHappyPedestrian;

    for (const [factor, rank] of SCORE.ranks) {
        if (s >= max * factor) return rank;
    }
    return 'C';
}

function loseLevel() {
    state = 'lost';
    stopSpraySound();
    playSound('lose');

    showOverlay(`
    <h1 style="color: #ff2020;">Verhaftet!</h1>
    <p>Die Polizei hat dich geschnappt.</p>
    <div style="margin-top: 30px;">
      <button id="retryBtn">Nochmal versuchen</button>
      <button class="secondary" id="menuBtn">Menü</button>
    </div>
  `);

    bindButton('retryBtn', () => startLevel(currentLevel));
    bindButton('menuBtn', showTitleScreen);
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    pausedAt = performance.now();
    stopSpraySound();

    showOverlay(`
    <h1>Pause</h1>
    <div style="margin-top: 30px;">
      <button id="resumeBtn">Weiter</button>
      <button class="secondary" id="menuBtn">Menü</button>
    </div>
  `);

    bindButton('resumeBtn', resumeGame);
    bindButton('menuBtn', showTitleScreen);
}

function resumeGame() {
    state = 'playing';
    levelStartTime += performance.now() - pausedAt;
    hideOverlay();
    lastTime = performance.now();
    if (player && player.spraying) startSpraySound();
}

// =====================================================================
// Menüs
// =====================================================================

function showTitleScreen() {
    state = 'menu';
    stopSpraySound();
    resumeMenuMusic();

    const levelButtons = LEVELS.map((lvl, i) => {
        const cls = i === 0 ? '' : 'class="secondary"';
        return `<button ${cls} data-level="${i}">Level ${i + 1}: ${lvl.name || ''}</button>`;
    }).join('');

    showOverlay(`
    <h1>TAG</h1>
    <h2>Underground Agitator</h2>
    <p style="margin: 20px 0; color: var(--text-muted); max-width: 520px; line-height: 1.6;">
      Du bist ein Untergrund-Agitator in einer überwachten Stadt.
      Sprühe Symbole an markierte Wände (dashed outline) und erreiche den Ausgang,
      ohne von der Polizei entdeckt zu werden.
      Traurige Passanten hellen sich auf, wenn sie an deinen Tags vorbeikommen – das gibt Extrapunkte.
    </p>
    <p style="color: var(--text-dim); font-size: 12px; margin-bottom: 20px;">
      WASD Bewegen • Shift Schleichen • Leer Sprint • E Sprühen • Q Verstecken • Esc Pause
    </p>
    ${levelButtons}
  `);

    ui.overlay.querySelectorAll('[data-level]').forEach(btn => {
        btn.addEventListener('click', () => startLevel(parseInt(btn.dataset.level, 10)));
    });
}

function startLevel(idx) {
    try {
        loadLevel(idx);
    } catch (e) {
        console.error(`Level ${idx} konnte nicht geladen werden:`, e);
        alert(`Level ${idx} konnte nicht geladen werden:\n${e.message}`);
        return;
    }
    initAudio();
    pauseMenuMusic();
    state = 'playing';
    hideOverlay();
    lastTime = performance.now();
}

// Splash-Screen als Audio-Gate (Browser erlauben Ton erst nach Klick)
function showSplash() {
    showOverlay(`
    <h1>TAG</h1>
    <h2 style="color: var(--text-muted); font-size: 14px; letter-spacing: 2px;">Underground Agitator</h2>
    <p style="color: var(--text-dim); margin-top: 30px; font-size: 12px;">Klicken für Ton &amp; Spiel</p>
    <button id="splashBtn" style="margin-top: 16px;">▶ Starten</button>
  `);

    bindButton('splashBtn', () => {
        startMenuMusic();
        showTitleScreen();
    });
}

// =====================================================================
// UI-Helfer
// =====================================================================

function showOverlay(html) {
    ui.overlay.innerHTML = html;
    ui.overlay.classList.add('active');
}

function hideOverlay() {
    ui.overlay.classList.remove('active');
}

// Bindet einen Klick-Handler an einen Button im Overlay (falls vorhanden)
function bindButton(id, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
}

function updateHint() {
    if (state !== 'playing') {
        ui.hint.classList.remove('active');
        return;
    }

    if (player.spraying) {
        ui.hint.textContent = `Sprühe... ${Math.round(player.sprayProgress / SPRAY_DURATION * 100)}%  (E halten)`;
        ui.hint.classList.add('active');
    } else if (player.hidden) {
        ui.hint.textContent = '[Q] Versteck verlassen (Bewegung beendet Versteck)';
        ui.hint.classList.add('active');
    } else if (findSprayTarget()) {
        ui.hint.textContent = '[E] Symbol sprühen';
        ui.hint.classList.add('active');
    } else if (hasAdjacentTile('trash')) {
        ui.hint.textContent = '[Q] Verstecken';
        ui.hint.classList.add('active');
    } else {
        ui.hint.classList.remove('active');
    }
}

// =====================================================================
// Rendering
// =====================================================================

// Farben für alle gezeichneten Elemente
const COLORS = {
    background: '#1a1a20',
    floor: '#252530',
    floorGrid: '#2a2a36',
    wall: '#3a3a48',
    wallEdge: '#4a4a58',
    trashBody: '#3a2a1a',
    trashEdge: '#ff9966',
    bush: '#225533',
    crateBody: '#5a4a20',
    crateEdge: '#8a7040',
    exitBody: '#1a4a1a',
    exitEdge: '#4afa4a',
    sprayGlow: '#ffffff',
    sprayHighlight: '#ffa0a0',
    player: '#4af',
    playerHidden: '#666',
    playerHiddenText: '#888',
    cop: '#c04040',
    copChase: '#ff2020',
    copAlert: '#ff8020',
    copSuspicious: '#ffd020',
    pedSad: '#7a8aa0',
    pedHappy: '#ffcc55',
    outline: '#000',
};

const VIEW_CONE_COLORS = {
    chase: 'rgba(255, 30, 30, 0.35)',
    alert: 'rgba(255, 120, 30, 0.30)',
    suspicious: 'rgba(255, 210, 30, 0.22)',
    patrol: 'rgba(60, 200, 60, 0.14)',
};

function render() {
    drawBackground();
    if (!level) return;

    drawTiles();
    drawExit();
    drawSprayWalls();
    drawPedestrians();
    drawCops();
    drawPlayer();
    drawSprayProgress();
    drawParticles();
    drawFloaters();
    drawDetectionVignette();
    updateHud();
    updateHint();
}

function drawBackground() {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, W, H);
}

function drawTileFloor(x, y) {
    ctx.fillStyle = COLORS.floor;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = COLORS.floorGrid;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

function drawTileWall(x, y) {
    ctx.fillStyle = COLORS.wall;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = COLORS.wallEdge;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

function drawTileTrash(x, y) {
    ctx.fillStyle = COLORS.trashBody;
    ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = COLORS.trashEdge;
    ctx.strokeRect(x + 3.5, y + 3.5, TILE - 7, TILE - 7);
    ctx.fillStyle = COLORS.trashEdge;
    ctx.font = '14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▣', x + TILE / 2, y + TILE / 2);
}

function drawTileBush(x, y) {
    ctx.fillStyle = COLORS.bush;
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, TILE / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
}

function drawTileCrate(x, y) {
    ctx.fillStyle = COLORS.crateBody;
    ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = COLORS.crateEdge;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 2);
    ctx.lineTo(x + TILE - 2, y + TILE - 2);
    ctx.moveTo(x + TILE - 2, y + 2);
    ctx.lineTo(x + 2, y + TILE - 2);
    ctx.stroke();
}

const TILE_RENDERERS = {
    floor: drawTileFloor,
    wall: drawTileWall,
    trash: drawTileTrash,
    bush: drawTileBush,
    crate: drawTileCrate,
};

function drawTiles() {
    for (let r = 0;r < ROWS;r++) {
        for (let c = 0;c < COLS;c++) {
            const draw = TILE_RENDERERS[level.tiles[r][c]];
            if (draw) draw(c * TILE, r * TILE);
        }
    }
}

function drawExit() {
    const ex = level.exit.c * TILE, ey = level.exit.r * TILE;
    ctx.fillStyle = COLORS.exitBody;
    ctx.fillRect(ex + 2, ey + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = COLORS.exitEdge;
    ctx.strokeRect(ex + 2.5, ey + 2.5, TILE - 5, TILE - 5);
    ctx.fillStyle = COLORS.exitEdge;
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↑', ex + TILE / 2, ey + TILE / 2);
}

function drawSprayWalls() {
    for (const sw of level.sprayWalls) {
        const x = sw.c * TILE, y = sw.r * TILE;
        if (sw.sprayed) {
            // 1) Helle, leuchtende Fläche über der dunklen Wand
            ctx.save();
            ctx.shadowColor = COLORS.sprayGlow;
            ctx.shadowBlur = 14;
            ctx.fillStyle = '#f2f2ee';          // fast weiß (etwas wärmer)
            ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
            ctx.restore();

            // 2) Leichter Rahmen für den „TAG"-Look
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
            ctx.lineWidth = 1;

            // 3) Schwarzes Symbol obendrauf (nur wenn Bild geladen)
            if (symbolImg.complete && symbolImg.naturalWidth > 0) {
                ctx.drawImage(symbolImg, x + 2, y + 2, TILE - 4, TILE - 4);
            }
        } else {
            const dist = Math.hypot(player.x - (x + TILE / 2), player.y - (y + TILE / 2));
            if (dist < TILE * PLAYER.sprayHighlight && state === 'playing') {
                ctx.strokeStyle = COLORS.sprayHighlight;
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 4]);
                ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
                ctx.setLineDash([]);
                ctx.lineWidth = 1;
            }
        }
    }
}

// ---------------------------------------------------------------
// Passanten-Rendering
// ---------------------------------------------------------------

function drawPedestrians() {
    const t = performance.now() / 1000;
    for (const ped of pedestrians) drawPedestrian(ped, t);
}

function drawPedestrian(ped, t) {
    if (ped.happy) drawHappySun(ped.x, ped.y - 26, t);
    else drawSadCloud(ped.x, ped.y - 26, t);

    drawPedestrianBody(ped);
    drawHappyFlash(ped);
}

function drawPedestrianBody(ped) {
    if (ped.happy) {
        ctx.save();
        ctx.shadowColor = 'rgba(255, 210, 77, 0.9)';
        ctx.shadowBlur = 12;
    }

    ctx.fillStyle = ped.happy ? COLORS.pedHappy : COLORS.pedSad;
    ctx.beginPath();
    ctx.arc(ped.x, ped.y, PEDESTRIAN.radius, 0, Math.PI * 2);
    ctx.fill();

    if (ped.happy) ctx.restore();

    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1;

    // Augen
    ctx.fillStyle = 'rgba(20, 20, 30, 0.9)';
    ctx.beginPath();
    ctx.arc(ped.x - 3, ped.y - 2, 1.4, 0, Math.PI * 2);
    ctx.arc(ped.x + 3, ped.y - 2, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Mund – traurig (∩) oder lächelnd (∪)
    ctx.strokeStyle = 'rgba(20, 20, 30, 0.85)';
    ctx.beginPath();
    if (ped.happy) {
        ctx.arc(ped.x, ped.y + 1.5, 3, 0, Math.PI);
    } else {
        ctx.arc(ped.x, ped.y + 4, 3, Math.PI, Math.PI * 2);
    }
    ctx.stroke();
}

// Dunkle Regenwolke mit traurigem Gesicht über dem Passanten
function drawSadCloud(cx, cy, t) {
    cy += Math.sin(t * 2.2 + cx * 0.07) * 1.5;

    // Regentropfen
    ctx.strokeStyle = 'rgba(130, 170, 230, 0.75)';
    ctx.lineWidth = 1.5;
    for (let i = 0;i < 3;i++) {
        const phase = (t * 0.9 + i * 0.37) % 1;
        const rx = cx - 7 + i * 7;
        const ry = cy + 8 + phase * 10;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 1.5, ry + 5);
        ctx.stroke();
    }
    ctx.lineWidth = 1;

    // Wolkenkörper
    ctx.fillStyle = 'rgba(70, 78, 100, 0.95)';
    ctx.beginPath();
    ctx.arc(cx - 7, cy + 1, 6, 0, Math.PI * 2);
    ctx.arc(cx + 7, cy + 1, 6, 0, Math.PI * 2);
    ctx.arc(cx, cy - 3, 7, 0, Math.PI * 2);
    ctx.arc(cx, cy + 2, 7, 0, Math.PI * 2);
    ctx.fill();

    // trauriger Mund auf der Wolke
    ctx.strokeStyle = 'rgba(190, 205, 235, 0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 3.5, Math.PI, Math.PI * 2);
    ctx.stroke();
}

// Sonne mit rotierenden Strahlen für aufgehellte Passanten
function drawHappySun(cx, cy, t) {
    const pulse = 1 + Math.sin(t * 3) * 0.06;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255, 210, 77, 0.85)';
    ctx.lineWidth = 2;
    for (let i = 0;i < 8;i++) {
        const a = (i / 8) * Math.PI * 2 + t * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10 * pulse, Math.sin(a) * 10 * pulse);
        ctx.lineTo(Math.cos(a) * 14 * pulse, Math.sin(a) * 14 * pulse);
        ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = 1;

    ctx.fillStyle = '#ffd24d';
    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#a07800';
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 3.5, 0, Math.PI);
    ctx.stroke();
}

// Kurzer expandierender Ring direkt nach dem Aufhellen
function drawHappyFlash(ped) {
    if (ped.happyTimer <= 0) return;
    const k = 1 - ped.happyTimer / PEDESTRIAN.happyFlashTime;
    ctx.strokeStyle = `rgba(255, 220, 100, ${1 - k})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ped.x, ped.y, 12 + k * 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
}

// ---------------------------------------------------------------
// Cops, Spieler, Effekte
// ---------------------------------------------------------------

function viewConeColor(cop) {
    if (cop.detection >= DETECTION_CHASE) return VIEW_CONE_COLORS.chase;
    if (cop.detection >= DETECTION_ALERT) return VIEW_CONE_COLORS.alert;
    if (cop.detection >= DETECTION_SUSPICIOUS) return VIEW_CONE_COLORS.suspicious;
    return VIEW_CONE_COLORS.patrol;
}

function drawViewCone(cop) {
    const startAngle = cop.angle - cop.viewAngle / 2;
    const endAngle = cop.angle + cop.viewAngle / 2;

    ctx.beginPath();
    ctx.moveTo(cop.x, cop.y);
    for (let i = 0;i <= SIGHT.coneSegments;i++) {
        const a = startAngle + (endAngle - startAngle) * (i / SIGHT.coneSegments);
        const d = castRay(cop.x, cop.y, a, cop.viewRange);
        ctx.lineTo(cop.x + Math.cos(a) * d, cop.y + Math.sin(a) * d);
    }
    ctx.closePath();

    ctx.fillStyle = viewConeColor(cop);
    ctx.fill();
}

function copColor(cop) {
    if (cop.state === 'CHASE') return COLORS.copChase;
    if (cop.state === 'ALERT') return COLORS.copAlert;
    if (cop.state === 'SUSPICIOUS') return COLORS.copSuspicious;
    return COLORS.cop;
}

function drawCopBody(cop) {
    ctx.fillStyle = copColor(cop);
    ctx.beginPath();
    ctx.arc(cop.x, cop.y, POLICE.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1;

    ctx.fillStyle = COLORS.outline;
    ctx.beginPath();
    ctx.arc(cop.x + Math.cos(cop.angle) * 5, cop.y + Math.sin(cop.angle) * 5, 2, 0, Math.PI * 2);
    ctx.fill();
}

function drawBackupFlash(cop) {
    if (cop.backupFlash <= 0) return;
    const t = 1 - cop.backupFlash / POLICE.backupFlashTime;
    ctx.strokeStyle = `rgba(255, 180, 40, ${cop.backupFlash / POLICE.backupFlashTime})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cop.x, cop.y, 14 + t * 100, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
}

function drawCops() {
    for (const cop of police) drawViewCone(cop);
    for (const cop of police) drawCopBody(cop);
    for (const cop of police) drawBackupFlash(cop);
}

function drawPlayer() {
    if (player.hidden) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = COLORS.playerHidden;
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = COLORS.playerHiddenText;
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('VERSTECKT', player.x, player.y - 16);
    } else {
        ctx.fillStyle = COLORS.player;
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLORS.outline;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
    }
}

function drawSprayProgress() {
    if (!player.spraying) return;
    const pct = player.sprayProgress / SPRAY_DURATION;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(player.x - 22, player.y - 26, 44, 7);
    ctx.fillStyle = COLORS.sprayGlow;
    ctx.fillRect(player.x - 20, player.y - 24, 40 * pct, 3);
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color || COLORS.sprayGlow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PARTICLES.radius, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function drawFloaters() {
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of floaters) {
        ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = '#ffd24d';
        ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
}

function drawDetectionVignette() {
    let maxDet = 0;
    for (const cop of police) maxDet = Math.max(maxDet, cop.detection);
    if (maxDet <= VIGNETTE.start) return;

    const a = ((maxDet - VIGNETTE.start) / (DETECTION_CHASE - VIGNETTE.start)) * VIGNETTE.maxAlpha;
    const grad = ctx.createRadialGradient(W / 2, H / 2, H / 3, W / 2, H / 2, H / 1.4);
    grad.addColorStop(0, 'rgba(255, 0, 0, 0)');
    grad.addColorStop(1, `rgba(255, 20, 20, ${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
}

function updateHud() {
    ui.staminaFill.style.width = player.stamina + '%';
    ui.staminaFill.style.background = player.stamina < PLAYER.staminaLow ? '#f44' : COLORS.player;
    ui.symbolsHud.textContent = `Symbole: ${symbolsSprayed}/${totalSymbols}`;
    ui.scoreHud.textContent = `Punkte: ${score}`;
}

// =====================================================================
// Eingabe
// =====================================================================

document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    if (k === 'escape') {
        if (state === 'playing') pauseGame();
        else if (state === 'paused') resumeGame();
    }
    if (k === 'q' && state === 'playing') toggleHide();
    if (k === 'r' && state === 'playing') startLevel(currentLevel);
});

document.addEventListener('keyup', e => {
    keys[e.key.toLowerCase()] = false;
});

window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
});

// =====================================================================
// Haupt-Loop
// =====================================================================

function gameLoop(ts) {
    const dt = Math.min((ts - lastTime) / 1000, 0.05);
    lastTime = ts;

    if (state === 'playing') {
        updatePlayer(dt);
        updatePolice(dt);
        updatePedestrians(dt);
        updateParticles(dt);
        updateFloaters(dt);
        elapsedTime = (performance.now() - levelStartTime) / 1000;
        checkWinLose();
    }

    render();
    requestAnimationFrame(gameLoop);
}

// =====================================================================
// Start
// =====================================================================

showSplash();
requestAnimationFrame(ts => {
    lastTime = ts;
    requestAnimationFrame(gameLoop);
});