// Headless-Smoke-Tests für friedenskugel-auf-die-fuesse.
// Laufen ohne Browser und ohne Abhängigkeiten:  node --test tests/
// Die Spieldateien werden in eine VM mit DOM-Stubs geladen.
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
      if (p === 'measureText') return () => ({ width: 10 });
      return noop;
    },
    set() { return true; },
  });
}

// Lädt das Spiel frisch in eine VM und gibt Steuer-Helfer zurück.
function loadGame() {
  let simTime = 0;
  let rafCb = null;
  const listeners = {};

  const canvasStub = {
    width: 960,
    height: 540,
    getContext: () => makeCtx(),
    addEventListener: () => {},
  };

  class FakeParam {
    constructor() { this.value = 0; }
    setValueAtTime() {}
    exponentialRampToValueAtTime() {}
    linearRampToValueAtTime() {}
  }
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    resume() { return Promise.resolve(); }
    createOscillator() { return { type: '', frequency: new FakeParam(), connect: (n) => n, start: () => {}, stop: () => {} }; }
    createGain() { return { gain: new FakeParam(), connect: (n) => n }; }
    createBiquadFilter() { return { type: '', frequency: new FakeParam(), Q: new FakeParam(), connect: (n) => n }; }
  }

  const sandbox = {
    console,
    performance: { now: () => simTime },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    document: { getElementById: (id) => (id === 'game' ? canvasStub : null) },
    Image: class {
      constructor() { this.complete = false; this.naturalWidth = 0; }
      set src(v) { /* im Test nie geladen – Fallback-Rendering greift */ }
    },
    AudioContext: FakeAudioContext,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  for (const f of ['levels.js', 'config.js', 'sounds.js', 'game.js']) {
    const code = fs.readFileSync(path.join(GAME_DIR, f), 'utf8');
    vm.runInContext(code, sandbox, { filename: f });
  }

  return {
    sandbox,
    // Simuliert n gerenderte Frames à 16 ms.
    step(frames = 1) {
      for (let i = 0; i < frames; i++) {
        simTime += 16;
        const cb = rafCb;
        rafCb = null;
        assert.ok(cb, 'requestAnimationFrame wurde nicht erneut gesetzt');
        cb(simTime);
      }
    },
    key(code, down = true) {
      for (const fn of listeners.keydown || []) fn({ code, preventDefault: () => {} });
      if (!down) for (const fn of listeners.keyup || []) fn({ code });
    },
  };
}

// ---------- Tests ----------

test('config.js stellt CONFIG und ASSET_FILES bereit', () => {
  const g = loadGame();
  const evalIn = (expr) => vm.runInContext(expr, g.sandbox);
  assert.equal(evalIn('typeof CONFIG'), 'object');
  assert.ok(evalIn('CONFIG.GRAV') > 0);
  assert.ok(evalIn('CONFIG.JUMP') > 0);
  assert.equal(evalIn('ASSET_FILES.symbol'), 'Symbol-100mm.svg');
  assert.ok(evalIn('Array.isArray(ASSET_FILES.arschlocher)'));
  assert.ok(evalIn('ASSET_FILES.arschlocher.length') >= 5);
});

test('alle Asset-Dateien existieren im Spielordner', () => {
  const g = loadGame();
  const evalIn = (expr) => vm.runInContext(expr, g.sandbox);
  const files = [evalIn('ASSET_FILES.symbol'), ...evalIn('ASSET_FILES.arschlocher')];
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(GAME_DIR, f)), f + ' fehlt im Spielordner');
  }
});

test('jeder Level-Gegner nutzt eine vorhandene Grafik-Variante', () => {
  const g = loadGame();
  const evalIn = (expr) => vm.runInContext(expr, g.sandbox);
  assert.ok(evalIn(
    'LEVELS.every(l => l.enemies.every(e => ' +
    '(e.img === undefined || (e.img >= 0 && e.img < ASSET_FILES.arschlocher.length))))'
  ));
});

test('levels.js definiert valide Level', () => {
  const g = loadGame();
  const evalIn = (expr) => vm.runInContext(expr, g.sandbox);
  assert.ok(evalIn('Array.isArray(LEVELS)'));
  assert.ok(evalIn('LEVELS.length') >= 1);
  assert.ok(evalIn(
    'LEVELS.every(l => typeof l.name === "string" && l.start && ' +
    'Array.isArray(l.platforms) && l.platforms.length > 0 && ' +
    'Array.isArray(l.enemies) && l.enemies.length > 0 && ' +
    'l.enemies.every(e => typeof e.sign === "string" && typeof e.peacefulSign === "string" && typeof e.ground === "number"))'
  ));
});

test('jeder Kopfsteher steht auf einer Plattform seines Levels', () => {
  const g = loadGame();
  const evalIn = (expr) => vm.runInContext(expr, g.sandbox);
  assert.ok(evalIn(
    'LEVELS.every(l => l.enemies.every(e => ' +
    'l.platforms.some(p => p.y === e.ground && e.x >= p.x && e.x <= p.x + p.w)))'
  ));
});

test('Sound boing/pling laufen mit Fake-AudioContext fehlerfrei durch', () => {
  const g = loadGame();
  const evalIn = (expr) => vm.runInContext(expr, g.sandbox);
  assert.equal(evalIn('typeof Sound.boing'), 'function');
  assert.equal(evalIn('typeof Sound.pling'), 'function');
  assert.ok(evalIn('Sound.ensure() !== null'));
  assert.doesNotThrow(() => evalIn('Sound.boing(1)'));
  assert.doesNotThrow(() => evalIn('Sound.boing(0)'));
  assert.doesNotThrow(() => evalIn('Sound.pling()'));
});

test('Spiel lädt und rendert Frames ohne Fehler (Fallback-Grafik)', () => {
  const g = loadGame();
  assert.doesNotThrow(() => g.step(120));
});

test('Tastatureingaben (Laufen, Springen, R) werfen keine Fehler', () => {
  const g = loadGame();
  g.step(10);
  assert.doesNotThrow(() => {
    g.key('ArrowRight');
    g.step(30);
    g.key('ArrowRight', false);
    g.key('Space');
    g.step(30);
    g.key('KeyR');
    g.step(30);
  });
});
