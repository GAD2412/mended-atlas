/** Synthesize all sound effects with WebAudio (no external audio assets). */
export function createAudioSynth(initialMuted = false) {
  let ctx = null;
  let muted = Boolean(initialMuted);

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'sine', gainPeak = 0.14, delay = 0) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    setMuted(next) {
      muted = Boolean(next);
    },
    isMuted() {
      return muted;
    },
    playFindChime(streak = 1) {
      const base = 523.25 * Math.pow(1.06, Math.min(6, streak - 1));
      tone(base, 0.24, 'triangle', 0.14, 0);
      tone(base * 1.25, 0.32, 'sine', 0.12, 0.07);
      tone(base * 1.5, 0.42, 'sine', 0.1, 0.14);
    },
    playMissThud() {
      tone(135, 0.16, 'triangle', 0.18, 0);
      tone(92, 0.18, 'sine', 0.14, 0.04);
    },
    playSpreadCrack() {
      tone(185, 0.18, 'sawtooth', 0.12, 0);
      tone(124, 0.35, 'sawtooth', 0.13, 0.08);
      tone(293.66, 0.28, 'triangle', 0.09, 0.12);
    },
    playHintShimmer() {
      tone(659.25, 0.2, 'sine', 0.09, 0);
      tone(987.77, 0.26, 'sine', 0.08, 0.08);
    },
    playPlateComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => tone(f, 0.45, 'triangle', 0.13, idx * 0.09));
    },
  };
}
