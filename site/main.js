// KIT Campus Süd way-finder: a 3D campus you can walk through, with search and directions, on a small reusable engine.
// engine/  generic: renderer shell, light + baked shadows, geometry builder, trees, walking, labels
// places/  one folder per spot; a place exports info + build()
import * as T from 'three';
import { createGL } from './engine/gl.js';
import { placeholders, U } from './engine/shade.js';
import { makeLoader } from './engine/load.js';
import { createWalker } from './engine/walk.js';
import { createAvatar } from './engine/avatar.js';
import { createLook, savedLook } from './look.js';
import { BAG_LOGO } from './looks.js';
import { createLabels } from './engine/labels.js';
import * as place from './places/informatikom/index.js';
import { createSteps } from './engine/audio.js';
import { createUI } from './ui.js';

const $ = (id) => document.getElementById(id);
const t0 = performance.now();
const go = $('go'), goT = $('goT'), bar = go.firstElementChild, note = $('note');
const DEBUG = location.hash.includes('debug');
let wideReady = null, wideDone = false;
let walker = null, world = null, labels = null, ready = 0, engine = null, clock = 0, ui = null, avatar = null, look = null;
const audio = createSteps();

const STEPS = ['ground', 'city', 'building', 'street', 'trees', 'campus', 'light', 'reflections'];
let stepIdx = 0, byteFrac = 0, shown = 0, failed = false;
// never backwards: a file that is asked for later makes the total larger
const showProgress = () => {
  const p = Math.round(Math.min(1, byteFrac * 0.55 + stepIdx / STEPS.length * 0.45) * 100); if (failed || p <= shown) return;
  shown = p; bar.style.transform = `scaleX(${p / 100})`; goT.textContent = `Loading the campus… ${p}%`;
};
const nextFrame = () => new Promise(r => setTimeout(r, 0));

function fail(e) {
  console.error(e);
  failed = true; const net = e instanceof TypeError && /fetch|network|load/i.test(e.message) || e.status;
  loadFailed(net ? '' : 'This device could not open the 3D view. Please try again, or use another browser.');
}

// 'person' = camera behind a walking figure (how the app opens), 'eyes' = first person
let backTo = null;                                                    // view to return to after a ride
function setView(v) { avatar.mount(walker.st.ride ? 1 : 0); look.close(); avatar.set(v === 'person'); walker.setRig(avatar.s.on ? avatar.rig : null); $('bView').setAttribute('aria-pressed', !avatar.s.on); $('bLook').hidden = !avatar.s.on; }

// the last steps to the door are always seen through the visitor's own eyes, so the figure never hides it
function atDoor() { const r = ui.route, e = r && r.pts[r.pts.length - 1]; walker.st.door = e || null; return !!e && Math.hypot(e[0] - walker.st.x, e[1] - walker.st.z) < 11; }

async function boot(saved) {
  try {
    engine = createGL($('c'), {
      onFrame(dt) { clock += dt; avatar.s.close = atDoor(); if (look.isOpen && walker.st.speed > 0.5) look.close(); walker.step(dt); world.update(dt, clock, walker.st); labels.update(dt, walker.st, place.info.eye); ui.tick(dt); },
      onLost() { $('where').classList.add('on'); $('where').querySelector('b').textContent = '3D view paused'; $('where').querySelector('span').textContent = 'Reload the page to continue'; },
      onRestored() { location.reload(); },
    });
    const { gl, scene, camera } = engine;
    placeholders(gl);
    const loader = makeLoader((l, t) => { byteFrac = t ? l / t : 0; showProgress(); });
    world = await place.build({ gl, scene, camera, loader }, async (name) => { stepIdx = Math.max(stepIdx, STEPS.indexOf(name)); showProgress(); await nextFrame(); });
    stepIdx = STEPS.length; showProgress();
    const start = { ...place.info.start, ...(saved && saved.x !== undefined ? saved : {}) };
    walker = createWalker({ canvas: $('c'), camera, stickEl: $('stick'), start, region: world.nav.region, colliders: world.colliders, eye: place.info.eye,
      onStep: (run) => audio.step(run), onArrive: () => ui.onArrive(), onManual: () => ui.onManual(), onBlocked: (what) => ui.onBlocked(what) });
    addEventListener('resize', () => walker.setFov(camera.fov));
    avatar = createAvatar({ scene, camera, walls: walker.near, crowns: world.crowns, look: savedLook(), logo: BAG_LOGO });
    look = createLook({ look: avatar.look, onChange: (l) => avatar.wear(l), onClose: () => { avatar.show(walker.st, false); walker.place(); } });
    $('bLook').onclick = () => { walker.stop(); ui.onManual(); avatar.show(walker.st, true); look.open(); };
    $('bView').onclick = () => { backTo = null; setView(avatar.s.on ? 'eyes' : 'person'); if (avatar.s.on && atDoor()) ui.toast('Close to a door you look through your own eyes, so nothing hides it. Walk on to see the person again.', 5000); };
    ui = createUI({ nav: world.nav, guide: world.guide, signs: world.signs, walker, audio, opts: { onRide(on) { if (on) { if (avatar.s.on) backTo = null; else { backTo = 'eyes'; setView('person'); } avatar.mount(0); } else if (backTo) { setView(backTo); backTo = null; } }, far: (x, z) => !wideDone && (Math.hypot(x - 135, z - 85) > 270 || x < -75 || z < -75) } });
    labels = createLabels($('where'), world.labels);
    setView(DEBUG ? 'eyes' : 'person');                               // the tools measure from the eye and choose the view themselves
    gl.compile(scene, camera);
    engine.render();
    ready = ((performance.now() - t0) / 1000).toFixed(1);
    note.textContent = 'Ready.'; go.disabled = false; goT.textContent = 'Start walking';
    go.onclick = enter;
    setInterval(perf, 1000); perf();
    if (DEBUG) debugHandle(); else engine.start();
    // the wider campus arrives in the background; walking and routing already work
    $('more').hidden = false;
    // meanwhile the resolution is not judged by the loading
    engine.setAdapt(false);
    wideReady = world.loadWide(makeLoader(), walker).finally(() => engine.setAdapt(true)).then((r) => { wideDone = true; $('more').hidden = true; return r; }).catch((e) => { console.error(e); $('more').hidden = true; ui.toast('The wider campus could not be loaded. Routes still work on the map.'); });
    if (saved && saved.on) enter();
  } catch (e) { fail(e); }
}

function enter() {
  if (walker.st.on) return;
  walker.st.on = true;
  const s = $('start'); s.classList.add('off'); setTimeout(() => s.remove(), 600);
  $('hud').classList.add('on');
  const coarse = matchMedia('(pointer:coarse)').matches;
  if (!ui.fromHash()) ui.toast(coarse ? 'Tap "Where to?" to pick a building. Drag to look. Left thumb walks, push further to run.' : 'Click "Where to?" to pick a building. Drag to look, W A S D to walk, Shift to run.', 8000);
}

let slow = 0;
function perf() {
  if (wideDone && engine.stats.fps && engine.stats.fps < 26 && ++slow === 4) world.life.calm();        // a phone that struggles gets fewer people

  let bytes = 0;
  try { for (const r of performance.getEntriesByType('resource')) bytes += r.transferSize || r.encodedBodySize || 0; } catch (e) { /* not available */ }
  const s = engine.stats;
  $('perf').textContent = `${s.fps || '–'} fps${s.worst ? ' · longest wait ' + s.worst + ' ms' : ''} · ready in ${ready} s · ${(bytes / 1e6).toFixed(1)} MB`;
}

// Debug handle, only with #debug: the loop is stopped; set a view, render single frames.
function debugHandle() {
  const { camera, gl, scene } = engine;
  window.__kit = {
    stop: () => engine.stop(), start: () => engine.start(), enter,
    // position / bearing (degrees) / pitch (degrees) / fov (vertical degrees) / eye height / roll
    set(v) {
      const st = walker.st;
      if (v.x !== undefined) st.x = v.x; if (v.z !== undefined) st.z = v.z;
      if (v.bearing !== undefined) st.bearing = v.bearing * Math.PI / 180; if (v.pitch !== undefined) st.pitch = v.pitch * Math.PI / 180;
      if (v.fov !== undefined) { engine.setFov(v.fov); walker.setFov(v.fov); }
      walker.place(0, (v.roll || 0) * Math.PI / 180); if (v.eye !== undefined) { camera.position.y = v.eye; camera.updateMatrixWorld(); }
      return this.state();
    },
    // exact camera: position + right/up/forward unit vectors in world space (for calibrated photo comparisons)
    view(v) {
      if (v.fov !== undefined) engine.setFov(v.fov);
      const r = v.right, u = v.up, f = v.fwd, m = new T.Matrix4();
      m.set(r[0], u[0], -f[0], v.pos[0], r[1], u[1], -f[1], v.pos[1], r[2], u[2], -f[2], v.pos[2], 0, 0, 0, 1);
      camera.matrixAutoUpdate = false; camera.matrix.copy(m); camera.matrix.decompose(camera.position, camera.quaternion, camera.scale); camera.updateMatrixWorld(true);
    },
    // advance time by dt seconds (animation), render one frame, return counters
    frame(dt = 0) { clock += dt; U.uTime.value += dt; world.update(dt, clock, walker.st); ui.tick(Math.max(dt, 0.3)); labels.update(1, walker.st, place.info.eye); engine.render(); return { calls: engine.stats.calls, triangles: engine.stats.triangles, label: labels.current() }; },
    // one whole frame as the running app does it
    tick(dt) { engine.tick(dt); },
    step(dt) { avatar.s.close = atDoor(); walker.step(dt); },
    state() { const s = walker.st; return { x: +s.x.toFixed(2), z: +s.z.toFixed(2), bearing: +(s.bearing * 180 / Math.PI).toFixed(1), pitch: +(s.pitch * 180 / Math.PI).toFixed(1), fov: camera.fov }; },
    info() { return { mem: gl.info.memory, programs: gl.info.programs.length, dpr: engine.stats.dpr }; },
    engine, scene, U, T, world, walker, avatar, look, setView, wide: () => wideReady.then((r) => { world.settle(); return r; }), get ui() { return ui; },
  };
}
window.__state = () => (walker ? { x: +walker.st.x.toFixed(2), z: +walker.st.z.toFixed(2), bearing: +(walker.st.bearing * 180 / Math.PI).toFixed(1), pitch: +(walker.st.pitch * 180 / Math.PI).toFixed(1), on: walker.st.on, view: avatar.s.on ? 'person' : 'eyes' } : null);

// keep position across hot reloads of the hosting page
const hot = window.claude?.hot;
hot?.snapshot?.(() => (walker ? { x: walker.st.x, z: walker.st.z, bearing: walker.st.bearing, pitch: walker.st.pitch, on: walker.st.on } : {}));
if (hot?.ready) hot.ready(boot); else boot(hot?.data || {});
