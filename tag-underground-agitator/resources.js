'use strict';

// =====================================================================
// Ressourcen – Soundeffekte (Web Audio API), Menü-Musik, Symbol-Grafik
// Dateipfade stehen zentral in ASSET_FILES.
// =====================================================================

const ASSET_FILES = {
  menuMusic: 'mix.ogg',
  symbol: 'Symbol-100mm.svg',
};

// =====================================================================
// Audio-Kontext
// =====================================================================

const AudioContextClass = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function initAudio() {
  if (!audioCtx) audioCtx = new AudioContextClass();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

// =====================================================================
// Soundeffekte
// =====================================================================

// Ein einzelner Synth-Ton.
// type     : Wellenform ('sine' | 'square' | 'sawtooth' | 'triangle')
// from     : Startfrequenz in Hz
// to       : Endfrequenz in Hz (optional, exponentieller Verlauf)
// steps    : [[ZeitInS, Frequenz], …] harte Frequenzwechsel (optional)
// duration : Länge in Sekunden
// volume   : Lautstärke (0–1)
// delay    : Startverzögerung in Sekunden (optional)
function playTone({ type, from, to = null, steps = null, duration, volume, delay = 0 }) {
  const start = audioCtx.currentTime + delay;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  if (steps) {
    for (const [at, freq] of steps) {
      osc.frequency.setValueAtTime(freq, start + at);
    }
  }
  if (to !== null) {
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  }

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  gain.gain.linearRampToValueAtTime(0, start + duration + 0.01);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

// Alle Soundeffekte des Spiels. Jeder Effekt ist eine Liste von Tönen.
const SOUNDS = {
  win: [
    { type: 'triangle', from: 261.63, duration: 0.4, volume: 0.3, delay: 0.0 },
    { type: 'triangle', from: 329.63, duration: 0.4, volume: 0.3, delay: 0.1 },
    { type: 'triangle', from: 392.00, duration: 0.4, volume: 0.3, delay: 0.2 },
    { type: 'triangle', from: 523.25, duration: 0.4, volume: 0.3, delay: 0.3 },
  ],
  lose: [
    { type: 'sawtooth', from: 300, to: 50, duration: 1.0, volume: 0.3 },
  ],
  alert: [
    { type: 'square', from: 800, steps: [[0.1, 600]], duration: 0.2, volume: 0.1 },
  ],
  spray_complete: [
    { type: 'sine', from: 400, to: 800, duration: 0.2, volume: 0.2 },
  ],
  pedestrian_happy: [
    { type: 'sine', from: 523.25, to: 1046.50, duration: 0.25, volume: 0.18 },
    { type: 'triangle', from: 659.25, duration: 0.30, volume: 0.12, delay: 0.08 },
    { type: 'sine', from: 783.99, duration: 0.25, volume: 0.10, delay: 0.16 },
  ],
};

function playSound(type) {
  if (!audioCtx || !SOUNDS[type]) return;
  for (const tone of SOUNDS[type]) {
    playTone(tone);
  }
}

// =====================================================================
// Sprüh-Geräusch (dauerhaftes Rauschen, wird an/aus gefadet)
// =====================================================================

const SPRAY_NOISE = {
  bufferSeconds: 2,
  filterFrequency: 1500,
  filterQ: 1.5,
  volume: 0.1,
  fadeIn: 0.1,
  fadeOut: 0.1,
  stopDelayMs: 200,
};

let spraySource = null;
let sprayGain = null;

function startSpraySound() {
  if (!audioCtx || spraySource) return;

  const length = audioCtx.sampleRate * SPRAY_NOISE.bufferSeconds;
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  spraySource = audioCtx.createBufferSource();
  spraySource.buffer = buffer;
  spraySource.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = SPRAY_NOISE.filterFrequency;
  filter.Q.value = SPRAY_NOISE.filterQ;

  sprayGain = audioCtx.createGain();
  sprayGain.gain.setValueAtTime(0, audioCtx.currentTime);
  sprayGain.gain.linearRampToValueAtTime(SPRAY_NOISE.volume, audioCtx.currentTime + SPRAY_NOISE.fadeIn);

  spraySource.connect(filter);
  filter.connect(sprayGain);
  sprayGain.connect(audioCtx.destination);
  spraySource.start();
}

function stopSpraySound() {
  if (!audioCtx || !spraySource) return;

  sprayGain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + SPRAY_NOISE.fadeOut);
  const source = spraySource;
  setTimeout(() => {
    try { source.stop(); } catch (e) { /* bereits gestoppt */ }
  }, SPRAY_NOISE.stopDelayMs);

  spraySource = null;
  sprayGain = null;
}

// =====================================================================
// Menü-Musik
// =====================================================================

const menuMusic = new Audio(ASSET_FILES.menuMusic);
menuMusic.loop = true;
menuMusic.volume = 0.5;

function startMenuMusic() {
  // play() liefert ein Promise, das bei Browser-Blockade rejected → abfangen
  menuMusic.play().catch(err => {
    console.warn('Menümusik konnte nicht starten:', err);
  });
}

function pauseMenuMusic() {
  if (!menuMusic.paused) menuMusic.pause();
}

function resumeMenuMusic() {
  if (menuMusic.paused) {
    menuMusic.play().catch(() => {});
  }
}

// =====================================================================
// Symbol-Grafik (wird beim Sprühen auf gesprühte Wände gezeichnet)
// =====================================================================

const symbolImg = new Image();

symbolImg.onload = () => {
  console.log(ASSET_FILES.symbol + ' geladen:', symbolImg.naturalWidth, '×', symbolImg.naturalHeight);
};

symbolImg.onerror = () => {
  console.error(
    ASSET_FILES.symbol + ' konnte nicht geladen werden! ' +
    'Prüfe, ob die Datei im gleichen Ordner wie index.html liegt.'
  );
};

symbolImg.src = ASSET_FILES.symbol;