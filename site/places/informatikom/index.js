// The place: forecourt of InformatiKOM 1 at KIT Campus Süd. Assembles ground, city model,
// the hand-built building, street furniture, trees and background life on top of the engine.
import * as T from 'three';
import { U, createShadows, createWarmer, bakeEnv, skyMesh } from '../../engine/shade.js';
import { noiseTexture, leafAtlas, grassTexture } from '../../engine/tex.js';
import { treeMaterials, buildForestDynamic } from '../../engine/trees.js';
import { b64 } from '../../engine/load.js';
import { createNav } from '../../engine/nav.js';
import { applyData } from '../../engine/doors.js';
import { createGuide, edgeMarks } from '../../engine/guide.js';
import { createSigns } from '../../engine/signs.js';
import { buildCentre, STANDS } from '../campus/centre.js';
import { buildProps } from '../campus/props.js';
import { buildAround, drawInView } from '../campus/around.js';
import { buildGround, contactShadows } from './ground.js';
import { buildCity, isRoof } from './city.js';
import { buildKOM, K, toWorld } from './building.js';
import { buildFurniture } from './furniture.js';
import { buildLife } from './life.js';
import { grassCards } from './plants.js';

export const info = {
  title: 'KIT Campus Süd',
  files: { data: ['places/informatikom/data.json', 249171], far: ['places/informatikom/far.webp', 410042], nav: ['places/campus/nav.json', 77522], area: ['places/campus/area.json', 61742],
    bin: ['places/campus/campus.bin', 795682, ['places/campus/campus.binz', 306594]], wide: ['places/campus/wide.webp', 312412], mask: ['places/campus/mask.webp', 112074],
    around: ['places/campus/around.bin', 741808, ['places/campus/around.binz', 255691]], aroundPhoto: ['places/campus/around.webp', 111834] },
  // start: where the reference photo "A" was taken, looking at the entrance
  start: { x: 137, z: 100, bearing: 22 * Math.PI / 180, pitch: 0.09 },
  eye: 1.65,
};
const NEAR = { half: 50, depth: 280, size: 2048 }, FAR = { half: 230, depth: 760, size: 2048 };

// footprint lines of the city model, used as walls for walking: bottom edges of wall triangles
export function wallSegments(c) {
  const arr = (v, C) => (typeof v === 'string' ? b64(v, C) : v);
  const P = arr(c.p, Int16Array), S = arr(c.s, Uint8Array), I = arr(c.i, c.wide ? Uint32Array : Uint16Array), k = c.ps || 0.02, out = [];
  for (let t = 0; t < I.length; t += 3) {
    if (isRoof(S[I[t] * 2])) continue;
    for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (P[a * 3 + 1] * k < 0.6 && P[b * 3 + 1] * k < 0.6) { const ax = P[a * 3] * k, az = P[a * 3 + 2] * k, bx = P[b * 3] * k, bz = P[b * 3 + 2] * k; if (Math.hypot(ax - bx, az - bz) > 0.05) out.push([ax, az, bx, bz]); } }
  }
  return out;
}
// tree crowns in a hash grid, for the follow camera: [x, z, radius, height of the lowest leaves]
const crownGrid = new Map(), CR = 12;
function addCrowns(list, species) {
  for (const t of list) { const q = species[t.kind] || species[1], y0 = (10 - q.R0 * (q.flat || 0.9) * 1.73) * t.h / 10, k = Math.floor(t.x / CR) * 4096 + Math.floor(t.z / CR); let a = crownGrid.get(k); if (!a) crownGrid.set(k, a = []); a.push([t.x, t.z, t.r, y0]); }
}
const crowns = (x, z) => { const out = [], i = Math.floor(x / CR), j = Math.floor(z / CR); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const l = crownGrid.get(a * 4096 + b); if (l) for (const c of l) if (Math.hypot(c[0] - x, c[1] - z) < c[2] + 5) out.push(c); } return out; };
const drain = z => 138.5 - 0.0763 * (z - 45);

// Sun of a clear late-summer morning (about 11:00 on 10 September): azimuth 138.5, elevation 37 degrees.
export function setLight() {
  const az = 138.5 * Math.PI / 180, el = 37 * Math.PI / 180;
  U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

export async function build(ctx, step) {
  const { gl, scene, loader } = ctx;
  setLight();
  const aniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
  U.uNoise.value = noiseTexture(aniso);
  const [data, far, navRaw, area, doors, halls] = await Promise.all([loader.json(...info.files.data), loader.texture(...info.files.far, { aniso }), loader.json(...info.files.nav), loader.json(...info.files.area), loader.json('data/doors.json'), loader.json('data/halls.json')]);
  const navData = applyData(navRaw, area, doors.doors, halls.halls); for (const t of navData.problems) console.warn(t);
  await step('ground');
  scene.add(skyMesh());
  const holes = [[136.55, 78.6], [136.4, 95.9], [146.35, 112.15], [155.9, 114.0], [162.0, 107.0], [138.2, 60.5]];
  scene.add(buildGround(data, far, holes));
  await step('city');
  const cities = { core: buildCity(data, far) }; scene.add(cities.core);
  await step('building');
  const kom = buildKOM(); scene.add(kom.group);
  await step('street');
  const fur = buildFurniture(data); scene.add(fur.group);
  for (const [u, v] of K.cols) { const [x, z] = toWorld(u, v); fur.blobs.push([x, z, 0.75, 0.75, 0, 0.55]); }
  scene.add(contactShadows(fur.blobs));
  await step('trees');
  const leaf = leafAtlas(aniso), mats = treeMaterials(leaf);
  const species = {
    0: { R0: 3.6, fork: 0.22, lumps: 16, cards: 420, cardSize: 1.25, trunk: 0.2, flat: 1.2, airy: 1, bark: [0.50, 0.48, 0.40, 1] },   // street plane trees: open, irregular
    1: { R0: 3.8, fork: 0.18, lumps: 14, cards: 520, cardSize: 1.4, trunk: 0.22, flat: 1.2 },                                    // dense park trees
    2: { R0: 3.2, fork: 0.3, lumps: 10, cards: 340, cardSize: 1.35, trunk: 0.075, flat: 1.25, bark: [0.30, 0.26, 0.22, 1] }, // young trees on the square
    3: { R0: 4.2, fork: 0.36, lumps: 9, cards: 220, cardSize: 1.5, trunk: 0.16, flat: 0.8, airy: 1, bark: [0.50, 0.48, 0.40, 1] },  // small planes on the library forecourt
    4: { R0: 5.6, fork: 0.2, lumps: 20, cards: 900, cardSize: 1.3, trunk: 0.36, flat: 0.72, droop: 0.12, airy: 1, bark: [0.52, 0.49, 0.42, 1] }, // the big plane at the wall
  };
  const tints = { 0: [0.86, 0.84, 0.42], 1: [0.50, 0.64, 0.34], 2: [0.60, 0.68, 0.34], 3: [0.88, 0.86, 0.44], 4: [0.80, 0.80, 0.40] };
  const list = data.trees.map(([x, z, h, r, kind], i) => {
    const s = (i * 7919 % 100) / 100, t = tints[kind];
    return { x, z, h, r, kind, rot: s * 6.283, tint: [t[0] * (0.9 + s * 0.2), t[1] * (0.92 + ((i * 31) % 10) * 0.016), t[2] * (0.85 + s * 0.3)] };
  });
  addCrowns(list, species);
  const forest = buildForestDynamic(list, species, mats); scene.add(forest.group); forest.update(info.start.x, info.start.z); U.uVis.value.set(info.start.x, info.start.z);
  scene.add(grassCards(grassTexture()));
  const life = buildLife(drain, ctx.camera); scene.add(life.group);
  scene.updateMatrixWorld(true);
  await step('light');
  const sh = createShadows(gl, scene, [{ x: info.start.x, z: info.start.z, ...NEAR }, { x: info.start.x - 20, z: info.start.z, ...FAR }]);
  sh.now();
  await step('reflections');
  bakeEnv(gl, scene, kom.envPoint, 512);
  const posts = [...kom.posts, ...fur.colliders];
  // walls: building glass and stone wall by hand, and every footprint of the city model. Roads can be crossed anywhere.
  const walls = [...kom.walls, [133.7, 129.1, 145.0, 131.8], ...wallSegments(data.city)];
  const nav = createNav(navData, area); life.roam(nav);
  const guide = createGuide(U); scene.add(guide.group);
  scene.add(edgeMarks(area.outline.map(v => v / 10), area.exits.map(e => [e[0] / 10, e[1] / 10, e[2], e[3]]), U));
  const labels = navData.dest.map(d => ({ n: d.n, r: /^Building /.test(d.n) ? '' : (d.id === 'KOM' ? 'Adenauerring 12' : 'Building ' + d.id), x: d.x, z: d.z, h: d.id === 'KOM' ? 27 : d.h, w: d.w, p: d.p }));
  // a sign with number and name at every building: at the mapped door, otherwise where the route to the building ends
  const signs = createSigns(navData.dest.map(d => {
    const n = nav.nodePos(d.node); let e = d.e;
    if (!e && d.p) { let best = 1e9; for (let i = 0, j = d.p.length - 2; i < d.p.length; j = i, i += 2) { const ax = d.p[j] / 10, az = d.p[j + 1] / 10, bx = d.p[i] / 10, bz = d.p[i + 1] / 10, L = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((n.x - ax) * (bx - ax) + (n.z - az) * (bz - az)) / L)), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, q = Math.hypot(px - n.x, pz - n.z); if (q < best) { best = q; e = [px, pz]; } } }
    if (!e) e = [d.x, d.z];
    let dx = n.x - e[0], dz = n.z - e[1], l = Math.hypot(dx, dz); if (l < 0.5) { dx = e[0] - d.x; dz = e[1] - d.z; l = Math.hypot(dx, dz) || 1; }
    const plain = /^Building /.test(d.n);
    return { id: d.id, num: d.id === 'KOM' ? '' : d.id, name: plain ? '' : d.n, x: e[0] + dx / l * 1.1, z: e[1] + dz / l * 1.1 };
  }), U, aniso);
  scene.add(signs.mesh);
  const detail = [kom.group, fur.group];
  let forest2 = null, props = null, around = null, turn = 0, px = 1e9, pz = 1e9;
  return {
    colliders: { walls, posts }, crowns, labels, nav, guide, signs, life,
    // st: the visitor. Keeps tree detail, shadows and hand-built detail centred on where the visitor is.
    // Each frame does one small piece of that work, so walking, running and the preview stay even.
    update(dt, time, st) {
      life.update(dt, time, st); if (around) around.tick(dt);
      if (!st) return;
      U.uVis.value.set(st.x, st.z);
      const v = Math.hypot(st.vx, st.vz), moved = Math.hypot(st.x - px, st.z - pz), [near, far] = sh.areas;
      const dn = Math.hypot(st.x - near.x, st.z - near.z), df = Math.hypot(st.x - far.x, st.z - far.z);
      if (moved > 3) {
        px = st.x; pz = st.z; if (props) props.update(st.x, st.z); if (around) around.update(st.x, st.z);
        const off = (st.x < 44 && st.z < 62) || st.x < 15 || Math.hypot(st.x - 150, st.z - 80) > 330;
        for (const g of detail) g.visible = !off;
      }
      if (moved > 40) {                                     // a jump to another place: everything at once, behind the change of view
        forest.update(st.x, st.z); if (forest2) forest2.update(st.x, st.z);
        far.x = near.x = st.x; far.z = near.z = st.z; sh.now(); return;
      }
      if (sh.fade(dt)); else if (sh.busy) sh.step(Math.max(12000, Math.min(30000, 200000 - gl.info.render.triangles)));      // smaller slices where the view itself is already heavy
      else if (dn > 20) { const l = Math.min(16, v * 2) / (v || 1); sh.start(0, st.x + st.vx * l, st.z + st.vz * l); }          // ahead of the visitor
      else if (df > 80) { const l = Math.min(60, v * 6) / (v || 1); sh.start(1, st.x + st.vx * l, st.z + st.vz * l); }
      if (!sh.holdTrees) { const f = forest2 && turn++ % 2 ? forest2 : forest; f.step(st.x, st.z, v); }
    },
    settle() { if (around) around.show(); },                                    // for tests with the frame loop stopped
    rebake() { sh.now(); bakeEnv(gl, scene, kom.envPoint, 512); },
    // The rest of the campus in plain quality, fetched after the first view is ready: buildings, trees, ground.
    // It is put together in small pieces with a frame in between, because the visitor may already be walking.
    async loadWide(ld, walker) {
      const pause = () => new Promise((ok) => { let done = false; const go = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 100); });
      const warm = createWarmer(gl, scene, ctx.camera), add = async (m) => { m.updateMatrixWorld(true); scene.add(m); warm(m); await pause(); };
      const [bin, wide, mask] = await Promise.all([ld.bin(...info.files.bin), ld.texture(...info.files.wide, { aniso }), ld.texture(...info.files.mask, { aniso: 1 })]);
      await pause(); gl.initTexture(wide); await pause(); gl.initTexture(mask); await pause();
      const [x0, z0, x1, z1] = bin.box; U.uWide.value = wide; U.uMask.value = mask; U.uBox.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
      for (let i = 0; i < bin.parts; i++) {
        const part = { p: bin['cp' + i], n: bin['cn' + i], u: bin['cu' + i], s: bin['cs' + i], i: bin['ci' + i], ps: bin.ps };
        const m = buildCity(null, far, part); m.name = 'city-wide-' + i; cities['city' + i] = m; await drawInView(m, 1e9, bin.ps); await add(m);
        for (let a = 0; a < part.i.length; a += 24000) { for (const w of wallSegments({ ...part, i: part.i.subarray(a, a + 24000), wide: true })) walls.push(w); await pause(); }
      }
      const centre = buildCentre(area.low || []); for (const m of centre.meshes) await add(m); posts.push(...centre.posts); walls.push(...centre.walls);
      walker.setWalls(walls); await pause();
      const tr = bin.tr, more = [];
      for (let i = 0; i < tr.length; i += 5) { const kind = tr[i + 4], s = (i * 7919 % 500) / 500, t = tints[kind]; more.push({ x: tr[i] / 10, z: tr[i + 1] / 10, h: tr[i + 2] / 10, r: tr[i + 3] / 10, kind, rot: s * 6.283, tint: [t[0] * (0.9 + s * 0.2), t[1] * (0.92 + ((i * 31) % 10) * 0.016), t[2] * (0.85 + s * 0.3)] }); }
      addCrowns(more, species); await pause();
      const f2 = await buildForestDynamic(more, species, mats, { cap: [24, 80], r: [24, 54, 130, 300], pause }); f2.group.updateMatrixWorld(true); scene.add(f2.group);
      for (const m of f2.group.children) { warm(m); await pause(); }
      f2.update(walker.st.x, walker.st.z); forest2 = f2; await pause();
      if (bin.pr) { const p = await buildProps([...bin.pr, ...STANDS], pause); p.group.updateMatrixWorld(true); scene.add(p.group); for (const m of p.group.children) { warm(m); await pause(); } props = p; posts.push(...p.posts); props.update(walker.st.x, walker.st.z); }
      const drawn = async () => { while (sh.busy) { sh.step(20000); await pause(); } };
      await drawn(); for (const i of [1, 0]) { sh.start(i, walker.st.x, walker.st.z); await drawn(); }
      // beyond the campus edge: houses, streets, woods; and flat pictures instead of the most distant 3D trees
      const [ab, photo] = await Promise.all([ld.bin(...info.files.around), ld.texture(...info.files.aroundPhoto, { aniso })]);
      around = await buildAround(ab, { gl, warm, camera: ctx.camera, scene, far, photo, species, mats, tints, trees: [...list, ...more], from: 140, labels, cities, aniso, onTrees() { forest.limit(140); forest2.limit(140); } });
      await drawn(); sh.start(1, walker.st.x, walker.st.z); await drawn();         // their shadows
      return { around: around.count, buildings: bin.parts, trees: more.length, props: props ? props.count : null };
    },
    counts: { get treeTris() { return forest.group.userData.tris + (forest2 ? forest2.group.userData.tris : 0); } },
  };
}
