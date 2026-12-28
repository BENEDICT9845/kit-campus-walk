// What lies beyond the campus edge, for the view only: houses with their real heights and wall colours, streets
// with tram tracks and markings, woods, hedges, parked cars, street name signs and a few landmarks to look at.
// Data: around.bin and around.webp, made by around/build.py. Loaded after the first view.
import * as T from 'three';
import { Builder, hex, shadeCol } from '../../engine/geom.js';
import { material, solidMaterial, U } from '../../engine/shade.js';
import { treeGeometry } from '../../engine/trees.js';
import { buildCity } from '../informatikom/city.js';

// Everything is prepared in slices of a few milliseconds and handed to the graphics chip one part per frame,
// so that the walk stays smooth while the surroundings arrive.
const SLICE = 4; let began = 0;
const pause = () => new Promise(r => setTimeout(() => { began = performance.now(); r(); }, 0));
const breathe = () => (performance.now() - began > SLICE ? pause() : null);
const nextFrame = () => new Promise(r => { const t = setTimeout(r, 80); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
const SHOWN = { value: 0 };                                                 // 0 = lost in the haze, 1 = there
const seed = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

// cuts a ring with holes into triangles; short convex rings, by far the most, go the quick way
function cut(ring, holes) {
  const n = ring.length;
  if (!holes.length && n < 5) {
    let turn = 0, same = true;
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], c = ring[(i + 2) % n], t = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (t * turn < 0) same = false; if (t) turn = t; }
    if (same) return n === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3];
  }
  return T.ShapeUtils.triangulateShape(ring, holes).flat();
}

// ---- one large mesh, of which only the part near the visitor and in view is drawn. The triangles are sorted by direction from the middle of the campus; the list is stored twice, so that a
// stretch across the seam is in one piece too. Costs no upload and no extra draw call while walking.
const MIDDLE = [-60, -180], BINS = 72;
// scale: metres per unit of the stored positions
export async function drawInView(m, reach = 1e9, scale = 1) {
  const g = m.geometry, p = g.attributes.position.array, idx = g.index ? g.index.array : Uint32Array.from({ length: p.length / 3 }, (_, i) => i), n = idx.length, bin = new Uint8Array(n / 3), size = new Uint32Array(BINS + 1), box = [];
  for (let b = 0; b < BINS; b++) box.push(new T.Box3());
  const v = new T.Vector3();
  await pause();
  for (let t = 0; t < n; t += 3) {
    if (t % 1500 === 0) await breathe();
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const k = Math.min(BINS - 1, Math.floor((Math.atan2((p[a + 2] + p[b + 2] + p[c + 2]) / 3 * scale - MIDDLE[1], (p[a] + p[b] + p[c]) / 3 * scale - MIDDLE[0]) / (2 * Math.PI) + 0.5) * BINS));
    bin[t / 3] = k; size[k + 1] += 3; for (const i of [a, b, c]) box[k].expandByPoint(v.set(p[i], p[i + 1], p[i + 2]).multiplyScalar(scale));
  }
  for (let b = 0; b < BINS; b++) size[b + 1] += size[b];
  await pause(); const at = size.slice(), out = new (p.length / 3 < 65536 ? Uint16Array : Uint32Array)(n * 2);
  for (let t = 0; t < n; t += 3) { const q = at[bin[t / 3]]; at[bin[t / 3]] += 3; for (let i = 0; i < 3; i++) out[q + i] = out[q + i + n] = idx[t + i]; }
  const spheres = box.map(b => (b.isEmpty() ? null : b.getBoundingSphere(new T.Sphere())));
  g.setIndex(new T.BufferAttribute(out, 1));
  const view = new T.Frustum(), M = new T.Matrix4(), seen = new Uint8Array(BINS); m.frustumCulled = false;
  m.onBeforeRender = (gl, scene, cam) => {
    view.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.matrixWorld.elements; let any = 0;
    for (let b = 0; b < BINS; b++) { const s = spheres[b]; seen[b] = s && Math.hypot(s.center.x - e[12], s.center.z - e[14]) - s.radius < reach && view.intersectsSphere(s) ? 1 : 0; any += seen[b]; }
    if (!any) { g.setDrawRange(0, 0); return; }
    let gap = 0, best = 0, first = 0;                                         // the stretch drawn is all but the longest unseen gap
    for (let b = 0; b < BINS * 2; b++) { if (seen[b % BINS]) { if (gap >= best && gap <= BINS) { best = gap; first = b % BINS; } gap = 0; } else gap++; }
    const end = first + BINS - best; g.setDrawRange(size[first], (end > BINS ? n + size[end - BINS] : size[end]) - size[first]);
  };
  return m;
}

// ---- houses: face outlines -> the same vertex layout as the campus buildings
async function houses(bin, far) {
  const { fv, fn, fk, fh } = bin, N = fv.length / 3, H = fh.length / 10, p = [0, 0, 0], o = { p: [], n: [], u: [], s: [], f: [], i: [] };
  let house = -1, at = 0;
  const h = (k) => fh[k * H + house];
  for (let r = 0; r < fn.length;) {
    if (fk[r] & 4) house++;
    await breathe();
    const wall = fk[r] & 1, rings = [];
    do { const q = []; for (let i = 0; i < fn[r]; i++, at++) { p[0] += fv[at]; p[1] += fv[N + at]; p[2] += fv[2 * N + at]; q.push([p[0], p[1], p[2]]); } rings.push(q); r++; } while (r < fn.length && fk[r] & 2);
    const a = rings[0]; let nx = 0, ny = 0, nz = 0;
    for (let i = 1; i + 1 < a.length; i++) {
      const ux = a[i][0] - a[0][0], uy = a[i][1] - a[0][1], uz = a[i][2] - a[0][2], vx = a[i + 1][0] - a[0][0], vy = a[i + 1][1] - a[0][1], vz = a[i + 1][2] - a[0][2];
      nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx;
    }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;                                        // inwards in these axes, as in wide/world.py
    let ax = 1, ay = 0; if (wall) { const k = Math.hypot(nx, ny) || 1; ax = -ny / k; ay = nx / k; }
    const bx = -nz * ay, by = nz * ax, bz = nx * ay - ny * ax, flat = rings.map(q => q.map(v => new T.Vector2(v[0] * ax + v[1] * ay, v[0] * bx + v[1] * by + v[2] * bz)));
    flat.forEach((q, j) => { while (q.length > 3 && q[0].equals(q[q.length - 1])) { q.pop(); rings[j].pop(); } });
    let u0 = 1e9, u1 = -1e9; for (const v of flat[0]) { u0 = Math.min(u0, v.x); u1 = Math.max(u1, v.x); }
    const tri = cut(flat[0], flat.slice(1)), base = o.p.length / 3, style = h(1) + (wall ? 0 : 32), c = wall ? [h(3), h(4), h(5), h(6)] : [h(7), h(8), h(9), h(6) ? 1 : 0];
    rings.forEach((q, j) => q.forEach((v, i) => { o.p.push(v[0], v[2], v[1]); o.n.push(-nx * 127, -nz * 127, -ny * 127); o.u.push((flat[j][i].x - u0) * 5, (u1 - u0) * 5); o.s.push(style, h(2)); o.f.push(...c); }));
    for (const k of tri) o.i.push(base + k);
  }
  await pause();
  const m = buildCity(null, far, { p: new Int16Array(o.p), n: new Int8Array(o.n), u: new Int16Array(o.u), s: new Uint8Array(o.s), f: new Uint8Array(o.f), i: new Uint32Array(o.i), ps: 0.1 });
  m.name = 'around-houses'; await drawInView(m, 1e9, 0.1); return m;
}

// ---- streets: flat shapes laid over the photo, in drawing order; rails and joints come from the shader
const WIDTH = { 3: 0.09, 7: 0.07, 8: 1, 9: 0.25 };
const VS = `attribute vec2 aK;varying vec3 vP;varying vec2 vK;void main(){vP=position;vK=aK;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
#ifndef LINES
gl_Position.z-=(aK.x<1.5?0.:aK.x>3.5&&aK.x<4.5?1.:aK.x<2.5?2.:aK.x<5.5?3.:4.)*2e-6*gl_Position.w;
#endif
}`;
const FS = `varying vec3 vP;varying vec2 vK;
void main(){
  vec2 w=vP.xz;float k=vK.x,d=distance(vP,uCam),al=1.;vec3 a;
  vec4 n1=texture2D(uNoise,w*0.83),n2=texture2D(uNoise,w*0.071+0.37);
  if(k<1.5){vec2 q=w/vec2(0.6,0.4);q.x+=0.5*floor(mod(q.y,2.));vec2 f=abs(fract(q)-0.5);float px=fwidth(q.x)+fwidth(q.y);
    a=mix(vec3(0.33,0.325,0.315),vec3(0.41,0.40,0.385),h1(floor(q)))*(0.88+0.2*n2.g);a*=1.-0.3*step(0.475,max(f.x,f.y))*clamp(1.-px*2.,0.,1.);}
  else if(k<2.5){a=vec3(0.135,0.135,0.138)*(0.80+0.40*(n1.r*0.6+texture2D(uNoise,w*3.7).r*0.4))*(0.9+0.2*n2.g);}
  else if(k<3.5){a=vec3(0.50,0.49,0.47)*(0.85+0.3*n1.r);al=1.-smoothstep(60.,110.,d);}
  else if(k<4.5){a=mix(vec3(0.38,0.33,0.25),vec3(0.50,0.45,0.36),n1.r)*(0.85+0.3*n2.g);}
  else if(k<5.5){a=vec3(0.19,0.185,0.18)*(0.85+0.3*n1.r);}
  else if(k<6.5){a=mix(vec3(0.08,0.15,0.035),vec3(0.16,0.22,0.06),n2.g)*(0.7+0.6*n1.r);}
  else if(k<7.5||k>8.5){a=vec3(0.66,0.66,0.64)*(0.85+0.2*n1.r);al=0.9*(1.-smoothstep(70.,130.,d));}
  else{float u=abs(abs(vK.y)-0.7175),px=fwidth(vK.y);al=clamp((0.05-u)/max(px,0.002)+0.5,0.,1.)*min(1.,0.16/max(px,0.002))*(1.-smoothstep(110.,180.,d));
    if(al<0.02)discard;a=vec3(0.42,0.43,0.45);}
  
#ifndef LINES
  al=1.-smoothstep(300.,400.,d);
#endif
  al*=uShown;if(al<0.01)discard;
  gl_FragColor=vec4(fin(shade(a,vec3(0.,1.,0.),shadowSoft(vP),1.),vP),al);
}`;
async function streets(bin) {
  const { sv, sn, sk } = bin, N = sv.length / 2, pos = [], as = [], areas = [], marks = []; let at = 0, x = 0, z = 0;
  const read = (n) => { const q = []; for (let i = 0; i < n; i++, at++) { x = (x + sv[at]) << 16 >> 16; z = (z + sv[N + at]) << 16 >> 16; q.push([x / 20, z / 20]); } return q; };
  const ringOf = (q) => { const v = q.map(p => new T.Vector2(p[0], p[1])); while (v.length > 3 && v[0].equals(v[v.length - 1])) v.pop(); return v; };
  for (let r = 0; r < sn.length;) {
    await breathe();
    const kind = sk[r] & 63, line = sk[r] & 128, q = read(sn[r]); r++;
    const base = pos.length / 3;
    if (line) {
      const w = WIDTH[kind], n = q.length;
      for (let i = 0; i < n; i++) {
        const a = q[Math.max(0, i - 1)], b = q[Math.min(n - 1, i + 1)], c = q[i], l0 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, l1 = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
        let tx = (i ? (c[0] - a[0]) / l0 : 0) + (i < n - 1 ? (b[0] - c[0]) / l1 : 0), tz = (i ? (c[1] - a[1]) / l0 : 0) + (i < n - 1 ? (b[1] - c[1]) / l1 : 0);
        const l = Math.hypot(tx, tz) || 1, k = i && i < n - 1 ? Math.min(1.6, 2 / Math.max(l, 0.1)) : 1; tx /= l; tz /= l;
        pos.push(c[0] - tz * w * k, 0.015, c[1] + tx * w * k, c[0] + tz * w * k, 0.015, c[1] - tx * w * k); as.push(kind, w, kind, -w);
        if (i) { const e = base + i * 2; marks.push(e - 2, e - 1, e, e - 1, e + 1, e); }
      }
    } else {
      const holes = []; while (r < sn.length && sk[r] & 64) { holes.push(ringOf(read(sn[r]))); r++; }
      const ring = ringOf(q), tri = cut(ring, holes);
      for (const v of [ring, ...holes].flat()) { pos.push(v.x, 0.015, v.y); as.push(kind, 0); }
      for (const k of tri) areas.push(base + k);
    }
  }
  await pause(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aK', new T.BufferAttribute(new Float32Array(as), 2));
  // areas lie on one another in the order of their kind, whatever order they are drawn in; lines come last
  const mesh = async (idx, lines) => {
    const q = new T.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setAttribute('aK', g.attributes.aK); q.setIndex(idx);
    const mat = material({ name: 'around-streets', defines: lines ? { LINES: 1 } : {}, vs: VS, fs: FS, side: T.DoubleSide, transparent: true, depthWrite: !lines });
    mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -6;
    const m = new T.Mesh(q, mat); m.userData.noShadow = true; await drawInView(m, lines ? 180 : 420); m.renderOrder = lines ? -4.5 : -4.6; m.name = lines ? 'around-lines' : 'around-streets'; return m;
  };
  return [await mesh(areas, false), await mesh(marks, true)];
}
// ---- woods: pictures of the app's own 3D trees, taken once from four sides, shown as upright cards
const CELL = 256, SIDES = 4, ROWS = [0, 1, 5], BASE = { 0: 0, 1: 1, 2: 1, 3: 0, 4: 0, 5: 2 };       // 5: undergrowth; BASE: the row of pictures a species uses
async function treePictures(gl, species, mats, tints) {
  const rt = new T.WebGLRenderTarget(CELL * SIDES, CELL * 4, { generateMipmaps: false, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: true });
  const clear = new T.Color(); let first = true;
  for (const [row, k] of ROWS.entries()) {
    await pause();
    const bush = k === 5, spec = bush ? { ...species[1], fork: 0.02, trunk: 0.05, cards: 700, flat: 1.25, R0: 3.9 } : species[k], R = spec.R0 || 3.6, geo = treeGeometry(spec, 101 + k * 17, 0), tint = tints[bush ? 1 : k];
    geo.setAttribute('iT', new T.InstancedBufferAttribute(new Float32Array(tint), 3));
    const m = new T.InstancedMesh(geo, mats.mat, 1), s = new T.Scene(); m.setMatrixAt(0, new T.Matrix4()); m.frustumCulled = false; s.add(m);
    const y0 = bush ? 1.2 : 0, y1 = 10.6, half = R * 1.22;
    for (let i = 0; i < SIDES; i++) {
      await nextFrame();
      const cam0 = U.uCam.value.clone(), m0 = U.uShM0.value.clone(), m1 = U.uShM1.value.clone(), fog = U.uFogK.value, fade = U.uShF.value.y, alpha = gl.getClearAlpha(), prev = gl.getRenderTarget(), auto = gl.autoClear; gl.getClearColor(clear);
      U.uShM0.value.makeScale(0, 0, 0); U.uShM1.value.makeScale(0, 0, 0); U.uFogK.value = 0; U.uShF.value.y = 1;                  // no shadows and no haze in the pictures
      gl.setRenderTarget(rt); gl.setClearColor(0x2c3a16, 0); if (first) gl.clear(); first = false; gl.autoClear = false;
      const a = i / SIDES * 2 * Math.PI, c = new T.OrthographicCamera(-half, half, y1 - (y0 + y1) / 2, y0 - (y0 + y1) / 2, 1, 80);
      c.position.set(Math.sin(a) * 40, (y0 + y1) / 2, Math.cos(a) * 40); c.lookAt(0, (y0 + y1) / 2, 0); c.updateMatrixWorld(true); U.uCam.value.copy(c.position);
      rt.texture.generateMipmaps = row === ROWS.length - 1 && i === SIDES - 1;                               // smaller versions, once the last picture is in
      rt.viewport.set(i * CELL, row * CELL, CELL, CELL); gl.setRenderTarget(rt); gl.render(s, c);
      gl.setRenderTarget(prev); gl.setClearColor(clear, alpha); gl.autoClear = auto;
      U.uCam.value.copy(cam0); U.uShM0.value.copy(m0); U.uShM1.value.copy(m1); U.uFogK.value = fog; U.uShF.value.y = fade;
    }
    geo.dispose();
  }
  return rt.texture;
}
// campus: the campus trees, for which these pictures take over beyond `from` metres
async function woods(gl, tr, campus, from, species, mats, tints) {
  const tex = await treePictures(gl, species, mats, tints), parts = [0, 1, 2, 3].map(() => ({ a: [], b: [], c: [], box: new T.Box3() })), v = new T.Vector3();
  const add = (x, z, h, r, kind, near, c) => {
    const q = parts[(x > MIDDLE[0] ? 1 : 0) + (z > MIDDLE[1] ? 2 : 0)], row = BASE[kind] ?? 1;
    q.a.push(x, z, h, r); q.b.push(row, seed(x, z), near); q.c.push(...c); q.box.expandByPoint(v.set(x - r, 0, z - r)); q.box.expandByPoint(v.set(x + r, h, z + r));
  };
  for (let i = 0; i < tr.length; i += 5) {
    await breathe(); const x = tr[i] / 10, z = tr[i + 1] / 10, s = seed(x, z), k = tr[i + 4];
    add(x, z, tr[i + 2] / 10, tr[i + 3] / 10, k, 1.6, [0.88 + 0.24 * s, 0.93 + 0.12 * (s * 7 % 1), 0.86 + 0.2 * (s * 3 % 1)]);
  }
  for (const t of campus) { await breathe(); const base = tints[BASE[t.kind] ?? 1]; add(t.x, t.z, t.h, t.r, t.kind, from, t.tint.map((c, i) => c / base[i])); }
  const mat = material({
    name: 'around-trees', side: T.DoubleSide, uniforms: { uMap: { value: tex } },
    vs: `uniform vec2 uVis;attribute vec4 iA;attribute vec3 iB,iC;varying vec3 vP,vC;varying vec4 vU;varying vec2 vT;varying float vN;
void main(){vec2 to=cameraPosition.xz-iA.xy;float d=length(to);to/=max(d,0.01);
  vN=iB.z>10.?smoothstep(iB.z-2.,iB.z+2.,distance(iA.xy,uVis)):1.;                              // takes over where the 3D tree dissolves (engine/trees.js)
  float turn=mod(atan(to.x,to.y)/6.2831853*${SIDES}.+(iB.y-0.5)*0.8+${SIDES}.,${SIDES}.),s0=floor(turn),s1=mod(s0+1.,${SIDES}.);           // between two pictures: blend, never jump
  vec3 p=vec3(iA.x,0.,iA.y)+vec3(to.y,0.,-to.x)*position.x*iA.w*1.22;p.y=position.y*iA.z*1.06-0.05;
  float u=0.5+position.x*0.496;vP=p;vC=iC;vU=vec4((s0+u)/${SIDES}.,(iB.x+0.004+position.y*0.992)/4.,(s1+u)/${SIDES}.,smoothstep(0.3,0.7,turn-s0));vT=vec2(iB.y,position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);if(d<1.6||vN<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fs: `varying vec3 vP,vC;varying vec4 vU;varying vec2 vT;varying float vN;uniform sampler2D uMap;
void main(){if(vN<1.&&h1(floor(gl_FragCoord.xy))>=vN)discard;vec4 t=mix(texture2D(uMap,vU.xy),texture2D(uMap,vU.zy),vU.w);vec2 q=vU.xy*vec2(${CELL * SIDES}.,${CELL * 4}.);float lod=0.5*log2(max(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))),1.));
  if(t.a*(1.+lod*0.28)<0.42)discard;                                 // small, distant pictures keep crowns as dense as the large one
  vec3 c=t.rgb/max(t.a,0.35)*vC;c*=mix(0.66,1.,smoothstep(0.,0.55,vT.y));
  gl_FragColor=vec4(haze(c,vP),1.);}` });
  return parts.filter(q => q.a.length).map((q, i) => {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new T.InstancedBufferAttribute(new Float32Array(q.a), 4)); g.setAttribute('iB', new T.InstancedBufferAttribute(new Float32Array(q.b), 3)); g.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(q.c), 3)); g.instanceCount = q.a.length / 4;
    g.boundingSphere = q.box.getBoundingSphere(new T.Sphere());
    const m = new T.Mesh(g, mat); m.userData.noShadow = true; m.name = 'around-trees-' + i; return m;
  });
}

// ---- small things
const LEAF = hex('#4c6b2c'), CONCRETE = hex('#a3a199'), SANDSTONE = hex('#9a6f5c'), STEEL = hex('#7d8588'), MAST = hex('#6f787b'), DARK = hex('#23272a');
async function small(it) {
  const B = new Builder();
  for (let i = 0; i < it.length; i += 6) {
    await breathe();
    const kind = it[i], x = it[i + 1] / 10, z = it[i + 2] / 10, a = it[i + 3] / 10, b = it[i + 4] / 10, h = it[i + 5] / 10;
    if (kind < 4) {
      const l = Math.hypot(a - x, b - z), ry = -Math.atan2(b - z, a - x), mx = (x + a) / 2, mz = (z + b) / 2; if (l < 0.2) continue;
      if (kind === 1) B.box(mx, h / 2, mz, l, h, 0.9, shadeCol(LEAF, 0.72 + seed(x, z) * 0.2), ry, 1, shadeCol(LEAF, 1.1));
      else if (kind === 2 || !kind) { const STONE = kind ? CONCRETE : SANDSTONE; B.box(mx, h / 2, mz, l, h, 0.32, shadeCol(STONE, 0.85 + seed(x, z) * 0.15), ry, 1); B.box(mx, h + 0.04, mz, l, 0.08, 0.42, shadeCol(STONE, 0.75), ry, 1); }
      else { B.box(mx, h - 0.04, mz, l, 0.05, 0.05, STEEL, ry); B.box(mx, 0.2, mz, l, 0.04, 0.04, STEEL, ry); const n = Math.min(24, Math.ceil(l / 1.6)); for (let k = 0; k <= n; k++) B.box(x + (a - x) * k / n, h / 2, z + (b - z) * k / n, 0.05, h, 0.05, STEEL, ry, 3); }
    } else if (kind === 4) B.cyl(x, 0, z, h, 0.14, 0.1, 7, MAST, 2);
    else if (kind === 5) {
      const r = a * 10 * Math.PI / 180, fx = Math.sin(r), fz = -Math.cos(r); B.cyl(x, 0, z, h, 0.06, 0.05, 6, STEEL, 2); B.box(x - fx * 0.14, h - 0.35, z - fz * 0.14, 0.32, 0.95, 0.24, DARK, -r);
      for (const [k, c] of [[0, '#5a1512'], [1, '#5c4412'], [2, '#3fe08a']]) B.box(x - fx * 0.27, h - 0.05 - k * 0.29, z - fz * 0.27, 0.2, 0.2, 0.03, hex(c), -r);
    } else if (kind === 6) { B.cyl(x, 0, z, h, 0.08, 0.05, 6, STEEL, 2); B.box(x, h, z, 0.3, 0.1, 0.7, shadeCol(STEEL, 1.15), seed(x, z) * 6); }
    else if (kind === 7) {
      const l = Math.hypot(a - x, b - z), ry = -Math.atan2(b - z, a - x), mx = (x + a) / 2, mz = (z + b) / 2, nx = -(b - z) / l, nz = (a - x) / l;
      B.box(mx, 2.55, mz, l, 0.14, h, hex('#c9cdcc'), ry); B.box(mx + nx * h * 0.45, 1.3, mz + nz * h * 0.45, l, 2.2, 0.05, hex('#8fa6ad'), ry); for (const s of [0.04, 0.96]) B.box(x + (a - x) * s, 1.25, z + (b - z) * s, 0.09, 2.5, 0.09, DARK, ry, 3);
    }
  }
  await pause(); const m = new T.Mesh(B.build(), solidMaterial({ side: T.DoubleSide })); m.userData.noShadow = true; m.name = 'around-small'; await drawInView(m, 260); return m;
}
function wires(wi) {
  const p = new Float32Array(wi.length); for (let i = 0; i < wi.length; i += 3) { p[i] = wi[i] / 25; p[i + 1] = wi[i + 2] / 25; p[i + 2] = wi[i + 1] / 25; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
  const m = new T.LineSegments(g, new T.ShaderMaterial({ uniforms: { uCam: U.uCam }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 uCam;varying vec3 vP;void main(){gl_FragColor=vec4(0.10,0.12,0.14,0.75*(1.-smoothstep(40.,120.,distance(vP,uCam))));}' }));
  m.frustumCulled = false; m.userData.noShadow = true; m.userData.noEnv = true; m.name = 'around-wires'; return m;
}
const PAINT = ['#d9dbdb', '#8b9094', '#23272b', '#3c4349', '#1f3557', '#7c1f1d', '#c2c6c8', '#4b5c50'].map(c => hex(c));
function cars(ca) {
  const B = new Builder(), body = [1, 1, 1, 1], glass = [0.07, 0.09, 0.11, 1], tyre = [0.03, 0.03, 0.03, 1];
  const ring = (y, w, z0, z1) => [[-w, y, z0], [w, y, z0], [w, y, z1], [-w, y, z1]], join = (a, b, c) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.quad(a[j], a[i], b[i], b[j], c); } };
  const r0 = ring(0.28, 0.86, -2.1, 2.1), r1 = ring(0.72, 0.9, -2.16, 2.12), r2 = ring(0.94, 0.84, -2.02, 2.05), r3 = ring(0.96, 0.8, -1.05, 1.8), r4 = ring(1.42, 0.64, -0.35, 1.25);
  join(r0, r1, body); join(r1, r2, body); B.quad(r2[3], r2[2], r2[1], r2[0], body); join(r3, r4, glass); B.quad(r4[3], r4[2], r4[1], r4[0], body);
  for (const z of [-1.3, 1.3]) {                                             // wheels: a round face on each side with a rim, and the tread that shows below the body
    const rim = (x, r, k) => [x, 0.32 + r * Math.sin(k / 8 * 2 * Math.PI), z + r * Math.cos(k / 8 * 2 * Math.PI)];
    for (const x of [-0.92, 0.92]) for (const [r, d, c] of [[0.32, 0, tyre], [0.19, 0.01, [0.46, 0.47, 0.48, 1]]]) for (let k = 1; k < 7; k++) { const e = x + Math.sign(x) * d, v = [rim(e, r, 0), rim(e, r, k), rim(e, r, k + 1)]; if (x > 0) v.reverse(); B.tri(...v, c); }
    for (const x of [-0.92, 0.72]) for (const k of [4, 5, 6, 7]) B.quad(rim(x, 0.32, k), rim(x, 0.32, k + 1), rim(x + 0.2, 0.32, k + 1), rim(x + 0.2, 0.32, k), tyre);
  }
  for (const x of [-0.62, 0.62]) { B.box(x, 0.72, -2.14, 0.34, 0.13, 0.06, [0.9, 0.9, 0.86, 1]); B.box(x, 0.76, 2.1, 0.3, 0.13, 0.06, [0.5, 0.04, 0.03, 1]); }
  const reach = { value: 125 }, geo = B.build(), n = ca.length / 4, m = new T.InstancedMesh(geo, material({
    name: 'around-cars', side: T.DoubleSide, uniforms: { uReach: reach }, vs: `attribute vec4 aC;attribute vec3 iC;varying vec3 vP,vN;varying vec3 vC;void main(){vec4 w=WMAT*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(WMAT)*normal);vC=aC.r>0.99?iC:aC.rgb;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fs: `varying vec3 vP,vN,vC;uniform float uReach;void main(){if(h1(floor(gl_FragCoord.xy))<smoothstep(uReach*0.75,uReach,distance(vP,uCam)))discard;vec3 n=normalize(vN),v=normalize(vP-uCam);if(!gl_FrontFacing)n=-n;vec3 r=reflect(v,n);float f=0.05+0.4*pow(1.-max(dot(-v,n),0.),4.);
      vec3 c=tone(shade(lin(vC),n,shadow(vP,n),smoothstep(-0.3,0.7,vP.y)));c=mix(c,skyCol(vec3(r.x,abs(r.y),r.z)),f*step(0.05,dot(vC,vec3(1.))));gl_FragColor=vec4(haze(c,vP),1.);}` }), Math.min(n, 90));
  const col = new T.InstancedBufferAttribute(new Float32Array(m.count * 3), 3); geo.setAttribute('iC', col); m.frustumCulled = false; m.name = 'around-cars';
  const cap = m.count, o = new T.Object3D(), all = []; for (let i = 0; i < n; i++) all.push([ca[i * 4] / 10, ca[i * 4 + 1] / 10, ca[i * 4 + 2] * Math.PI / 180, ca[i * 4 + 3]]);
  m.userData.update = (x, z) => {
    const near = all.filter(c => Math.abs(c[0] - x) < 130 && Math.abs(c[1] - z) < 130).map(c => [Math.hypot(c[0] - x, c[1] - z), c]).filter(c => c[0] < 130).sort((a, b) => a[0] - b[0]).slice(0, cap);
    near.forEach(([, c], i) => { o.position.set(c[0], 0, c[1]); o.rotation.set(0, -c[2], 0); const s = 0.94 + seed(c[0], c[1]) * 0.12; o.scale.set(s, 0.96 + seed(c[1], c[0]) * 0.22, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); col.array.set(PAINT[c[3] & 7].slice(0, 3), i * 3); });
    reach.value = (near.length === cap ? near[cap - 1][0] : 130) - 5;                                      // cars come and go inside the dissolve, unseen
    m.count = near.length; m.visible = near.length > 0; m.instanceMatrix.needsUpdate = true; col.needsUpdate = true;
  };
  return m;
}

// ---- street name signs: white on blue, as in Karlsruhe, one plate per street next to the edge
function streetSigns(list, aniso) {
  const names = [...new Set(list.map(s => s[2]))], RH = 40, H = 2 ** Math.ceil(Math.log2(names.length * RH)), W = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#123f86'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const wide = names.map((n, i) => { let px = 27; do { g.font = `600 ${px}px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif`; } while (g.measureText(n).width > W - 30 && px-- > 12); const w = Math.min(W, Math.max(150, g.measureText(n).width + 34)); g.lineWidth = 2; g.strokeRect(W / 2 - w / 2 + 4, i * RH + 4, w - 8, RH - 8); g.fillText(n, W / 2, i * RH + RH / 2 + 1); return w; });
  const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = aniso; t.colorSpace = T.NoColorSpace;
  const p = [], uv = [], n = [], ix = []; let b = 0;
  const quad = (v, q, no) => { for (let i = 0; i < 4; i++) { p.push(...v[i]); uv.push(...q[i]); n.push(...no); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); b += 4; };
  for (const [x, z, name, deg] of list) {
    const i = names.indexOf(name), w = wide[i], hw = w / RH * 0.17, a = deg * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a), u0 = 0.5 - w / W / 2, u1 = 0.5 + w / W / 2, v0 = i * RH / H, v1 = (i + 1) * RH / H;
    for (const s of [1, -1]) { const nx = -dz * s, nz = dx * s, rx = dx * s, rz = dz * s, P = (k, y) => [x + rx * k * hw + nx * 0.03, y, z + rz * k * hw + nz * 0.03]; quad([P(-1, 2.55), P(1, 2.55), P(1, 2.89), P(-1, 2.89)], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], [nx, 0, nz]); }
    for (const [ex, ez] of [[0.035, 0], [0, 0.035]]) quad([[x - ex, 0, z - ez], [x + ex, 0, z + ez], [x + ex, 2.95, z + ez], [x - ex, 2.95, z - ez]], [[-1, 0], [-1, 0], [-1, 0], [-1, 0]], [ez * 28, 0, ex * 28]);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); geo.setIndex(ix);
  const m = new T.Mesh(geo, material({ name: 'around-signs', side: T.DoubleSide, uniforms: { uMap: { value: t } },
    vs: 'varying vec3 vP,vN;varying vec2 vU;void main(){vP=position;vN=normal;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fs: 'varying vec3 vP,vN;varying vec2 vU;uniform sampler2D uMap;void main(){vec3 a=vU.x<-0.5?vec3(0.36,0.38,0.39):lin(texture2D(uMap,vU).rgb);vec3 n=normalize(vN);gl_FragColor=vec4(fin(shade(a,n,max(0.6,shadow(vP,n)),1.)+a*0.25,vP),1.);}' }));
  m.frustumCulled = false; m.name = 'around-signs'; return m;
}

// ctx: { gl, camera, scene, far, photo, species, mats, tints, trees, from, labels, cities: { core, city0, city1 ... }, aniso }
export async function buildAround(bin, ctx) {
  const { gl, scene, camera } = ctx, group = new T.Group(); group.name = 'around'; scene.add(group);
  const show = async (...parts) => {                                          // compiled in the background, then one part per frame goes to the graphics chip, still unseen
    for (const m of parts) {
      m.material.uniforms.uShown = SHOWN; m.updateMatrixWorld(true); m.visible = false;
      await gl.compileAsync(m, camera, scene); await nextFrame(); group.add(m); ctx.warm(m); await nextFrame();
    }
  };
  await pause(); await show(await houses(bin, ctx.far));
  await show(...await streets(bin));
  const trees = await woods(gl, bin.tr, ctx.trees, ctx.from, ctx.species, ctx.mats, ctx.tints);
  await show(await small(bin.it)); await pause(); await show(wires(bin.wi)); await pause(); await show(streetSigns(bin.signs, ctx.aniso)); await pause();
  const parked = cars(bin.ca); parked.userData.update(camera.position.x, camera.position.z); await show(parked);
  for (const k in ctx.cities) if (bin['cf' + k]) { ctx.cities[k].geometry.setAttribute('aF', new T.BufferAttribute(bin['cf' + k], 4, true)); await nextFrame(); }       // wall colours for the houses on the edge
  gl.initTexture(ctx.photo); await nextFrame(); U.uAround.value = ctx.photo; const [x0, z0, x1, z1] = bin.box; U.uAroundBox.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)); await nextFrame();
  await show(...trees);
  for (const m of group.children) m.visible = true;                             // all at once, out of the haze; the most distant campus trees change to pictures in the same moment
  for (const m of trees) m.material.uniforms.uShown = U.uShown;
  ctx.onTrees();
  ctx.labels.push(...bin.marks);
  return { group, update: parked.userData.update, tick(dt) { if (SHOWN.value < 1) SHOWN.value = Math.min(1, SHOWN.value + dt / 1.5); }, show() { SHOWN.value = 1; }, count: { houses: bin.fh.length / 10, trees: bin.tr.length / 5, cars: bin.ca.length / 4, signs: bin.signs.length } };
}
