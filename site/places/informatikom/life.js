// Quiet background life: people walking, people cycling and some birds. A few follow fixed ways around
// InformatiKOM; the others wander along the campus paths and roads and stay near the visitor, so two
// dozen figures are enough for the whole campus. Body, clothes and movement come from engine/people.js.
// Only figures in view are drawn, the few close ones with a face and finer shapes.
import * as T from 'three';
import { rng } from '../../engine/geom.js';
import { figure, crowd, createGait, newPose, ridePose, sitPose, bicycle, RIDER, placed, colours, OPTIONS, wave, WAVE } from '../../engine/people.js';
import { createFlock } from './flock.js';
import { LOGO_STRUCTURE } from '../../looks.js';
import { GROUP, PHOTOGRAPHER, at } from '../campus/logo.js';


// a few kinds of people; every figure of a kind has its own colours
const KINDS = [
  { look: { body: 'woman', hair: 'long', top: 'dress', bag: 'none' }, n: 5 },
  { look: { body: 'man', hair: 'short', top: 'hoodie', bag: 'backpack' }, n: 5 },
  { look: { body: 'woman', hair: 'ponytail', top: 'hoodie', bag: 'backpack' }, n: 4 },
  { look: { body: 'man', hair: 'short', top: 'tshirt', bag: 'none' }, n: 4 },
];
const NEAR = 13, SHADOW = 75, CLOSE = 2;                                     // metres: finer figure, shadow; most fine figures per kind
const BAGS = ['#39404a', '#7c2f36', '#34486b', '#8a7452', '#5c6b4a', '#23262b'];
const WALKERS = 18, RIDERS = 8, GROUP_SEEN = 60;
// a phone in the right hand, upright when the arm is held out as in pose()
const phone = (S) => { const a = 2.25, c = Math.cos(a), s = Math.sin(a); S.tube([-0.075, 0.075].map((k) => ({ c: [-0.238, 0.742 + c * k, 0.02 + s * k], a: 0.037, b: 0.005, v: [0, -s, c], e: 8, j: [2, -1, 2] })), 8, 7); };

export function buildLife(drain, camera) {
  const group = new T.Group(); group.name = 'life'; const r = rng(4711), any = (l) => l[Math.floor(r() * l.length)];
  const layer = (geo, n, flat) => { const c = crowd(geo, n, flat); group.add(c.mesh); return c; };
  let nr = 0;
  const dress = (bare) => { const skin = any([0, 0, 1, 1, 2, 3, 4].map((i) => OPTIONS.skin[i])), tights = any([skin, skin, '#26282e']); return colours({ skin, hairC: any(OPTIONS.hairC.slice(0, 5)), topC: OPTIONS.topC[nr++ * 3 % 8], legC: bare ? tights : any(OPTIONS.legC), bagC: any(BAGS), shoeC: any(['#e9e6de', '#2b2f36', '#8a8f96']) }); };
  const walk = [], ride = [];
  const kinds = KINDS.map((k) => ({ low: layer(figure(k.look, 0), k.n + 1), fine: layer(figure(k.look, 1), CLOSE), n: k.n }));
  // women and men take turns, so that every group of figures is mixed, also the first ones around InformatiKOM
  for (let i = 0; i < WALKERS; i++) walk.push({ k: kinds[i % 4], C: dress(i % 4 === 0), tall: i % 2 ? 1.02 : 0.96, gait: createGait(i * 0.137), on: false });
  const rider = { body: 'man', hair: 'short', top: 'tshirt', bag: 'none' }, riders = [{ ...rider, body: 'woman', hair: 'long' }, rider].map((l) => ({ low: layer(figure(l, 0, bicycle), RIDERS / 2) }));
  for (let i = 0; i < RIDERS; i++) ride.push({ k: riders[i % 2], C: dress(), tall: i % 2 ? 1 : 0.97, P: newPose(), turn: i, on: false });
  const shade = layer(figure(KINDS[2].look, -1), WALKERS + GROUP.length + 1, true), shadeR = layer(figure(rider, -1, bicycle), RIDERS, true);
  // fixed ways around the first view: the cycle path, the pavement and both sides of the road
  const fixed = [
    { k: walk, i: 0, x: z => 106.9, z0: -40, z1: 195, sp: 1.35, t: 0.42 }, { k: walk, i: 1, x: z => 105.9, z0: 195, z1: -40, sp: 1.25, t: 0.2 },
    { k: walk, i: 2, x: z => drain(z) - 3.4, z0: 175, z1: 20, sp: 1.4, t: 0.72 },
    { k: ride, i: 0, x: z => drain(z) - 2.25, z0: 200, z1: -60, sp: 4.6, t: 0.86 }, { k: ride, i: 1, x: z => 110.4, z0: -60, z1: 200, sp: 4.2, t: 0.3 },
  ];
  const free = [];
  for (let i = 3; i < WALKERS; i++) free.push({ k: walk, i, sp: 1.15 + r() * 0.45, side: 0.6 + r() * 0.5, room: 0.9 });
  for (let i = 2; i < RIDERS; i++) free.push({ k: ride, i, sp: 3.6 + r() * 1.2, side: 0.9, room: 1.4, bike: true });
  // people having their picture taken in front of the KIT letters; they look at the one with the phone
  const camera2 = layer(figure({ body: 'woman', hair: 'headscarf', top: 'hoodie', bag: 'none' }, 0, phone), 1), [cx, cz] = at(PHOTOGRAPHER.u, PHOTOGRAPHER.d), [lx, lz] = at(0, 0);
  const posing = !LOGO_STRUCTURE ? [] : [...GROUP, PHOTOGRAPHER].map((p, i) => { const [x, z] = at(p.u, p.d), shoots = p === PHOTOGRAPHER; return { ...p, x, z, h: shoots ? Math.atan2(lx - x, lz - z) : Math.atan2(cx - x, cz - z), k: shoots ? { low: camera2 } : kinds[p.kind], C: dress(p.kind === 0), gait: createGait(0.31 + i * 0.217), shoots }; });
  let G = null, busy = 1, me = null, nextWave = 4;                          // seconds until somebody may wave at the visitor again
  const flock = createFlock(rng(77)); group.add(flock.mesh);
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
  const view = new T.Frustum(), vm = new T.Matrix4(), ball = new T.Sphere();
  // draws figure i of a list if it is in view, with its shadow
  function put(list, i, x, z, h, scale, sp, dt, time) {
    const f = list[i], cam = camera.position; ball.center.set(x, 0.9, z); ball.radius = 3.4;
    const d = Math.hypot(x - cam.x, z - cam.z); let P;
    if (list === ride) { f.turn += dt * sp * 1.15; P = f.P; if (!view.intersectsSphere(ball)) return; ridePose(P, f.turn, RIDER); }
    else {
      const seen = view.intersectsSphere(ball); let look = 0;
      if (me && (f.wave !== undefined || nextWave <= 0)) {                  // somebody coming towards the visitor looks over and waves
        const dx = me.x - x, dz = me.z - z, q = Math.hypot(dx, dz); look = Math.atan2(dx, dz) - h; look = Math.atan2(Math.sin(look), Math.cos(look));
        if (f.wave === undefined && seen && q > 3 && q < 7.5 && Math.abs(look) < 1.1) { f.wave = 0; nextWave = 14 + r() * 16; }
      }
      P = f.gait.go(dt, sp, time, { look: f.wave === undefined ? 0 : Math.max(-1.1, Math.min(1.1, look)) });
      if (f.wave !== undefined) { f.wave += dt; wave(P, f.wave); if (f.wave > WAVE) f.wave = undefined; }
      if (!seen) return;
    }
    const m = placed(x, z, h, scale * f.tall, P);
    if (d < SHADOW) (list === ride ? shadeR : shade).put(m, P, f.C);
    ball.radius = 1.4; if (!view.intersectsSphere(ball)) return;
    const k = f.k; (k.fine && d < NEAR && k.fine.mesh.count < CLOSE ? k.fine : k.low).put(m, P, f.C);
  }
  // the group at the KIT letters: breathes, looks around a little, and one of them waves for the picture now and then
  function pose(f, dt, time) {
    const cam = camera.position, d = Math.hypot(f.x - cam.x, f.z - cam.z); ball.center.set(f.x, 0.9, f.z); ball.radius = 1.4;
    if (d > GROUP_SEEN || !view.intersectsSphere(ball)) return;
    const P = f.gait.go(dt, 0, time);
    if (f.sit) sitPose(P, f.sit); else if (f.shoots) { P[6] = 1.1; P[8] = 1.15; P[14] = -0.12; P[15] = 0; }
    if (f.waves) wave(P, time % 19 - 6);
    const m = placed(f.x, f.z, f.h, f.tall, P); if (!f.sit) shade.put(m, P, f.C);           // the seat hides the shadow of the one who sits
    (f.k.fine && d < NEAR && f.k.fine.mesh.count < CLOSE ? f.k.fine : f.k.low).put(m, P, f.C);
  }
  const layers = [camera2, ...kinds.flatMap((k) => [k.low, k.fine]), ...riders.map((k) => k.low), shade, shadeR];
  function update(dt, time, st) {
    me = st; nextWave -= dt;
    view.setFromProjectionMatrix(vm.multiplyMatrices(camera.projectionMatrix, vm.copy(camera.matrixWorld).invert())); for (const l of layers) l.begin();
    for (const p of fixed) {
      const len = Math.abs(p.z1 - p.z0), dir = Math.sign(p.z1 - p.z0); p.t = (p.t + dt * p.sp / len) % 1;
      const z = p.z0 + (p.z1 - p.z0) * p.t, x = p.x(z); put(p.k, p.i, x, z, Math.atan2(p.x(z + dir) - x, dir), 1, p.sp, dt, time);
    }
    free.forEach((f, n) => { if (G && st && n < free.length * busy && wander(f, dt, st)) put(f.k, f.i, f.x, f.z, f.h, (0.94 + (f.i % 4) * 0.03) * Math.max(0.01, f.grow), f.sp, dt, time); });
    if (st) for (const f of posing) pose(f, dt, time);
    for (const l of layers) l.end();
    birdU.value = time; if (G && st) flock.update(dt, time, st, G);
    for (let i = 0; i < NB; i++) {
      const a = time * (0.10 + i * 0.012) + i * 2.1, R = 34 + i * 7, cx = 96 + (i % 3) * 22, cz = 52 + (i % 2) * 40;
      o.position.set(cx + Math.cos(a) * R, 30 + i * 3.5 + Math.sin(a * 1.7) * 3, cz + Math.sin(a) * R); o.rotation.set(0, -a, 0.25); o.scale.setScalar(1.1); o.updateMatrix(); birds.setMatrixAt(i, o.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  // calm(): fewer figures on a device that struggles
  return { group, update, roam, calm() { busy = 0.4; }, flock, waving: () => walk.filter((f) => f.wave !== undefined).length, figures: () => free.filter((f) => f.a !== undefined).map((f) => ({ x: f.x, z: f.z, bike: !!f.bike })) };
}
