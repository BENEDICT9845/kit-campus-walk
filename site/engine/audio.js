// Footsteps without any audio files: short filtered noise bursts made in the browser.
// Silent until the visitor switches sound on.
export function createSteps() {
  let ctx = null, buf = null, on = false, flip = 0;
  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); buf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
    const d = buf.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) { s = s * 0.72 + (Math.random() * 2 - 1) * 0.28; d[i] = s; }
    return true;
  }
  return {
    get on() { return on; },
    toggle() { on = !on; if (on && ensure()) ctx.resume && ctx.resume(); return on; },
    step(run) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; src.playbackRate.value = 0.8 + Math.random() * 0.35 + (flip ^= 1) * 0.08;
      f.type = 'bandpass'; f.frequency.value = 520 + Math.random() * 260 + run * 180; f.Q.value = 0.9;
      const v = 0.16 + 0.12 * run; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(t); src.stop(t + 0.16);
    },
  };
}
