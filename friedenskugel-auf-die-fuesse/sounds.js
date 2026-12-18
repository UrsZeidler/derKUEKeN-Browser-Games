'use strict';

// =====================================================================
// Soundeffekte (Web Audio API, ohne externe Dateien).
// Der Audio-Kontext wird erst bei einer Tastatureingabe freigeschaltet
// (Autoplay-Policy der Browser).
// =====================================================================

const Sound = (() => {
  let ctx = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // "Boing": Frequenz fällt ab, Lautstärke hängt vom Aufprall ab (0–1)
  function boing(impact = 1) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280 + impact * 220, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    gain.gain.setValueAtTime(Math.min(0.25, 0.06 + impact * 0.19), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  return { ensure, boing };
})();
