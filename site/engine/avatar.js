// Third-person view: the visitor as a walking person and a camera that follows behind.
// The camera is pulled in where a wall or a tree crown would come between it and the person;
// pulled in all the way it is the first-person view again. Two draw calls (person, shadow).
// While the look is being changed, the camera stands in front of the person instead.
import * as T from 'three';
import { decalMaterial } from './shade.js';
import { badgeAt, onBack, figure, crowd, createGait, colours, placed, bike, newPose, ridePose, RIDER } from './people.js';

const DIST = 4.2, LIFT = 0.45, FAR = 1.25, TILT = 0.10, HEAD = 1.62, NEAR_HIDE = 1.0, NEAR_FULL = 1.9;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), SHAPE = ['body', 'hair', 'top', 'bag'];

// walls(x, z) -> list of nearby segments [ax, az, bx, bz]; crowns: function (x, z) -> nearby [x, z, r, y0]
// logo: address of a picture for the backpack, or '' for a plain one
export function createAvatar({ scene, camera, walls, crowns, look, logo = '' }) {
  const fade = { value: 1 }, lit = { value: 0 }, person = crowd(figure(look, 1), 1, false, fade, lit), shade = crowd(figure(look, 0), 1, true, fade), body = person.mesh, flat = shade.mesh, gait = createGait();
  const group = new T.Group(); group.name = 'avatar'; group.add(body, flat); group.visible = false; scene.add(group);
  // the bicycle is a figure of its own, built once: getting on and off changes nothing but what is drawn
  const there = { value: 0 }, cycle = crowd(bike(1), 1, false, there), track = crowd(bike(0), 1, true, there), BIKE = colours({ skin: '#8a8f96', hairC: '#c03a2e', topC: '#8a8f96', legC: '#8a8f96', bagC: '#b23a30', shoeC: '#7a5136' });
  const P2 = newPose(); let crank = 0, far = 1; group.add(cycle.mesh, track.mesh);
  const s = { on: false, close: false, dist: DIST, want: DIST, face: null, fade: 1, show: null, mount: 0 }; let C = colours(look), time = 0;

  // the picture on the front pocket, printed on the cloth; drawn only once its file has arrived. No file, no picture.
  let badge = null;
  if (logo) {
    const im = new Image(); im.onerror = () => {}; im.onload = () => {
      const W = 512, pad = 16, H = Math.round((W - 2 * pad) * im.naturalHeight / im.naturalWidth) + 2 * pad, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
      g.fillStyle = look.bagC; g.fillRect(0, 0, W, H); g.drawImage(im, pad, pad, W - 2 * pad, H - 2 * pad);
      const tex = new T.CanvasTexture(c); tex.anisotropy = 4; const w = 0.104, q = new T.PlaneGeometry(w, w * H / W); q.rotateY(Math.PI);
      q.setAttribute('aC', new T.BufferAttribute(new Float32Array(16).fill(1), 4));
      badge = new T.Mesh(q, decalMaterial(tex)); badge.name = 'badge'; badge.matrixAutoUpdate = false; badge.frustumCulled = false; badge.visible = false; badge.userData.noShadow = badge.userData.noEnv = true; group.add(badge);
    };
    im.src = logo;
  }
  const Mt = new T.Matrix4();
  function sew(m, P) {
    if (!badge) return; badge.visible = look.bag === 'rolltop' && s.fade > 0.5; if (!badge.visible) return;
    const [x, y, z] = badgeAt(look); onBack(badge.matrix, m, P).multiply(Mt.makeTranslation(x, y, z)); badge.matrixWorldNeedsUpdate = true;
  }

  // changes the look; a new body shape is built only when it is needed
  function wear(l) {
    if (SHAPE.some((k) => l[k] !== look[k])) { person.shape(figure(l, 1)); shade.shape(figure(l, 0)); }
    look = { ...l }; C = colours(look);
  }

  // how far back the camera may go, as a share of the full distance
  function clear(x, z, dx, dz, len, y0, dy) {
    let t = 1;
    for (const off of [0, -0.28, 0.28]) {
      const ox = x - dz * off, oz = z + dx * off;
      for (const g of [0, 0.5, 1]) for (const w of walls(x + dx * len * g, z + dz * len * g)) {
        const ex = w[2] - w[0], ez = w[3] - w[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
        const a = ((w[0] - ox) * ez - (w[1] - oz) * ex) / den, b = ((w[0] - ox) * dz - (w[1] - oz) * dx) / den;
        if (a > 0 && a < len && b >= 0 && b <= 1) t = Math.min(t, Math.max(0, a - 0.3) / len);
      }
    }
    if (crowns) for (const c of crowns(x, z)) for (let i = 1; i <= 8; i++) {
      const q = i / 8 * t, px = x + dx * len * q, pz = z + dz * len * q, py = y0 + dy * q;
      if (py > c[3] && Math.hypot(px - c[0], pz - c[1]) < c[2] * 0.85) { t = Math.min(t, Math.max(0, (i - 1) / 8 * t)); break; }
    }
    return t;
  }

  // mirror view: turns the person to a side with free ground, camera in front, picture beside the panel
  function show(st, on) {
    if (on && !s.show) {
      const back = st.bearing; let best = null; s.face ??= back;
      for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI]) { const f = s.face + a, t = clear(st.x, st.z, Math.sin(f), -Math.cos(f), 3.2, 1.2, 0); if (!best || t > best[0] + 0.02) best = [t, f]; if (t > 0.98) break; }
      s.show = { back, dist: 0, t: 0 }; s.face = best[1]; st.bearing = s.face + Math.PI - 0.45; st.pitch = 0; st.go = null;
    } else if (!on && s.show) { st.bearing = s.show.back; s.face = st.bearing; st.pitch = 0.02; s.show = null; camera.clearViewOffset(); }
  }

  // riding: feet turn the pedals while speeding up or keeping pace, rest while rolling; standing, one foot is on the ground
  function riding(st, dt, v, see) {
    if (st.pedal) crank += dt * Math.min(8, Math.max(2.5, v * 1.15));
    const k = Math.max(0, Math.min(1, 1 - (v - 0.2) / 1.2)); ridePose(P2, crank, { ...RIDER, sit: RIDER.sit - 0.035 * k });
    P2[1] += (0.10 - P2[1]) * k; P2[3] += (0.06 - P2[3]) * k; P2[5] += (-0.30 - P2[5]) * k;
    P2[14] = -Math.max(-0.7, Math.min(0.7, Math.abs(see) < 2 ? see : 0)); P2[15] = P2[11] * 0.9 + Math.max(-0.3, Math.min(0.3, st.pitch * 0.5)); P2[17] = st.lean - 0.11 * k;
    return P2;
  }
  const walking = (st, dt, v, turn, see) => gait.go(dt, v, time, { turn: -turn, look: s.show ? -Math.max(-0.5, Math.min(0.5, wrap(see + Math.PI))) * 0.7 : v > 0.15 || Math.abs(see) < 1.6 ? -Math.max(-0.9, Math.min(0.9, see)) : 0, up: s.show ? 0 : Math.max(-0.3, Math.min(0.4, st.pitch * 0.6)) });
  // s.mount: 0 on foot, 1 on the bicycle. In between, for half a second, the walking pose turns into the riding one with a
  // small jump, while the bicycle rolls in from behind. Only the picture takes that time; speed and steering change at once.
  const P3 = newPose(), MOUNT = 0.5;
  function draw(st, dt, v, turn) {
    const on = st.ride && !s.show, see = wrap(st.bearing - s.face), q = s.mount, k = q * q * (3 - 2 * q);
    s.mount = s.show ? 0 : on ? Math.min(1, q + dt / MOUNT) : Math.max(0, q - dt / MOUNT);
    let P = k < 1 ? walking(st, dt, v, turn, see) : null; const R = k > 0 || on ? riding(st, dt, v, see) : null;
    if (k > 0) { if (k < 1) { for (let i = 0; i < P3.length; i++) P3[i] = P[i] + (R[i] - P[i]) * k; P3[10] += Math.sin(q * Math.PI) * 0.10; P = P3; } else P = R; }
    fade.value = s.fade; lit.value = s.show ? 1.1 : 0; there.value = s.fade * Math.min(1, k * 1.6);
    const m = placed(st.x, st.z, Math.PI - s.face, 1, P), seen = s.fade > 0;
    for (const c of [person, shade]) { c.begin(); if (seen) c.put(m, P, C); c.end(); } sew(m, P);
    const back = (1 - k) * 0.7, m2 = back ? Mt.copy(m).setPosition(st.x - Math.sin(s.face) * back, 0, st.z + Math.cos(s.face) * back) : m;
    for (const c of [cycle, track]) { c.begin(); if (there.value > 0) c.put(m2, P, BIKE); c.end(); }
  }

  // places the camera for the walker state st; dt = 0 snaps
  function rig(st, dt) {
    const v = Math.hypot(st.vx, st.vz); let turn = 0; time += dt;
    if (s.face === null || (dt === 0 && !s.show)) s.face = st.bearing;
    if (st.ride && !s.show) s.face += wrap(st.h - s.face) * (dt && s.mount < 1 ? Math.min(1, dt * 14) : 1); else if (v > 0.15 && !s.show) { const d = wrap(Math.atan2(st.vx, -st.vz) - s.face), k = d * (dt ? 1 - Math.exp(-dt * 8) : 1); s.face += k; if (dt) turn = Math.max(-1, Math.min(1, k / dt * 0.35)); }
    if (s.show) {
      const w = innerWidth, h = innerHeight, tall = w < 760 && h > w, half = Math.tan(camera.fov * Math.PI / 360), D = 0.98 / (half * (tall ? 0.60 : 0.86)), fx = Math.sin(st.bearing), fz = -Math.cos(st.bearing);
      const t = clear(st.x, st.z, -fx, -fz, D, 1.2, 0), d = Math.max(1.3, D * t), p = Math.max(-0.35, Math.min(0.12, st.pitch - 0.05));
      camera.position.set(st.x - fx * d * Math.cos(p), Math.max(0.3, 0.94 - Math.sin(p) * d), st.z - fz * d * Math.cos(p)); camera.rotation.order = 'YXZ'; camera.rotation.set(p, -st.bearing, 0);
      if (tall) camera.setViewOffset(w, h, 0, h * 0.145, w, h); else camera.setViewOffset(w, h, Math.min(200, w * 0.2), 0, w, h);
      camera.updateMatrixWorld(); s.fade = 1; draw(st, dt, 0, 0); return;
    }
    const p = st.pitch - TILT, cp = Math.cos(p), fx = Math.sin(st.bearing), fz = -Math.cos(st.bearing), y0 = HEAD + LIFT;
    far = dt ? far + ((st.ride ? FAR : 1) - far) * Math.min(1, dt * 3) : st.ride ? FAR : 1;
    let len = DIST * far * cp, dy = -Math.sin(p) * DIST * far;
    if (y0 + dy < 0.35) { const k = (y0 - 0.35) / -dy; len *= k; dy *= k; }     // never below the ground
    const t = clear(st.x, st.z, -fx, -fz, len, y0, dy); s.want = s.close ? 0 : t * DIST;       // close: step into the visitor's own eyes
    s.dist = dt ? s.dist + (s.want - s.dist) * (1 - Math.exp(-dt * (s.want < s.dist ? (s.close ? 3 : 14) : 2.2))) : s.want;
    const q = s.dist / DIST;
    camera.position.set(st.x - fx * len * q, HEAD + LIFT * Math.min(1, q * 2) + dy * q, st.z - fz * len * q);
    camera.rotation.order = 'YXZ'; camera.rotation.set(p, -st.bearing, 0); camera.updateMatrixWorld();
    const d = Math.hypot(len, dy) * q; s.fade = Math.max(0, Math.min(1, (d - NEAR_HIDE) / (NEAR_FULL - NEAR_HIDE)));
    draw(st, dt, v, turn);
  }
  return { s, rig, group, body, flat, wear, show, get look() { return look; }, set(on) { s.on = on; group.visible = on; s.face = null; },
    // a view that opens shows the bicycle as it is now; getting on or off starts the movement
    mount(k) { s.mount = k; } };
}
