// Trees with real structure: a trunk that forks into limbs and branches, and alpha-tested
// leaf-cluster cards around the branch ends. Each species/LOD is one instanced draw call.
import * as T from 'three';
import { Builder, rng } from './geom.js';
import { material, GL_VERT } from './shade.js';

const BARK = [0.36, 0.33, 0.28, 1];

// Unit tree: height 10, crown radius R0. spec: {fork, limbs, cards, cardSize, spread, flat, bark}
export function treeGeometry(spec, seed, lod) {
  const r = rng(seed), B = new Builder(), H = 10, R = spec.R0 || 3.6, ky = spec.flat || 0.9;
  const cy = H - R * ky * 0.98, seg = lod === 0 ? 6 : 4;
  const bark = spec.bark || BARK, barkD = [bark[0] * 0.7, bark[1] * 0.7, bark[2] * 0.7, 1];
  const limb = (a, b, r0, r1, bend, n) => {   // bent tube a->b in n pieces, returns the points
    const pts = [a]; const mx = (a[0] + b[0]) / 2 + (r() - 0.5) * bend, my = (a[1] + b[1]) / 2 + bend * 0.3, mz = (a[2] + b[2]) / 2 + (r() - 0.5) * bend;
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * my + t * t * b[1], u * u * a[2] + 2 * u * t * mz + t * t * b[2]]); }
    for (let i = 0; i < n; i++) B.tube(pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, seg, i ? bark : barkD, bark);
    return pts;
  };
  const tr = spec.trunk || 0.2, h0 = H * (spec.fork || 0.3);
  const F = [(r() - 0.5) * 0.3, h0, (r() - 0.5) * 0.3];
  B.tube([0, -0.05, 0], [F[0] * 0.3, h0 * 0.25, F[2] * 0.3], tr * 1.45, tr * 1.08, seg + 2, barkD, bark);
  B.tube([F[0] * 0.3, h0 * 0.25, F[2] * 0.3], F, tr * 1.08, tr * 0.9, seg + 2, bark);
  // The crown is a cluster of leafy lumps; every lump hangs on a limb that grows from the fork.
  const nLump = lod === 3 ? 3 : lod === 2 ? 5 : (spec.lumps || 12), lumps = [], airy = spec.airy || 0;
  for (let i = 0; i < nLump; i++) {
    const top = i === 0, ring = i % 2;
    const a = i / nLump * 6.283 * 2.4 + r() * 0.9, el = top ? 1.35 : (i % 3 === 0 ? -0.55 + r() * 0.35 : ring ? 0.0 + r() * 0.45 : 0.55 + r() * 0.5) - (spec.droop || 0);
    const f = top ? 0.6 : 0.5 + r() * 0.34, rl = R * (0.26 + r() * 0.2 - airy * 0.04) * (lod === 3 ? 2.1 : lod === 2 ? 1.6 : 1);
    lumps.push([Math.cos(a) * Math.cos(el) * R * f, cy + Math.sin(el) * R * ky * f, Math.sin(a) * Math.cos(el) * R * f, rl]);
  }
  if (lod < 2) for (const L of lumps) {
    const pts = limb(F, [L[0] * 0.9, L[1] - L[3] * 0.25, L[2] * 0.9], tr * 0.42, tr * 0.1, R * 0.3, lod === 0 ? 3 : 2);
    for (let k = 0; k < (lod === 0 ? 3 : 1); k++) { const t = pts[1 + (k % 2)], e = [L[0] + (r() - 0.5) * L[3] * 2.2, L[1] + (r() - 0.2) * L[3] * 1.5, L[2] + (r() - 0.5) * L[3] * 2.2]; B.tube(t, e, tr * 0.13, tr * 0.03, 3, bark); }
  }
  const woodTris = B.tris;
  // leaf cards on the lumps, facing outwards, a little tilted; plus a dark core so the crown is not see-through
  const want = Math.round((spec.cards || 300) * [1, 0.4, 0.12, 0.03][lod]);
  const cs = (spec.cardSize || 1.25) * [1, 1.55, 2.4, 4.4][lod];
  const pos = [], nor = [], col = [], uv = [], sw = [];
  for (let i = 0; i < B.p.length / 3; i++) { uv.push(-1, -1); sw.push(0); }
  const card = (x, y, z, ox, oy, oz, s, ao, tone, sway) => {
    const cell = Math.floor(r() * 4), u0 = (cell % 2) * 0.5, v0 = (cell >> 1) * 0.5;
    let ax = r() - 0.5, ay = r() - 0.5, az = r() - 0.5;
    let ux = ay * oz - az * oy, uy = az * ox - ax * oz, uz = ax * oy - ay * ox; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    let vx = oy * uz - oz * uy, vy = oz * ux - ox * uz, vz = ox * uy - oy * ux;
    const tilt = (r() - 0.5) * 0.9, ct = Math.cos(tilt), st = Math.sin(tilt); vx = vx * ct + ox * st; vy = vy * ct + oy * st; vz = vz * ct + oz * st;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(x + (ux * a + vx * b) * s * 0.5, y + (uy * a + vy * b) * s * 0.5, z + (uz * a + vz * b) * s * 0.5);
      nor.push(ox, oy, oz); col.push(tone, tone, tone, ao); uv.push(u0 + (a * 0.5 + 0.5) * 0.5, v0 + (b * 0.5 + 0.5) * 0.5); sw.push(sway);
    }
  };
  let made = 0;
  while (made < want) {
    const L = lumps[made % lumps.length];
    // direction on the lump's sphere, biased away from the crown centre and upwards
    let dx = r() * 2 - 1, dy = r() * 2 - 1, dz = r() * 2 - 1; const dl = Math.hypot(dx, dy, dz); if (dl > 1 || dl < 0.1) continue; dx /= dl; dy /= dl; dz /= dl;
    const cx = L[0], cyy = L[1] - cy, cz = L[2], cl = Math.hypot(cx, cyy, cz) || 1, out = (dx * cx + dy * cyy + dz * cz) / cl;
    if (out < -0.2 && r() < 0.85) continue;                          // few cards on the side facing the trunk
    const rr = L[3] * (0.72 + r() * 0.36), x = L[0] + dx * rr, y = L[1] + dy * rr * 0.9, z = L[2] + dz * rr;
    // shading normal: mix of lump-outward and crown-outward
    let nx = dx * 0.7 + cx / cl * 0.3, ny = dy * 0.7 + cyy / cl * 0.3 + 0.12, nz = dz * 0.7 + cz / cl * 0.3; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const depth = Math.min(1, Math.hypot(x / R, (y - cy) / (R * ky), z / R)), low = Math.max(0, Math.min(1, dy * 0.5 + 0.5));
    const ao = (0.5 + 0.5 * Math.min(1, depth * depth * 1.2)) * (0.62 + 0.38 * low) * (0.8 + 0.2 * Math.max(0, out));
    card(x, y, z, nx, ny, nz, cs * (0.8 + r() * 0.45), ao, 0.82 + r() * 0.36, 0.4 + depth * 0.6); made++;
  }
  if (!airy || lod >= 2) for (const L of lumps) for (let k = 0; k < (lod >= 2 ? 1 : 2); k++) {      // dark core for dense species
    const a = r() * 6.283; card(L[0] * 0.6, L[1] - (L[1] - cy) * 0.3, L[2] * 0.6, Math.cos(a), 0.2, Math.sin(a), L[3] * 2.3, 0.16, 0.7, 0.2);
  }
  B.p.push(...pos); B.n.push(...nor); B.c.push(...col); B.u = uv;
  const tris = B.p.length / 9;
  const g = B.build(); g.setAttribute('aW', new T.BufferAttribute(new Float32Array(sw), 1));
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 5, 0), 9); g.userData.tris = tris; g.userData.woodTris = woodTris;
  return g;
}

const VS = /* glsl */`
uniform float uTime;
attribute vec4 aC;attribute float aW;attribute vec3 iT;attribute vec2 iF;uniform vec2 uVis;
varying vec3 vP,vN,vT;varying vec4 vC;varying vec2 vU,vF;
void main(){
  vec4 w=WMAT*vec4(position,1.);
#ifndef DEPTH
  float ph=w.x*0.31+w.z*0.27;
  w.xyz+=aW*vec3(sin(uTime*1.25+ph),sin(uTime*1.7+ph*1.3)*0.5,cos(uTime*1.05+ph*0.8))*0.045;
#endif
  // a tree near the border of two detail levels is drawn in both, and one dissolves into the other
  vF=vec2(2.,-1.);
#if defined(USE_INSTANCING)&&!defined(DEPTH)
  float vd=distance(instanceMatrix[3].xz,uVis);
  if(iF.x>0.)vF.x=smoothstep(iF.x-1.5,iF.x+1.5,vd);if(iF.y>0.)vF.y=smoothstep(iF.y-1.5,iF.y+1.5,vd);
  if(vF.x<=0.||vF.y>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
#endif
  vP=w.xyz;vN=normalize(mat3(WMAT)*normal);vC=aC;vU=uv;vT=iT;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */`
varying vec3 vP,vN,vT;varying vec4 vC;varying vec2 vU,vF;
uniform sampler2D uLeaf;
void main(){
  if(vF.x<1.||vF.y>0.){float h=h1(floor(gl_FragCoord.xy));if(h>=vF.x||h<vF.y)discard;}
  vec3 n=normalize(vN);
  if(vU.x<-0.5){                                   // wood
    vec3 a=lin(vC.rgb)*(0.8+0.4*texture2D(uNoise,vec2(vP.x+vP.z,vP.y*0.35)).r);
    float sh=shadow(vP,n);
    gl_FragColor=vec4(fin(shade(a,n,sh,0.75),vP),1.);return;
  }
  vec4 t=texture2D(uLeaf,vU,-0.8);
  float dist=distance(vP,uCam);
  if(t.a<mix(0.42,0.10,smoothstep(35.,150.,dist)))discard;       // keep distant crowns from thinning out in the mipmaps
  vec3 a=lin(t.rgb*vT*vC.r*1.18);
  vec3 v=normalize(vP-uCam);
  float sh=shadow(vP,n*2.5);
  sh=mix(sh,1.,0.12);
  float d=max(dot(n,uSun),0.)*0.72+0.28*max(dot(n,uSun)*0.5+0.5,0.);
  float back=pow(max(dot(v,uSun),0.),3.)*0.4;       // light coming through the leaves
  vec3 c=a*(uSunC*(d*0.9+back)*sh*vC.a+ambient(n)*vC.a*1.1)+a*vec3(0.9,1.0,0.25)*back*sh*0.35;
  gl_FragColor=vec4(fin(c,vP),1.);
}`;
const DEPTH_FS = `varying vec2 vU;uniform sampler2D uLeaf;void main(){if(vU.x>-0.5&&texture2D(uLeaf,vU,-1.).a<0.3)discard;gl_FragColor=vec4(1.);}`;

export function treeMaterials(leafTex) {
  const mat = material({ name: 'tree', vs: VS, fs: FS, side: T.DoubleSide, uniforms: { uLeaf: { value: leafTex } } });
  const depth = new T.ShaderMaterial({ name: 'treeDepth', side: T.DoubleSide, defines: { DEPTH: 1 }, uniforms: { uLeaf: { value: leafTex }, uTime: { value: 0 } }, vertexShader: GL_VERT + VS, fragmentShader: DEPTH_FS });
  return { mat, depth };
}

// Places instances. list: [{x,z,h,r,kind,tint:[r,g,b],rot}], species: {kind: spec}, lodOf(tree) -> 0|1|2
export function buildForest(list, species, mats, lodOf) {
  const group = new T.Group(); group.name = 'trees';
  const buckets = new Map();
  let n = 0; for (const t of list) { const lod = lodOf(t), v = lod < 2 ? (n++ % 2) : 0, key = t.kind + ':' + lod + ':' + v; let b = buckets.get(key); if (!b) buckets.set(key, b = { kind: t.kind, lod, v, items: [] }); b.items.push(t); }
  const o = new T.Object3D(); let tris = 0;
  for (const b of buckets.values()) {
    const spec = species[b.kind], geo = treeGeometry(spec, 101 + b.kind * 17 + b.v * 53, b.lod), n = b.items.length;
    const m = new T.InstancedMesh(geo, mats.mat, n), tint = new Float32Array(n * 3), R0 = spec.R0 || 3.6;
    b.items.forEach((t, i) => {
      o.position.set(t.x, 0, t.z); o.rotation.set(0, t.rot || 0, 0); o.scale.set(t.r / R0, t.h / 10, t.r / R0); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      tint.set(t.tint, i * 3);
    });
    geo.setAttribute('iT', new T.InstancedBufferAttribute(tint, 3));
    m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; m.userData.depthMat = mats.depth; m.name = 'trees-' + b.kind + '-' + b.lod;
    tris += geo.userData.tris * n; group.add(m);
  }
  group.userData.tris = tris;
  return group;
}

// The same forest for a large area: every tree is drawn at the level of detail that fits its distance
// to the visitor. Per species: two shapes for the near levels, one for the far ones; each is one
// instanced draw call. The levels are sorted again one species per frame, never all at once, and only
// the used part of a buffer is sent. Near a border a tree is listed in both levels and dissolves.
// With `pause` (an async function) the shapes are made one at a time and a promise is returned.
export function buildForestDynamic(list, species, mats, { r = [28, 66, 150, 330], cap = [40, 120], pause = null } = {}) {
  const group = new T.Group(); group.name = 'trees';
  const N = list.length, M = new Float32Array(N * 16), tint = new Float32Array(N * 3), o = new T.Object3D();
  const kinds = new Map(), jobs = [];
  list.forEach((t, i) => {
    const R0 = (species[t.kind] || species[1]).R0 || 3.6;
    o.position.set(t.x, 0, t.z); o.rotation.set(0, t.rot || 0, 0); o.scale.set(t.r / R0, t.h / 10, t.r / R0); o.updateMatrix(); o.matrix.toArray(M, i * 16);
    tint.set(t.tint, i * 3);
    let k = kinds.get(t.kind); if (!k) kinds.set(t.kind, k = { kind: t.kind, items: [], meshes: [], tris: 0 }); k.items.push(i);
  });
  for (const k of kinds.values()) {
    const spec = species[k.kind] || species[1], n = k.items.length;
    const mk = (lod, v, size) => jobs.push(() => {
      const geo = treeGeometry(spec, 101 + k.kind * 17 + v * 53, lod), m = new T.InstancedMesh(geo, mats.mat, size);
      geo.setAttribute('iT', new T.InstancedBufferAttribute(new Float32Array(size * 3), 3)); geo.setAttribute('iF', new T.InstancedBufferAttribute(new Float32Array(size * 2), 2));
      m.count = 0; m.visible = false; m.frustumCulled = false; m.name = 'trees-' + k.kind + '-' + lod + '-' + v;
      Object.assign(m.userData, { depthMat: mats.depth, cap: size, tris: geo.userData.tris, tree: true, farOnly: lod === 3 });
      group.add(m); k.meshes[lod][v] = m;
    });
    const c0 = Math.min(n, cap[0]), c1 = Math.min(n, cap[1]);
    k.meshes = [[], [], [], []]; mk(0, 0, c0); mk(1, 0, c1); mk(2, 0, n); mk(3, 0, n); if (n > 1) { mk(0, 1, c0); mk(1, 1, c1); }
  }
  const all = [...kinds.values()]; let lx = 1e9, lz = 1e9, next = all.length, last = 3;
  const send = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
  function put(m, i, fadeIn, fadeOut) {
    const c = m.count++, g = m.geometry.attributes, f = g.iF.array;
    m.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), c * 16); g.iT.array.set(tint.subarray(i * 3, i * 3 + 3), c * 3); f[c * 2] = fadeIn; f[c * 2 + 1] = fadeOut;
  }
  // slack: how far the visitor may move before this species is sorted again
  function sort(k, x, z, slack) {
    for (const row of k.meshes) for (const m of row) if (m) m.count = 0;
    const w = 1.5 + slack, free = (lod, i) => { const row = k.meshes[lod], m = row[row[1] ? i % 2 : 0]; return m.count < m.userData.cap ? m : null; };
    for (const i of k.items) {
      const d = Math.hypot(list[i].x - x, list[i].z - z); if (d > r[last] + w) continue;
      let lod = d < r[0] ? 0 : d < r[1] ? 1 : d < r[2] || last < 3 ? 2 : 3; const want = lod; let m = null;
      for (; lod <= last; lod++) if ((m = free(lod, i))) break;
      if (!m) continue;
      // close to a border: also in the neighbouring level, if both have room
      let other = null, up = 0; if (lod === want) { if (r[lod] - d < w) { up = 1; other = lod < last ? free(lod + 1, i) : null; } else if (lod && d - r[lod - 1] < w) { up = -1; other = free(lod - 1, i); } }
      if (up === 1 && lod === last) put(m, i, 0, r[last]);
      else if (other && up === 1) { put(m, i, 0, r[lod]); put(other, i, r[lod], 0); }
      else if (other) { put(m, i, r[lod - 1], 0); put(other, i, 0, r[lod - 1]); }
      else put(m, i, 0, 0);
    }
    k.tris = 0;
    for (const row of k.meshes) for (const m of row) if (m) { m.visible = m.count > 0; if (m.count) { send(m.instanceMatrix, m.count); send(m.geometry.attributes.iT, m.count); send(m.geometry.attributes.iF, m.count); k.tris += m.count * m.userData.tris; } }
    group.userData.tris = all.reduce((a, q) => a + q.tris, 0);
  }
  // everything at once: at the start and after a jump to another place
  function update(x, z) { lx = x; lz = z; next = all.length; for (const k of all) sort(k, x, z, 1.2); }
  // a little per frame while walking; true when it did some work. speed in metres per second
  function step(x, z, speed) {
    if (next >= all.length) { const d = Math.hypot(x - lx, z - lz); if (d < 1) return false; if (d > 40) { update(x, z); return true; } lx = x; lz = z; next = 0; }
    const fast = speed > 6; sort(all[next++], x, z, 1.2 + speed * (fast ? 0.25 : 0.4)); if (fast && next < all.length) sort(all[next++], x, z, 1.2 + speed * 0.25); return true;
  }
  // from now on something else draws the trees beyond d metres (flat pictures, places/campus/around.js); they dissolve there
  function limit(d) { r = [Math.min(r[0], d), Math.min(r[1], d), d, d]; last = 2; update(lx, lz); }
  const forest = { group, update, step, limit, count: N };
  if (!pause) { for (const j of jobs) j(); return forest; }
  return (async () => { for (const j of jobs) { j(); await pause(); } return forest; })();
}
