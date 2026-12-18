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

  // "Boing": perkussiver Anschlag (8 ms) + abfallende Frequenz,
  // Lautstärke und Startpitch hängen vom Aufprall ab (0–1)
  function boing(impact = 1) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const k = Math.max(0, Math.min(1, impact));
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340 + k * 260, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(Math.min(0.3, 0.08 + k * 0.22), t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  return { ensure, boing };
})();
