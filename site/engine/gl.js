// Renderer shell: canvas, sizing with a capped and self-adjusting pixel ratio, the frame
// loop (paused when hidden), context loss, and a few counters for the perf line.
import * as T from 'three';
import { U } from './shade.js';

export function createGL(canvas, { onFrame, onLost, onRestored }) {
  const gl = new T.WebGLRenderer({ canvas, antialias: (devicePixelRatio || 1) < 2.5, powerPreference: 'high-performance', alpha: false, stencil: false });
  gl.outputColorSpace = T.LinearSRGBColorSpace;       // shaders write display colours themselves
  gl.setClearColor(0x6f9ad8, 1); gl.info.autoReset = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(64, 1, 0.12, 1500);
  scene.matrixAutoUpdate = false;
  const maxDpr = Math.min(devicePixelRatio || 1, 2); let dpr = maxDpr, baseFov = null;
  function size() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    gl.setPixelRatio(dpr); gl.setSize(w, h, false);
    camera.aspect = w / h; if (baseFov === null) camera.fov = w < h ? 74 : 60; camera.updateProjectionMatrix();
  }
  addEventListener('resize', size); size();
  let running = false, resize = false, worst = 0, worstT = 0, raf = 0, last = 0, acc = 0, frames = 0, fps = 0, low = 0, lost = false, adapt = true;
  const stats = { fps: 0, worst: 0, calls: 0, triangles: 0, dpr };
  function render() {
    U.uCam.value.copy(camera.position);
    gl.info.reset(); gl.render(scene, camera);
    stats.calls = gl.info.render.calls; stats.triangles = gl.info.render.triangles;
  }
  // a new resolution clears the canvas, so it is set right before the next picture is drawn, never after one
  function tick(dt) { if (resize) { resize = false; size(); } U.uTime.value += dt; onFrame(dt); render(); }
  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden || lost) { last = t; return; }
    const raw = t - last; last = t; const dt = Math.min(0.05, Math.max(0, raw / 1000));
    tick(dt);
    if (raw < 400) { acc += raw; frames++; }
    worst = Math.max(worst, raw); if (t - worstT > 5000) { stats.worst = Math.round(worst); worst = 0; worstT = t; }     // longest wait between two pictures
    if (acc > 1000) {
      fps = Math.round(frames * 1000 / acc); acc = frames = 0; stats.fps = fps;
      if (adapt) {                                     // drop resolution when the device struggles, never thrash
        if (fps < 34 && dpr > 1) { if (++low > 1) { low = 0; dpr = Math.max(1, dpr - 0.3); stats.dpr = dpr; resize = true; } }
        else if (fps < 24 && dpr > 0.75) { if (++low > 2) { low = 0; dpr = Math.max(0.75, dpr - 0.25); stats.dpr = dpr; resize = true; } }
        else low = 0;
      }
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; onLost && onLost(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; onRestored && onRestored(); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  return {
    gl, scene, camera, stats, size, render, tick,
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    setFov(v) { baseFov = v; camera.fov = v; camera.updateProjectionMatrix(); },
    setAdapt(v) { adapt = v; }, setDpr(v) { dpr = v; stats.dpr = v; size(); },
    get running() { return running; }, get lost() { return lost; },
  };
}
