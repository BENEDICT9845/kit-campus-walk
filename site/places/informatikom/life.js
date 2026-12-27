// Quiet background life: people walking, people cycling and some birds. A few follow fixed ways around
// InformatiKOM; the others wander along the campus paths and roads and stay near the visitor, so two
// dozen figures are enough for the whole campus. Figures are animated in the vertex shader and cast
// a flattened shadow that respects the baked building shadows. Five draw calls in all.
import * as T from 'three';
import { Builder, hex, rng } from '../../engine/geom.js';
import { material } from '../../engine/shade.js';

const VS = /* glsl */`
uniform float uTime;
attribute vec4 aC;attribute vec4 iA;attribute vec3 iB,iD;
varying vec3 vP,vN;varying vec4 vC;
uniform vec3 uSun;
void main(){
  vec3 p=position,n=normal;
  float ph=iA.x+uTime*iA.y,part=uv.x;
  if(part>0.5){
    float sgn=(part<1.5||(part>3.5&&part<4.5))?1.:-1.;
    float amp=part<2.5?0.55:0.42;if(part>4.5)amp=0.0;
    float a=sin(ph)*sgn*amp*iA.z;float c=cos(a),s=sin(a);
    float y=p.y-uv.y;p=vec3(p.x,uv.y+y*c-p.z*s,y*s+p.z*c);n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c);
  }
  p.y+=abs(sin(ph))*0.025*iA.z;
  vec4 w=WMAT*vec4(p,1.);
#ifdef FLAT
  w.xyz-=uSun*(w.y/uSun.y);w.y=0.02;
#endif
  vP=w.xyz;vN=normalize(mat3(WMAT)*n);vC=aC;if(aC.r>0.99&&aC.g<0.01)vC.rgb=iB;else if(aC.b>0.99&&aC.r<0.01)vC.rgb=iD;      // key colours: each figure has its own clothes
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */`
varying vec3 vP,vN;varying vec4 vC;
void main(){
#ifdef FLAT
  float sh=shadow(vP,vec3(0.,1.,0.));float d=distance(vP,uCam);
  gl_FragColor=vec4(vec3(mix(1.,0.36,sh*smoothstep(160.,60.,d))),1.);
#else
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  gl_FragColor=vec4(fin(shade(lin(vC.rgb),n,shadow(vP,n),vC.a),vP),1.);
#endif
}`;

function tag(B, part, pivot, fn) { const i0 = B.u.length; fn(); for (let i = i0; i < B.u.length; i += 2) { B.u[i] = part; B.u[i + 1] = pivot; } }

function person(B, shirt, trousers, skin, hair, bag) {
  // faces +z (walking direction)
  B.cyl(0, 0.86, 0, 1.44, 0.17, 0.19, 8, shirt, 3); B.cyl(0, 1.44, 0, 1.5, 0.19, 0.07, 8, shirt, 0);
  B.cyl(0, 1.5, 0, 1.56, 0.055, 0.055, 6, skin, 0); B.cyl(0, 1.55, 0, 1.69, 0.085, 0.105, 8, skin, 0); B.cyl(0, 1.69, 0, 1.79, 0.105, 0.06, 8, hair, 2);
  if (bag) B.box(0, 1.2, -0.2, 0.28, 0.4, 0.14, bag);
  B.u.fill(0);                                       // everything so far stays still; only the limbs below swing
  for (const [sx, part] of [[-1, 1], [1, 2]]) tag(B, part, 0.88, () => { B.cyl(sx * 0.09, 0.07, 0, 0.88, 0.065, 0.085, 6, trousers, 0); B.box(sx * 0.09, 0.04, 0.05, 0.1, 0.08, 0.26, hex('#e8e6df')); });
  for (const [sx, part] of [[-1, 4], [1, 3]]) tag(B, part, 1.4, () => { B.cyl(sx * 0.25, 0.82, 0, 1.42, 0.045, 0.06, 6, shirt, 0); B.cyl(sx * 0.25, 0.72, 0, 0.82, 0.04, 0.045, 6, skin, 1); });
}

const TOPS = ['#2f6f73', '#c9c5ba', '#7c2f36', '#31456b', '#d9b24c', '#5c6b4a', '#1f2226', '#b7603f', '#8a93a3', '#e7e3da'].map((h) => hex(h)), LEGS = ['#2b3440', '#3b4a63', '#23262b', '#6d6555', '#4a5566'].map((h) => hex(h));
const TOP = [1, 0, 0, 1], LEG = [0, 0, 1, 1];                               // key colours, replaced per figure in the shader
const WALKERS = 18, RIDERS = 8;

export function buildLife(drain) {
  const group = new T.Group(); group.name = 'life'; const r = rng(4711);
  const mk = (geo, n, defs, extra = {}) => {
    const m = new T.InstancedMesh(geo, material({ name: 'life', vs: VS, fs: FS, side: T.DoubleSide, defines: defs, ...extra }), n);
    m.frustumCulled = false; m.userData.noShadow = true; m.userData.noEnv = true; group.add(m); return m;
  };
  const flat = { transparent: true, depthWrite: true };
  const flatMat = (m) => { const f = m.material; f.blending = T.CustomBlending; f.blendSrc = T.ZeroFactor; f.blendDst = T.SrcColorFactor; f.depthFunc = T.LessDepth; f.polygonOffset = true; f.polygonOffsetFactor = -1; f.polygonOffsetUnits = -3; m.renderOrder = -3; };
  // one kind of figure: a body mesh and its shadow, sharing geometry and per-figure data
  function kind(geo, n, gait, step) {
    const iA = new Float32Array(n * 4), iB = new Float32Array(n * 3), iD = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { iB.set(TOPS[Math.floor(r() * TOPS.length)].slice(0, 3), i * 3); iD.set(LEGS[Math.floor(r() * LEGS.length)].slice(0, 3), i * 3); }
    geo.setAttribute('iA', new T.InstancedBufferAttribute(iA, 4)); geo.setAttribute('iB', new T.InstancedBufferAttribute(iB, 3)); geo.setAttribute('iD', new T.InstancedBufferAttribute(iD, 3));
    const a = mk(geo, n, {}), s = mk(geo, n, { FLAT: 1 }, flat); flatMat(s); s.instanceMatrix = a.instanceMatrix;
    return { a, iA, gait, step };
  }
  const P = new Builder(); person(P, TOP, LEG, hex('#cf9c7a'), hex('#33261f'), hex('#39404a'));
  // cyclist: bike and rider in one geometry, legs pedal
  const B = new Builder(), tyre = hex('#1b1c1e'), fr = hex('#2a3b4a');
  const ring = (zc) => { let p = null; for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.2832, q = [0, 0.34 + Math.sin(a) * 0.34, zc + Math.cos(a) * 0.34]; if (p) B.tube(p, q, 0.024, 0.024, 3, tyre); p = q; } };
  ring(-0.53); ring(0.53);
  B.tube([0, 0.3, -0.05], [0, 0.9, -0.22], 0.02, 0.02, 4, fr).tube([0, 0.3, -0.05], [0, 0.95, 0.36], 0.022, 0.022, 4, fr).tube([0, 0.9, -0.22], [0, 0.95, 0.36], 0.02, 0.02, 4, fr).tube([0, 0.9, -0.22], [0, 0.34, -0.53], 0.014, 0.014, 3, fr).tube([0, 1.05, 0.34], [0, 0.34, 0.53], 0.016, 0.016, 3, fr);
  B.tube([-0.26, 1.07, 0.34], [0.26, 1.07, 0.34], 0.013, 0.013, 3, tyre);
  const shirt = TOP, skin = hex('#d6a17d');
  B.tube([0, 1.0, -0.2], [0, 1.5, 0.12], 0.17, 0.18, 8, shirt); B.cyl(0, 1.55, 0.2, 1.7, 0.085, 0.1, 8, skin, 0); B.cyl(0, 1.66, 0.2, 1.8, 0.115, 0.07, 8, hex('#20242a'), 2);
  for (const sx of [-1, 1]) { B.tube([sx * 0.2, 1.45, 0.14], [sx * 0.25, 1.08, 0.34], 0.045, 0.04, 5, skin); }
  B.u.fill(0);                                       // bike, body and arms stay still; only the legs pedal
  for (const [sx, part] of [[-1, 1], [1, 2]]) tag(B, part, 0.98, () => { B.tube([sx * 0.11, 0.98, -0.16], [sx * 0.11, 0.58, 0.12], 0.07, 0.055, 6, LEG); B.tube([sx * 0.11, 0.58, 0.12], [sx * 0.11, 0.2, 0.02], 0.05, 0.04, 6, LEG); });
  const walk = kind(P.build(), WALKERS, 1, 3.6), ride = kind(B.build(), RIDERS, 0.5, 2.2);
  // fixed ways around the first view: the cycle path, the pavement and both sides of the road
  const fixed = [
    { k: walk, i: 0, x: z => 106.9, z0: -40, z1: 195, sp: 1.35, t: 0.42 }, { k: walk, i: 1, x: z => 105.9, z0: 195, z1: -40, sp: 1.25, t: 0.2 },
    { k: walk, i: 2, x: z => drain(z) - 3.4, z0: 175, z1: 20, sp: 1.4, t: 0.72 },
    { k: ride, i: 0, x: z => drain(z) - 2.25, z0: 200, z1: -60, sp: 4.6, t: 0.86 }, { k: ride, i: 1, x: z => 110.4, z0: -60, z1: 200, sp: 4.2, t: 0.3 },
  ];
  const free = [];
  for (let i = 3; i < WALKERS; i++) free.push({ k: walk, i, sp: 1.15 + r() * 0.45, side: 0.6 + r() * 0.5, room: 0.9 });
  for (let i = 2; i < RIDERS; i++) free.push({ k: ride, i, sp: 3.6 + r() * 1.2, side: 0.9, room: 1.4, bike: true });
  let G = null, busy = 1;
  // birds
  const bg = new T.BufferGeometry();
  bg.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0.12, -0.55, 0, -0.1, 0, 0, -0.12, 0, 0, 0.12, 0, 0, -0.12, 0.55, 0, -0.1]), 3));
  bg.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0]), 2));
  const NB = 7, birds = new T.InstancedMesh(bg, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uTime: { value: 0 } },
    vertexShader: `uniform float uTime;attribute vec4 iA;void main(){vec3 p=position;p.y+=uv.x*sin(uTime*iA.y+iA.x)*0.28;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader: `void main(){gl_FragColor=vec4(0.10,0.11,0.13,1.);}` }), NB);
  const bi = new Float32Array(NB * 4), rr = rng(5); for (let i = 0; i < NB; i++) { bi[i * 4] = rr() * 6.28; bi[i * 4 + 1] = 7 + rr() * 4; }
  bg.setAttribute('iA', new T.InstancedBufferAttribute(bi, 4)); birds.frustumCulled = false; birds.userData.noShadow = true; birds.userData.noEnv = true; group.add(birds);
  const birdU = birds.material.uniforms.uTime;

  // ---- wandering along the campus paths
  function roam(nav) {
    const { E, C, X, Z, m } = nav.edges, adj = []; const long = [];
    for (let e = 0; e < m; e++) { const a = E[e * 2], b = E[e * 2 + 1]; (adj[a] = adj[a] || []).push([b, e]); (adj[b] = adj[b] || []).push([a, e]); if (Math.hypot(X(a) - X(b), Z(a) - Z(b)) > 4) long.push(e); }
    G = { E, C, X, Z, adj, long, ok: nav.ground.ok };
  }
  // puts a figure on a random path 40 to 85 metres from the visitor, never closer
  function place(f, st) {
    for (let n = 0; n < 60; n++) {
      const e = G.long[Math.floor(r() * G.long.length)]; if (f.bike ? G.C[e] === 2 : G.C[e] !== 0) continue;
      const a = G.E[e * 2], b = G.E[e * 2 + 1], d = Math.hypot(G.X(a) - st.x, G.Z(a) - st.z); if (d < 40 || d > 85) continue;
      [f.a, f.b] = r() < 0.5 ? [a, b] : [b, a]; f.d = 0; f.x = G.X(f.a); f.z = G.Z(f.a); f.h = undefined; f.grow = 0; return true;
    }
    return false;
  }
  function wander(f, dt, st) {
    if (f.a === undefined || Math.hypot(f.x - st.x, f.z - st.z) > 100) { if (!place(f, st)) return false; }
    let ax = G.X(f.a), az = G.Z(f.a), dx = G.X(f.b) - ax, dz = G.Z(f.b) - az, l = Math.hypot(dx, dz) || 1; f.d += f.sp * dt;
    while (f.d >= l) {                                                     // next path: mostly straight on, seldom into a dead end, never straight back if there is a choice
      f.d -= l; let best = -9, to = f.a;
      for (const [n, e] of G.adj[f.b]) { if (n === f.a || (f.bike && G.C[e] === 2) || (!f.bike && G.C[e] === 1 && r() < 0.8)) continue; const ex = G.X(n) - G.X(f.b), ez = G.Z(n) - G.Z(f.b), q = (ex * dx + ez * dz) / (l * (Math.hypot(ex, ez) || 1)) + r() * 1.2 - (G.adj[n].length < 2 ? 3 : 0); if (q > best) { best = q; to = n; } }
      f.a = f.b; f.b = to; ax = G.X(f.a); az = G.Z(f.a); dx = G.X(f.b) - ax; dz = G.Z(f.b) - az; l = Math.hypot(dx, dz) || 1;
    }
    let tx = ax + dx / l * f.d - dz / l * f.side, tz = az + dz / l * f.d + dx / l * f.side;                 // keeps to the right
    if (!G.ok(tx, tz)) { tx = ax + dx / l * f.d; tz = az + dz / l * f.d; }
    const nx = tx - st.x, nz = tz - st.z, q = Math.hypot(nx, nz); if (q < f.room && q > 0.01) { tx = st.x + nx / q * f.room; tz = st.z + nz / q * f.room; }        // steps aside for the visitor
    const k = 1 - Math.exp(-dt * 3); f.x += (tx - f.x) * k; f.z += (tz - f.z) * k;
    const want = Math.atan2(dx, dz); if (f.h === undefined) f.h = want; let dh = want - f.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); f.h += dh * (1 - Math.exp(-dt * 4)); f.grow = Math.min(1, f.grow + dt * 1.5);
    return true;
  }

  const o = new T.Object3D();
  const put = (k, i, x, z, h, scale, sp) => { o.position.set(x, 0, z); o.rotation.set(0, h, 0); o.scale.setScalar(scale); o.updateMatrix(); k.a.setMatrixAt(i, o.matrix); k.iA[i * 4] = i * 2.4; k.iA[i * 4 + 1] = sp * k.step; k.iA[i * 4 + 2] = k.gait; };
  function update(dt, time, st) {
    for (const p of fixed) {
      const len = Math.abs(p.z1 - p.z0), dir = Math.sign(p.z1 - p.z0); p.t = (p.t + dt * p.sp / len) % 1;
      const z = p.z0 + (p.z1 - p.z0) * p.t, x = p.x(z); put(p.k, p.i, x, z, Math.atan2(p.x(z + dir) - x, dir), 1, p.sp);
    }
    free.forEach((f, n) => { const on = G && st && n < free.length * busy && wander(f, dt, st); put(f.k, f.i, on ? f.x : 0, on ? f.z : 0, on ? f.h : 0, on ? 0.94 + (f.i % 4) * 0.03 : 0, f.sp); if (on && f.grow < 1) { o.scale.multiplyScalar(Math.max(0.01, f.grow)); o.updateMatrix(); f.k.a.setMatrixAt(f.i, o.matrix); } });
    for (const k of [walk, ride]) { k.a.instanceMatrix.needsUpdate = true; k.a.geometry.attributes.iA.needsUpdate = true; }
    birdU.value = time;
    for (let i = 0; i < NB; i++) {
      const a = time * (0.10 + i * 0.012) + i * 2.1, R = 34 + i * 7, cx = 96 + (i % 3) * 22, cz = 52 + (i % 2) * 40;
      o.position.set(cx + Math.cos(a) * R, 30 + i * 3.5 + Math.sin(a * 1.7) * 3, cz + Math.sin(a) * R); o.rotation.set(0, -a, 0.25); o.scale.setScalar(1.1); o.updateMatrix(); birds.setMatrixAt(i, o.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  // calm(): fewer figures on a device that struggles
  return { group, update, roam, calm() { busy = 0.4; }, figures: () => free.filter((f) => f.a !== undefined).map((f) => ({ x: f.x, z: f.z, bike: !!f.bike })) };
}
