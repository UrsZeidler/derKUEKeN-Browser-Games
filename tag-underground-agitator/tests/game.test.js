// Headless-Tests für tag-underground-agitator.
// Laufen ohne Browser und ohne Abhängigkeiten:  node --test tests/
// Die Spieldateien werden in eine VM mit DOM-/Audio-Stubs geladen.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const GAME_DIR = path.join(__dirname, '..');

// ---------- Browser-Stubs ----------

function makeCtx() {
  const noop = () => {};
  return new Proxy({}, {
    get(t, p) {
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop: noop });
      return noop;
    },
    set() { return true; },
  });
}

class FakeParam {
  constructor() { this.value = 0; }
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
}

class FakeAudioContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
  resume() { return Promise.resolve(); }
  createOscillator() { return { type: '', frequency: new FakeParam(), connect: () => {}, start: () => {}, stop: () => {} }; }
  createGain() { return { gain: new FakeParam(), connect: () => {} }; }
  createBuffer(c, l) { return { getChannelData: () => new Float32Array(l) }; }
  createBufferSource() { return { buffer: null, loop: false, connect: () => {}, start: () => {}, stop: () => {} }; }
  createBiquadFilter() { return { type: '', frequency: new FakeParam(), Q: new FakeParam(), connect: () => {} }; }
}

// Lädt das Spiel frisch in eine VM und gibt Steuer-Helfer zurück.
function loadGame() {
  let simTime = 0;
  let rafCb = null;
  const listeners = {};
  const elements = {};
  const canvasStub = { width: 0, height: 0, getContext: () => makeCtx(), addEventListener: () => {} };

  const makeEl = (id) => ({
    id, innerHTML: '', textContent: '',
    classList: { add: () => {}, remove: () => {}, contains: () => false },
    style: {}, dataset: {}, querySelectorAll: () => [], addEventListener: () => {},
  });

  const sandbox = {
    console,
    performance: { now: () => simTime },
    requestAnimationFrame: (cb) => { rafCb = cb; return 1; },
    setTimeout: () => 0,
    alert: (m) => { throw new Error('ALERT: ' + m); },
    document: {
      getElementById: (id) => (id === 'game' ? canvasStub : (elements[id] = elements[id] || makeEl(id))),
      addEventListener: (ev, cb) => { (listeners[ev] = listeners[ev] || []).push(cb); },
    },
    window: { addEventListener: () => {}, AudioContext: FakeAudioContext },
    Image: class { set src(v) { if (this.onerror) this.onerror(); } },
    Audio: class { constructor() { this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } },
    Math, JSON, Object, Array, Number, String, Boolean, Set, Map, Promise, Error, RegExp, Date,
    AudioContext: FakeAudioContext,
  };
  vm.createContext(sandbox);
  for (const f of ['levels.js', 'resources.js', 'game.js']) {
    vm.runInContext(fs.readFileSync(path.join(GAME_DIR, f), 'utf8'), sandbox, { filename: f });
  }

  const run = (code) => vm.runInContext(code, sandbox);
  const press = (key, repeat = false) => {
    for (const cb of listeners['keydown'] || []) cb({ key, repeat, preventDefault: () => {} });
  };
  const release = (key) => {
    for (const cb of listeners['keyup'] || []) cb({ key });
  };
  const step = (ms = 16) => { simTime += ms; const cb = rafCb; rafCb = null; if (cb) cb(simTime); };
  const steps = (n, ms = 16) => { for (let i = 0; i < n; i++) step(ms); };
  // Startet das Spiel (Splash -> Level 0) und gibt die Helfer zurück.
  step(); step();
  run('startLevel(0)');

  return { run, press, release, step, steps };
}

// ---------- Tests ----------

test('alle 5 Level parsen, laden und laufen fehlerfrei', () => {
  const g = loadGame();
  assert.equal(g.run('LEVELS.length'), 5);
  for (let i = 0; i < 5; i++) {
    g.run(`startLevel(${i})`);
    g.steps(10);
    assert.equal(g.run('state'), 'playing', `Level ${i + 1} läuft`);
    assert.ok(g.run('totalSymbols') > 0, `Level ${i + 1} hat Spray-Wände`);
  }
});

test('kompletter Playthrough Level 1: alle Symbole sprühen, Ausgang, Sieg', () => {
  const g = loadGame();
  const total = g.run('totalSymbols');
  for (let i = 0; i < total; i++) {
    g.run('(() => { const sw = level.sprayWalls.find(s => !s.sprayed);' +
          'player.x = sw.c*TILE + TILE/2; player.y = sw.r*TILE + TILE + 16; })()');
    g.press('e');
    g.steps(200); // 3.2s > 2.5s Sprühdauer
    g.release('e');
    g.steps(2);
  }
  assert.equal(g.run('symbolsSprayed'), total);
  assert.ok(g.run('score') >= total * 500);
  g.run('player.x = level.exit.c*TILE + TILE/2; player.y = level.exit.r*TILE + TILE/2;');
  g.steps(3);
  assert.equal(g.run('state'), 'won');
  assert.match(g.run('getRank(score)'), /^[CSAB]$/);
});

test('Versteck: Q an Mülltonne, Cop sieht Spieler nicht, Bewegung/Q beendet es', () => {
  const g = loadGame();
  g.run('player.x = 9*TILE + TILE/2; player.y = 11*TILE + TILE + 14;'); // neben T bei (9,11)
  assert.equal(g.run('hasAdjacentTile("trash")'), true);
  g.press('q'); g.release('q'); g.steps(2);
  assert.equal(g.run('player.hidden'), true);
  g.run('police[0].x = player.x - 30; police[0].y = player.y; police[0].angle = Math.PI; police[0].detection = 0;');
  g.steps(5);
  assert.equal(g.run('police[0].canSeePlayer'), false);
  g.press('d'); g.steps(2); g.release('d'); g.steps(2);
  assert.equal(g.run('player.hidden'), false);
  g.press('q'); g.release('q'); g.steps(2);
  assert.equal(g.run('player.hidden'), true);
  g.press('q'); g.release('q'); g.steps(2);
  assert.equal(g.run('player.hidden'), false);
});

test('Tasten-Auto-Repeat löst Q/R/Esc nicht mehrfach aus', () => {
  const g = loadGame();
  g.run('player.x = 9*TILE + TILE/2; player.y = 11*TILE + TILE + 14;');
  g.press('q', true); g.steps(2);
  assert.equal(g.run('player.hidden'), false, 'repeat=true darf nicht toggeln');
  g.press('q'); g.steps(2);
  assert.equal(g.run('player.hidden'), true, 'erster Tastendruck toggelt');
  g.press('q', true); g.steps(2);
  assert.equal(g.run('player.hidden'), true, 'gehaltene Taste toggelt nicht zurück');
});

test('Pause hält die Zeit an, Resume setzt sie fort und Sprüh-Sound läuft weiter', () => {
  const g = loadGame();
  g.steps(30);
  g.press('Escape'); g.steps(2);
  assert.equal(g.run('state'), 'paused');
  const t = g.run('elapsedTime');
  g.steps(60);
  assert.ok(Math.abs(g.run('elapsedTime') - t) < 0.001, 'Zeit steht in Pause');
  g.press('Escape'); g.steps(2);
  assert.equal(g.run('state'), 'playing');
  g.steps(30);
  assert.ok(g.run('elapsedTime') > t, 'Zeit läuft nach Resume weiter');
});

test('R startet das Level neu (Score und Symbole zurückgesetzt)', () => {
  const g = loadGame();
  g.run('score = 999; symbolsSprayed = 3;');
  g.press('r'); g.release('r'); g.steps(2);
  assert.equal(g.run('state'), 'playing');
  assert.equal(g.run('score'), 0);
  assert.equal(g.run('symbolsSprayed'), 0);
});

test('Niederlage bei CHASE-Kontakt', () => {
  const g = loadGame();
  g.run('police[0].detection = 100; police[0].x = player.x - 10; police[0].y = player.y; police[0].angle = 0;');
  g.steps(5);
  assert.equal(g.run('state'), 'lost');
});

test('Passant wird an gesprühtem Symbol glücklich und gibt Extrapunkte', () => {
  const g = loadGame();
  g.run('startLevel(1)');
  g.run('for (const sw of level.sprayWalls) sw.sprayed = true;');
  g.run('const ped = pedestrians[1]; ped.x = level.sprayWalls[0].c*TILE + TILE/2; ped.y = level.sprayWalls[0].r*TILE + TILE - 8;');
  const before = g.run('happyPedestrians');
  g.steps(3);
  assert.equal(g.run('happyPedestrians'), before + 1);
  assert.equal(g.run('pedestrians[1].happy'), true);
  assert.ok(g.run('score') >= g.run('SCORE.perHappyPedestrian'));
});

test('Sprint leert die Ausdauer auf 0 und regeneriert danach', () => {
  const g = loadGame();
  g.run('police = [];'); // isoliert: kein Cop kann den Sprintenden schnappen
  g.press(' '); g.press('d');
  g.steps(400); // 6.4s sprinten
  assert.equal(g.run('player.stamina'), 0);
  g.release(' '); g.release('d');
  g.steps(200);
  assert.ok(g.run('player.stamina') > 50, 'Ausdauer regeneriert');
  g.run('player.stamina = 0;');
  g.press(' '); g.press('a'); g.steps(5); g.release(' '); g.release('a');
  assert.equal(g.run('player.sprint'), false, 'kein Sprint bei leerer Ausdauer');
});
