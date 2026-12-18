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

  function env(gain, peak, attack, decay, t) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  }

  // "Boing": Square-Welle durch Lowpass, Frequenz fällt kurz ab (0–1 = Aufprall)
  function boing(impact = 1) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const k = Math.max(0, Math.min(1, impact));

    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420 + k * 300, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.14);

    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1500;

    const gain = c.createGain();
    env(gain, Math.min(0.22, 0.07 + k * 0.15), 0.006, 0.22, t);

    osc.connect(filt).connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  // "Pling": kleine Glocke aus zwei Sinus-Tönen mit langem Ausklang
  function pling() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    [[1046.5, 0.22], [1568, 0.1]].forEach(([f, peak]) => {
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const gain = c.createGain();
      env(gain, peak, 0.005, 0.45, t);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  return { ensure, boing, pling };
})();
