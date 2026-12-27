// A small flock of pigeons on the ground somewhere ahead. They peck and turn, fly off when the visitor
// comes close, and later sit somewhere else. One draw call of about 700 triangles.
import * as T from 'three';
import { material } from '../../engine/shade.js';

const N = 9, GONE = 5;                                                     // birds; seconds until they are out of sight

function pigeon() {
  const p = [], n = [], c = [], w = [], idx = [], SEG = 6;
  // body from tail to beak: [z, y, half width, half height, grey]
  const R = [[-0.17, 0.085, 0.022, 0.004, 0.30], [-0.10, 0.092, 0.030, 0.018, 0.42], [-0.02, 0.105, 0.052, 0.048, 0.55], [0.05, 0.122, 0.048, 0.050, 0.50], [0.09, 0.155, 0.028, 0.030, 0.33], [0.115, 0.192, 0.024, 0.026, 0.36], [0.145, 0.190, 0.010, 0.011, 0.30], [0.172, 0.182, 0.002, 0.002, 0.75]];
  R.forEach(([z, y, a, b, g], r) => { for (let k = 0; k < SEG; k++) { const t = k / SEG * Math.PI * 2, x = Math.cos(t), h = Math.sin(t); p.push(x * a, y + h * b, z); n.push(x, h, r < 2 ? -0.2 : r > 5 ? 0.4 : 0.05); c.push(g, g * (r === 4 ? 1.25 : 1.02), g * (r === 4 ? 1.1 : 1.08)); w.push(0); if (r) { const o = r * SEG, q = (k + 1) % SEG; idx.push(o + k, o + q, o - SEG + q, o + k, o - SEG + q, o - SEG + k); } } });
  for (const s of [-1, 1]) {                                               // wings: folded away while sitting; legs
    const b = p.length / 3; for (const [x, z, k] of [[0.03, 0.06, 0], [0.03, -0.07, 0], [0.17, 0.075, 0.55], [0.17, -0.06, 0.55], [0.31, -0.01, 1], [0.27, -0.07, 1]]) { p.push(s * x, 0.135, z); n.push(0, 1, 0); const g = k === 1 ? 0.16 : 0.58; c.push(g, g, g * 1.06); w.push(k + 0.001); }
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3, b + 2, b + 4, b + 3, b + 3, b + 4, b + 5);
    const l = p.length / 3; p.push(s * 0.018, 0.07, 0.008, s * 0.018, 0.07, -0.008, s * 0.020, 0, 0.012); for (let k = 0; k < 3; k++) { n.push(s, 0, 0); c.push(0.62, 0.25, 0.2); w.push(0); } idx.push(l, l + 1, l + 2);
  }
  const g = new T.BufferGeometry(), f = (k, a, m) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), m)); f('position', p, 3); f('normal', n, 3); f('aC', c, 3); f('aW', w, 1); g.setIndex(idx); return g;
}
const VS = /* glsl */`
attribute vec3 aC;attribute float aW;attribute vec4 iA;varying vec3 vP,vN,vC;
void main(){                                          // iA: wing beat, how far the wings are open, pecking, shade of grey
  vec3 p=position,n=normal;
  if(aW>0.)p.y+=sin(iA.x-aW*0.9)*aW*0.24*iA.y,p.x*=iA.y;
  float a=iA.z*0.95,c=cos(a),s=sin(a);p.y-=0.075;p.yz=vec2(p.y*c-p.z*s,p.z*c+p.y*s);p.y+=0.075;n.yz=vec2(n.y*c-n.z*s,n.z*c+n.y*s);
  vec4 q=WMAT*vec4(p,1.);vP=q.xyz;vN=normalize(mat3(WMAT)*n);vC=aC*iA.w;gl_Position=projectionMatrix*viewMatrix*q;
}`;
const FS = /* glsl */`
varying vec3 vP,vN,vC;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;gl_FragColor=vec4(fin(shade(lin(vC),n,shadow(vP,n),1.),vP),1.);}`;

export function createFlock(r) {
  const mesh = new T.InstancedMesh(pigeon(), material({ name: 'pigeons', vs: VS, fs: FS, side: T.DoubleSide }), N), A = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4), o = new T.Object3D();
  A.setUsage(T.DynamicDrawUsage); mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.geometry.setAttribute('iA', A); mesh.frustumCulled = false; mesh.userData.noShadow = mesh.userData.noEnv = true; mesh.visible = false;
  const B = []; for (let i = 0; i < N; i++) B.push({ ph: r() * 9, tone: 0.75 + r() * 0.4 });
  const s = { mode: 'none', x: 0, z: 0, t: 0, wait: 2 };

  // a free spot beside a footpath, ahead of the visitor and far enough not to be seen arriving
  function settle(st, G) {
    for (let n = 0; n < 25; n++) {
      const e = G.long[Math.floor(r() * G.long.length)]; if (G.C[e] !== 0) continue;
      const a = G.E[e * 2], b = G.E[e * 2 + 1], ax = G.X(a), az = G.Z(a), dx = G.X(b) - ax, dz = G.Z(b) - az, l = Math.hypot(dx, dz), k = r(), side = (r() < 0.5 ? -1 : 1) * (1 + r() * 1.5);
      const x = ax + dx * k - dz / l * side, z = az + dz * k + dx / l * side, ex = x - st.x, ez = z - st.z, d = Math.hypot(ex, ez);
      if (d < 24 || d > 55 || ex * Math.sin(st.bearing) - ez * Math.cos(st.bearing) < d * 0.6 || ![[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].every(([i, j]) => G.ok(x + i, z + j))) continue;
      s.x = x; s.z = z; s.mode = 'sit'; s.t = 0;
      B.forEach((q, i) => { const t = i * 2.4, m = 0.35 + 0.42 * Math.sqrt(i); q.x = x + Math.cos(t) * m; q.z = z + Math.sin(t) * m; q.h = r() * 6.3; q.y = 0; q.go = undefined; });
      return;
    }
  }
  function update(dt, time, st, G) {
    s.t += dt; if (s.mode === 'none') { if ((s.wait -= dt) <= 0) { s.wait = 1; settle(st, G); } mesh.visible = false; if (s.mode === 'none') return; }
    const d = Math.hypot(s.x - st.x, s.z - st.z);
    if (s.mode === 'sit' && d < 4.5 + st.speed * 0.8) {                    // off they go, away from the visitor, one after the other
      s.mode = 'fly'; s.t = 0; let away = Math.atan2(s.x - st.x, s.z - st.z);
      const free = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8].find((a) => [5, 10, 16, 22].every((m) => G.ok(s.x + Math.sin(away + a) * m, s.z + Math.cos(away + a) * m))); away += free || 0;      // not into a building
      for (const q of B) { q.go = r() * 0.45; q.dir = away + (r() - 0.5) * 1.0; q.up = 2.4 + r() * 1.4; q.sp = 5 + r() * 2; }
    }
    if ((s.mode === 'sit' && d > 75) || (s.mode === 'fly' && s.t > GONE)) { s.mode = 'none'; s.wait = 5 + r() * 8; mesh.visible = false; return; }
    B.forEach((q, i) => {
      let open = 0, peck = 0, beat = 0; const f = s.mode === 'fly' ? s.t - q.go : -1;
      if (f > 0) {
        open = Math.min(1, f * 6); beat = f * 34 + q.ph; const k = Math.min(1, f * 1.6); q.x += Math.sin(q.dir) * q.sp * k * dt; q.z += Math.cos(q.dir) * q.sp * k * dt; q.y += q.up * Math.min(1, f * 2.5) * dt; q.dir += Math.sin(q.ph) * 0.25 * dt;
        const w = q.dir - q.h; q.h += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 9);
      } else { const w = Math.sin(time * 0.9 + q.ph * 3); peck = Math.max(0, w) * (0.55 + 0.45 * Math.sin(time * 9 + q.ph)); if (w < -0.6) { q.h += Math.sin(q.ph + time * 0.3) * dt * 1.6; q.x += Math.sin(q.h) * 0.12 * dt; q.z += Math.cos(q.h) * 0.12 * dt; } }
      const size = 1.12 * Math.min(1, s.mode === 'fly' ? (GONE - s.t) * 2 : s.t * 2 + 0.01);
      o.position.set(q.x, q.y + 0.03, q.z); o.rotation.set(-0.35 * open, q.h, 0, 'YXZ'); o.scale.setScalar(Math.max(0.01, size)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); A.setXYZW(i, beat, open, peck, q.tone);
    });
    mesh.visible = true; mesh.instanceMatrix.needsUpdate = true; A.needsUpdate = true;
  }
  return { mesh, update, state: s };
}
