'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx    = canvas.getContext('2d');
  const W      = canvas.width;
  const H      = canvas.height;
  const { GRAV, MOVE, JUMP, MAXFALL } = CONFIG;

  // ============ INPUT ============
  const keys = {};
  const JUMP_KEYS       = ['Space', 'ArrowUp', 'KeyW'];
  const PREVENT_DEFAULT = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

  addEventListener('keydown', e => {
    Sound.ensure();
    keys[e.code] = true;
    if (PREVENT_DEFAULT.includes(e.code)) e.preventDefault();
    if (mode !== 'play') {
      if (e.code === 'KeyR') { levelIndex = 0; loadLevel(); }
      else if (mode === 'levelDone' && (JUMP_KEYS.includes(e.code) || e.code === 'Enter')) { levelIndex++; loadLevel(); }
      return;
    }
    if (JUMP_KEYS.includes(e.code)) tryJump();
    if (e.code === 'KeyR') loadLevel();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });

  // ============ STATE ============
  let platforms, enemies, pacified, total, cam, message, msgTimer;
  let levelIndex, levelWidth, mode;

  const player = { x: 80, y: 0, r: 26, vx: 0, vy: 0, rot: 0, grounded: false, hurt: 0 };

  const ENEMY_W = 62.5;  // Box-Seitenverhältnis = SVG (100:160), Figur wird nicht verzerrt
  const ENEMY_H = 100;   // Kopfsteher sind deutlich höher

  // ============ BALL-LOGO ============
  const BALL_IMG = new Image();
  BALL_IMG.onload = () => console.log(
    `${ASSET_FILES.symbol} geladen: ${BALL_IMG.naturalWidth} × ${BALL_IMG.naturalHeight}`
  );
  BALL_IMG.onerror = () => console.error(
    `${ASSET_FILES.symbol} konnte nicht geladen werden! ` +
    'Prüfe, ob die Datei im gleichen Ordner wie index.html liegt.'
  );
  BALL_IMG.src = ASSET_FILES.symbol;

  
  // ---------- Arschloch-SVGs ----------
  const ARSCHLOCH_IMGS = ASSET_FILES.arschlocher.map(src => {
    const img = new Image();
    img.onload = () => console.log(`${src} geladen: ${img.naturalWidth} × ${img.naturalHeight}`);
    img.onerror = () => console.error(
      `${src} konnte nicht geladen werden! ` +
      'Prüfe, ob die Datei im gleichen Ordner wie index.html liegt.'
    );
    img.src = src;
    return img;
  });
  // ============ LEVEL ============
  function makeEnemy(x, ground, sign, peacefulSign, img) {
    const p = platforms.find(pl => pl.y === ground);
    const range = 160;
    return {
      x, y: ground - ENEMY_H,
      w: ENEMY_W, h: ENEMY_H,
      vx: (Math.random() < .5 ? -1 : 1) * (60 + Math.random() * 50),
      sign,
      peacefulSign,
      img: img || 0,
      pacified: false,
      calm: 0,
      walkT: Math.random() * 6,
      homeL: p ? Math.max(x - range, p.x) : x - range,
      homeR: p ? Math.min(x + range, p.x + p.w - ENEMY_W) : x + range,
    };
  }

  function loadLevel() {
    const lvl = LEVELS[levelIndex];

    platforms  = lvl.platforms;
    levelWidth = Math.max(...platforms.map(p => p.x + p.w));
    enemies    = lvl.enemies.map(e => makeEnemy(e.x, e.ground, e.sign, e.peacefulSign, e.img));

    total    = enemies.length;
    pacified = 0;
    cam      = 0;
    message  = lvl.name;
    msgTimer = 2;
    mode     = 'play';

    player.x    = lvl.start.x;
    player.y    = lvl.start.groundY - player.r * 2;
    player.vx   = 0;
    player.vy   = 0;
    player.rot  = 0;
    player.hurt = 0;
  }

  function tryJump() {
    if (player.grounded) {
      player.vy = -JUMP;
      player.grounded = false;
    }
  }

  function aabb(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
  }

  // ============ UPDATE ============
  function update(dt) {
    let dir = 0;
    if (keys.ArrowLeft  || keys.KeyA) dir -= 1;
    if (keys.ArrowRight || keys.KeyD) dir += 1;
    player.vx = dir * MOVE;

    const prevBottom = player.y + player.r * 2;
    player.vy  = Math.min(player.vy + GRAV * dt, MAXFALL);
    player.x  += player.vx * dt;
    player.y  += player.vy * dt;
    const step = player.vy * dt;

    player.rot += (player.vx / player.r) * dt;
    player.grounded = false;

    // Plattform-Kollision: Landen im Frame des Oberflächenkreuzens erkennen
    const impact = player.vy;
    const px = player.x, pw = player.r * 2, ph = player.r * 2;
    for (const p of platforms) {
      if (aabb(px, player.y, pw, ph, p.x, p.y, p.w, p.h)) {
        if (player.vy >= 0 && prevBottom <= p.y + step) {
          player.y        = p.y - ph;
          player.vy       = 0;
          player.grounded = true;
          if (impact > 80) Sound.boing(impact / MAXFALL);
        } else if (prevBottom > p.y + step) {
          if (px + pw / 2 < p.x + p.w / 2) player.x = p.x - pw;
          else                             player.x = p.x + p.w;
        }
      }
    }

    if (player.x < 0) { player.x = 0; player.vx = 0; }
    const maxX = levelWidth - player.r * 2;
    if (player.x > maxX) { player.x = maxX; player.vx = 0; }

    // Gegner
    for (const e of enemies) {
      if (e.pacified) { e.calm += dt; continue; }

      e.x     += e.vx * dt;
      e.walkT += dt;
      if (e.x < e.homeL) { e.x = e.homeL; e.vx = Math.abs(e.vx); }
      if (e.x > e.homeR) { e.x = e.homeR; e.vx = -Math.abs(e.vx); }

      if (aabb(px, player.y, pw, ph, e.x, e.y, e.w, e.h)) {
        const falling = player.vy > 120;
        const above   = prevBottom <= e.y + step;

        if (falling && above) {
          // Auf die Füße stellen!
          e.pacified = true;
          pacified++;
          player.vy = -JUMP * 0.6;
          Sound.boing(0.7);
          Sound.pling();
          message   = 'Auf die Füße gestellt! ☮';
          msgTimer  = 1.6;
        } else if (player.hurt <= 0) {
          player.vy   = -300;
          player.vx   = 0;
          player.x   += (px + pw / 2 < e.x + e.w / 2 ? -1 : 1) * 14;
          player.hurt = 0.6;
          message     = 'Autsch! Spring von oben!';
          msgTimer    = 1.4;
        }
      }
    }

    if (player.hurt > 0) player.hurt -= dt;
    if (msgTimer > 0)   { msgTimer -= dt; if (msgTimer <= 0) message = ''; }

    // Kamera
    const target = Math.max(0, Math.min(player.x - W / 2 + player.r, levelWidth - W));
    cam += (target - cam) * Math.min(1, dt * 6);

    if (pacified === total) {
      mode = levelIndex < LEVELS.length - 1 ? 'levelDone' : 'won';
    }
  }

  // ============ DRAWING ============
  function drawBall(x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(0,0,0,.15)';
    ctx.beginPath();
    ctx.ellipse(0, r + 6, r * .8, r * .22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(rot);

    const g = ctx.createRadialGradient(-r * .35, -r * .4, r * .15, 0, 0, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#eef2f6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (BALL_IMG.complete && BALL_IMG.naturalWidth > 0) {
      const s = r * 2.1;
      ctx.drawImage(BALL_IMG, -s / 2, -s / 2, s, s);
    } else {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * .58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * .58); ctx.lineTo(0, r * .58);
      ctx.moveTo(0, 0);
      ctx.lineTo(-r * .58 * Math.sin(Math.PI / 3), r * .58 * Math.cos(Math.PI / 3));
      ctx.moveTo(0, 0);
      ctx.lineTo( r * .58 * Math.sin(Math.PI / 3), r * .58 * Math.cos(Math.PI / 3));
      ctx.stroke();
    }

    const sh = ctx.createRadialGradient(-r * .4, -r * .45, r * .1, 0, 0, r);
    sh.addColorStop(0,   'rgba(255,255,255,.5)');
    sh.addColorStop(.45, 'rgba(255,255,255,0)');
    sh.addColorStop(1,   'rgba(0,10,30,.22)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth   = 3;
    ctx.strokeStyle = '#111';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawEnemy(e) {
    if (e.pacified) {
      ctx.save();
      ctx.translate(e.x + e.w / 2, e.y + e.h);
      drawPacifiedEnemy(e);
      ctx.restore();
    } else {
      drawUpsideDownEnemy(e);
    }
  }
  // ---------- Kopfsteher: läuft auf Händen, Schild an Füßen ----------
  function drawUpsideDownEnemy(e) {
    const bob  = (Math.sin(e.walkT * 10) * 0.5 + 0.5) * 1.5;
    const sway = Math.sin(e.walkT * 5)  * 1.0;
    const rock = Math.sin(e.walkT * 7)  * 0.06;

    const cx    = e.x + e.w / 2 + sway;
    const baseY = e.y + e.h + bob;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(rock);

    const img = ARSCHLOCH_IMGS[e.img] || ARSCHLOCH_IMGS[0];
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -e.w / 2, -e.h, e.w, e.h);
    } else {
      ctx.fillStyle = '#6a3a3b';
      ctx.beginPath();
      ctx.roundRect(-e.w / 2 + 4, -70, e.w - 8, 56, 6);
      ctx.fill();
      ctx.fillStyle = '#a81818';
      ctx.beginPath();
      ctx.arc(0, -12, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Schild – von Füßen gehalten, oben an der Enemy-Box, schwingt gegenläufig
    const signRock = Math.sin(e.walkT * 7 + 1.2) * 0.14;
    ctx.save();
    ctx.translate(cx, e.y + 5 + bob);
    ctx.rotate(signRock);
    drawSign(0, 0, e.sign, { upsideDown: true });
    ctx.restore();
  }
  // ---------- Auf den Füßen: hält Friedensschild ----------
  function drawPacifiedEnemy(e) {
    const bob = (Math.sin(e.calm * 4) * 0.5 + 0.5) * 1.5;

    const outline = '#22301f';
    const skin    = '#f2c98a';
    const cloth   = '#5b8c5a';

    ctx.lineWidth   = 2;
    ctx.strokeStyle = outline;

    // Beine
    ctx.beginPath();
    ctx.moveTo(-5, -18); ctx.lineTo(-6, -4);
    ctx.moveTo( 5, -18); ctx.lineTo( 6, -4);
    ctx.stroke();

    // Füße
    ctx.fillStyle = '#333';
    ctx.beginPath();
    ctx.arc(-6, -3, 3, 0, Math.PI * 2);
    ctx.arc( 6, -3, 3, 0, Math.PI * 2);
    ctx.fill();

    // Körper
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.roundRect(-12, -50 + bob, 24, 34, 6);
    ctx.fill(); ctx.stroke();

    // Arme hoch zum Schild
    ctx.strokeStyle = outline;
    ctx.beginPath();
    ctx.moveTo(-10, -44 + bob); ctx.lineTo(-16, -62 + bob);
    ctx.moveTo( 10, -44 + bob); ctx.lineTo( 16, -62 + bob);
    ctx.stroke();

    // Hände
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-16, -63 + bob, 3, 0, Math.PI * 2);
    ctx.arc( 16, -63 + bob, 3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Kopf (nicht mehr rot)
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -62 + bob, 11, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Augen
    ctx.fillStyle = '#333';
    ctx.beginPath();
    ctx.arc(-4, -64 + bob, 1.5, 0, Math.PI * 2);
    ctx.arc( 4, -64 + bob, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Echtes Lächeln
    ctx.strokeStyle = '#22301f';
    ctx.beginPath();
    ctx.arc(0, -60 + bob, 4, 0, Math.PI);
    ctx.stroke();

    // Friedensschild
    drawSign(0, -70 + bob, e.peacefulSign, { peaceful: true });

    // Schwebendes Friedenssymbol
    ctx.globalAlpha = Math.min(1, e.calm);
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth   = 2.5;
    const py = -98 - Math.min(10, e.calm * 8) + bob;
    ctx.beginPath(); ctx.arc(0, py, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, py - 9); ctx.lineTo(0, py + 9);
    ctx.moveTo(0, py);
    ctx.lineTo(-9 * Math.sin(Math.PI / 3), py + 9 * Math.cos(Math.PI / 3));
    ctx.moveTo(0, py);
    ctx.lineTo( 9 * Math.sin(Math.PI / 3), py + 9 * Math.cos(Math.PI / 3));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawSign(x, y, text, opts = {}) {
    const { lying = false, peaceful = false, upsideDown = false } = opts;
    const w = lying ? 90 : 84;
    const h = lying ? 22 : (peaceful ? 28 : 24);

    ctx.fillStyle   = peaceful ? '#c8e6c9' : '#f5f0e1';
    ctx.strokeStyle = peaceful ? '#2e7d32' : '#333';
    ctx.lineWidth   = 2;

    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h, w, h, 3);
    ctx.fill(); ctx.stroke();

    // Pfosten (nicht bei liegenden oder von Füßen gehaltenen Schildern)
    if (!lying && !upsideDown) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 10);
      ctx.stroke();
    }

    ctx.fillStyle    = peaceful ? '#1b5e20' : '#a11';
    ctx.font         = `bold ${peaceful ? 10 : 9}px Arial`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - h / 2 + 1, w - 6);
  }

  function draw() {
    // Himmel
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#8fd3f4');
    sky.addColorStop(1, '#d9f2ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Wolken
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 470 + 120) - cam * .3) % (W + 300) - 150;
      const wy = 50 + (i % 3) * 45;
      ctx.beginPath();
      ctx.arc(wx,      wy,      22, 0, Math.PI * 2);
      ctx.arc(wx + 24, wy - 10, 17, 0, Math.PI * 2);
      ctx.arc(wx + 46, wy,      20, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-cam, 0);

    // Plattformen
    for (const p of platforms) {
      ctx.fillStyle   = p.h > 40 ? '#7ec850' : '#a9744f';
      ctx.strokeStyle = p.h > 40 ? '#4c7a2f' : '#6e4a33';
      ctx.lineWidth   = 3;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, p.h > 40 ? 0 : 8);
      ctx.fill(); ctx.stroke();
      if (p.h > 40) {
        ctx.fillStyle = '#5ea23c';
        ctx.fillRect(p.x, p.y, p.w, 10);
      }
    }

    for (const e of enemies) drawEnemy(e);

    drawBall(player.x + player.r, player.y + player.r, player.r, player.rot);

    ctx.restore();

    // HUD
    const hudText = 'Level ' + (levelIndex + 1) + '/' + LEVELS.length + ' · ☮ ' + pacified + ' / ' + total;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 320, 40, 10);
    ctx.fill();

    ctx.fillStyle    = '#fff';
    ctx.font         = 'bold 16px Arial';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(hudText, 26, 32);

    if (message) {
      ctx.textAlign = 'center';
      ctx.font      = 'bold 22px Arial';
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      const tw = ctx.measureText(message).width;
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2 - 16, 66, tw + 32, 38, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(message, W / 2, 86);
    }

    if (mode === 'levelDone') {
      overlay('Level ' + (levelIndex + 1) + ' geschafft! ☮', 'Weiter mit Leertaste / ↑');
    } else if (mode === 'won') {
      overlay('☮ Alle auf den Füßen! ☮', 'Drücke R für einen Neustart');
    }
  }

  function overlay(title, sub) {
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font      = 'bold 40px Arial';
    ctx.fillText(title, W / 2, H / 2 - 10);
    ctx.font      = '18px Arial';
    ctx.fillText(sub, W / 2, H / 2 + 30);
  }

  // ============ LOOP ============
  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (mode === 'play') update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  levelIndex = 0;
  loadLevel();
  requestAnimationFrame(loop);
})();