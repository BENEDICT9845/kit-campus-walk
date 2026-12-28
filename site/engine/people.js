// People: one natural-looking figure, built from smooth rounded shapes in the browser (nothing to
// download), that can be a man or a woman with different hair, clothes, bag and colours.
// The body bends at hip, knee, ankle, shoulder and elbow. The joint angles follow measured human
// walking and running, are worked out once per figure and frame here, and are applied in the vertex
// shader. The visitor's own figure, the passers-by and the cyclists all use the same code.
import * as T from 'three';
import { material } from './shade.js';

// ---- looks -----------------------------------------------------------------------------
// colours of the passers-by; the looks a visitor can choose are in looks.js
export const OPTIONS = {
  skin: ['#f3cfb3', '#dfa981', '#bd8259', '#8d5a3b', '#59382a'],
  hairC: ['#1d1715', '#4a2f20', '#8a5a34', '#c99a5b', '#9a3f24', '#8d8d90', '#2b5f7d', '#a34a6a'],
  topC: ['#1f8f84', '#31517d', '#a8383f', '#d79a2b', '#e6e1d6', '#23272d', '#6b7d4f', '#8a6aa3'],
  legC: ['#2a3342', '#4d6485', '#1f2023', '#8b7b63', '#5b6350'],
  bagC: ['#e2a63b', '#2f6f73', '#b34a3c', '#2b2f36', '#7a8a5a', '#c9c5ba'],
};
const SLOT = { skin: 0, hair: 1, top: 2, legs: 3, bag: 4, shoe: 5, white: 6, dark: 7 };
const pack = (h) => parseInt(h.slice(1), 16);
// the six colours of a figure as six numbers for the shader
export const colours = (l) => [pack(l.skin), pack(l.hairC), pack(l.topC), pack(l.legC), pack(l.bagC), pack(l.shoeC || '#e9e6de')];

// ---- shape -----------------------------------------------------------------------------
const HIP = 0.92, KNEE = 0.5, ANKLE = 0.085, SHOULDER = 1.43, ELBOW = 1.14;      // joint heights of the resting figure
const TORSO = 0, LEG = 1, ARM = 2, HEAD = 3, FIXED = 4;
const lerp = (a, b, t) => a + (b - a) * t, sat = (x) => Math.max(0, Math.min(1, x)), smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

class Shape {
  constructor() { this.p = []; this.n = []; this.j = []; this.m = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  // grid of points rows x cols, joined to a smooth skin; wrap: the last column meets the first
  skin(rows, cols, at, wrap, slot) {
    const b = this.p.length / 3, P = [], w = wrap ? cols : cols - 1; let cx = 0, cy = 0, cz = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const v = at(r, c); P.push(v); }
    const N = P.map(() => [0, 0, 0]), tri = []; let sign = 0;
    const add = (a, c, d) => {
      const A = P[a].p, C = P[c].p, D = P[d].p, ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; if (Math.hypot(...n) < 1e-9) return;
      for (const k of [a, c, d]) for (let q = 0; q < 3; q++) N[k][q] += n[q];
      const o = P[a].o; sign += n[0] * (A[0] - o[0]) + n[1] * (A[1] - o[1]) + n[2] * (A[2] - o[2]); tri.push(a, c, d);
    };
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < w; c++) { const c1 = (c + 1) % cols, a = r * cols + c, d = r * cols + c1, e = a + cols, f = d + cols; add(a, d, f); add(a, f, e); }
    // points that fall together at a pole share one direction
    for (const r of [0, rows - 1]) { const s = P[r * cols].p, e = P[r * cols + (cols >> 1)].p; if (Math.hypot(s[0] - e[0], s[1] - e[1], s[2] - e[2]) < 1e-6) { const t = [0, 0, 0]; for (let c = 0; c < cols; c++) for (let q = 0; q < 3; q++) t[q] += N[r * cols + c][q]; for (let c = 0; c < cols; c++) N[r * cols + c] = t; } }
    const s = sign < 0 ? -1 : 1;
    P.forEach((v, k) => { const l = s * Math.hypot(...N[k]) || 1; this.p.push(...v.p); this.n.push(N[k][0] / l, N[k][1] / l, N[k][2] / l); this.j.push(...v.j); this.m.push(slot, v.t ?? 1, v.a ?? 1); });
    for (let k = 0; k < tri.length; k += 3) s > 0 ? this.i.push(b + tri[k], b + tri[k + 1], b + tri[k + 2]) : this.i.push(b + tri[k], b + tri[k + 2], b + tri[k + 1]);
  }
  // tube through rings { c, a, b, u, v, e, j, t, ao }: centre, half widths, directions of the widths, squareness, joint, tone, occlusion
  tube(rings, seg, slot, open) {
    const R = open ? rings : [{ ...rings[0], a: 0, b: 0 }, ...rings, { ...rings[rings.length - 1], a: 0, b: 0 }];
    this.skin(R.length, seg, (r, c) => {
      const q = R[r], th = c / seg * Math.PI * 2, e = 2 / (q.e || 2), co = Math.cos(th), si = Math.sin(th), x = Math.sign(co) * Math.abs(co) ** e * q.a, z = Math.sign(si) * Math.abs(si) ** e * q.b, u = q.u || [1, 0, 0], v = q.v || [0, 0, 1];
      return { p: [q.c[0] + u[0] * x + v[0] * z, q.c[1] + u[1] * x + v[1] * z, q.c[2] + u[2] * x + v[2] * z], o: q.c, j: q.j, t: q.t, a: q.ao };
    }, true, slot);
  }
  ball(c, rx, ry, rz, seg, rows, slot, j, t) { const R = []; for (let k = 1; k < rows; k++) { const f = k / rows * Math.PI; R.push({ c: [c[0], c[1] - Math.cos(f) * ry, c[2]], a: Math.sin(f) * rx, b: Math.sin(f) * rz, j, t }); } R[0].c = [...R[0].c]; this.tube([{ ...R[0], c: [c[0], c[1] - ry, c[2]], a: 1e-4, b: 1e-4 }, ...R, { ...R[0], c: [c[0], c[1] + ry, c[2]], a: 1e-4, b: 1e-4 }], seg, slot, true); }
  build() {
    const g = new T.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), k));
    f('position', this.p, 3); f('normal', this.n, 3); f('aJ', this.j, 3); f('aM', this.m, 3); g.setIndex(this.i); g.userData.tris = this.tris; return g;
  }
}

// head outline: [height, half width, half depth, centre forward]
const SKULL = [[1.552, 0.0273, 0.0303, 0.052], [1.562, 0.0441, 0.0465, 0.04], [1.582, 0.0578, 0.0667, 0.027], [1.61, 0.0672, 0.0828, 0.015], [1.645, 0.074, 0.0934, 0.008], [1.685, 0.0782, 0.0985, 0.001], [1.72, 0.0772, 0.0975, -0.004], [1.75, 0.0672, 0.0848, -0.007], [1.772, 0.0483, 0.0616, -0.008], [1.784, 0.0263, 0.0333, -0.008], [1.788, 0.0, 0.0, -0.008]];
const skull = (y) => { if (y <= SKULL[0][0]) return SKULL[0]; for (let i = 1; i < SKULL.length; i++) if (y <= SKULL[i][0]) { const a = SKULL[i - 1], b = SKULL[i], t = (y - a[0]) / (b[0] - a[0]); return a.map((v, k) => lerp(v, b[k], t)); } return SKULL[SKULL.length - 1]; };

function addHead(S, look, q) {
  const w = look.body === 'woman', jaw = w ? 0.93 : 1.03, hi = q > 0, H = [HEAD, 0, 1], scarf = look.hair === 'headscarf';
  const neck = (y) => [HEAD, 0, smooth(1.47, 1.57, y)];
  S.tube([[1.44, 0.062, 0.058, -0.012], [1.49, w ? 0.046 : 0.054, w ? 0.049 : 0.057, -0.006], [1.53, w ? 0.044 : 0.053, w ? 0.050 : 0.059, 0.002], [1.585, w ? 0.046 : 0.054, 0.056, 0.004]].map(([y, a, b, z]) => ({ c: [0, y, z], a, b, j: neck(y), ao: 0.72 })), hi ? 9 : q < 0 ? 3 : 5, SLOT.skin, true);
  const rows = hi ? SKULL : SKULL.filter((_, i) => (q < 0 ? [0, 3, 6] : [0, 2, 4, 6]).includes(i));
  S.skin(rows.length + 1, hi ? 14 : q < 0 ? 5 : 7, (r, c) => {
    const s = rows[Math.max(0, r - 1)], th = c / (hi ? 14 : q < 0 ? 5 : 7) * Math.PI * 2 + Math.PI / 2, k = r ? 1 : 0, wide = s[0] < 1.65 ? jaw : 1, si = Math.sin(th);
    const cheek = si > 0 ? 1 - 0.05 * si * smooth(1.70, 1.62, s[0]) : 1;
    return { p: [Math.cos(th) * s[1] * k * wide, s[0], s[3] + si * s[2] * k * cheek], o: [0, s[0], s[3]], j: H, a: s[0] < 1.57 ? 0.8 : 1 };
  }, true, SLOT.skin);
  if (hi) {
    // face: quiet and simple, readable from a few metres
    S.tube([[1.688, 0.007, 0.005, 0.094], [1.665, 0.009, 0.010, 0.098], [1.645, 0.0125, 0.016, 0.099], [1.636, 0.0125, 0.012, 0.096]].map(([y, a, b, z]) => ({ c: [0, y, z], a, b, j: H })), 6, SLOT.skin);
    for (const s of [-1, 1]) {
      S.ball([s * 0.0305, 1.678, 0.0835], 0.0115, 0.0060, 0.007, 7, 4, SLOT.white, H, 0.97);
      S.ball([s * 0.0300, 1.678, 0.0880], 0.0066, 0.0062, 0.0040, 6, 4, SLOT.dark, H);
      S.tube([-1, 0, 1].map((k) => ({ c: [s * (0.0315 + k * 0.0145), 1.6985 + (k ? -0.0012 : 0.0012) - (k > 0 ? 0.001 : 0), 0.0905 - (k + 1) * 0.0045], a: 0.0028 - Math.abs(k) * 0.001, b: 0.004, u: [0, 1, 0], v: [0, 0, 1], j: H, t: scarf ? 0.45 : 0.8 })), 4, scarf ? SLOT.skin : SLOT.hair);
      if (!scarf) S.ball([s * 0.0755, 1.667, -0.004], 0.009, 0.026, 0.016, 5, 4, SLOT.skin, H, 0.93);
    }
    S.tube([-1, 0, 1].map((k) => ({ c: [k * 0.019, 1.612 + Math.abs(k) * 0.0015, 0.0915 - Math.abs(k) * 0.006], a: k ? 0.0022 : 0.0045, b: 0.0035, u: [0, 1, 0], v: [0, 0, 1], j: H, t: w ? 0.66 : 0.74 })), 4, SLOT.skin);
  }
  else if (q === 0) {                                          // eyes and nose, so that a passer-by has a face
    for (const s of [-1, 1]) S.tube([{ c: [s * 0.031, 1.671, 0.090], a: 0.007, b: 0.004, j: H }, { c: [s * 0.031, 1.684, 0.090], a: 0.007, b: 0.004, j: H }], 3, SLOT.dark);
    S.tube([{ c: [0, 1.69, 0.092], a: 0.006, b: 0.006, j: H }, { c: [0, 1.638, 0.100], a: 0.012, b: 0.013, j: H, t: 0.94 }], 3, SLOT.skin);
  }
  addHair(S, look, q);
}

// hair is a shell over the skull: how low it reaches at the angle from the front (0, 36, 72, 108, 144, 180 degrees), and how thick it is
const HAIR = {
  short: { low: [1.735, 1.722, 1.672, 1.655, 1.600, 1.590], th: 0.016, top: 0.020 },
  long: { low: [1.742, 1.722, 1.50, 1.405, 1.36, 1.35], th: 0.017, top: 0.014 },
  ponytail: { low: [1.745, 1.728, 1.690, 1.655, 1.612, 1.605], th: 0.010, top: 0.012 },
  curly: { low: [1.735, 1.712, 1.640, 1.600, 1.565, 1.560], th: 0.042, top: 0.050 },
  headscarf: { low: [1.738, 1.700, 1.475, 1.455, 1.44, 1.43], th: 0.013, top: 0.015 },
};
function addHair(S, look, q) {
  const hi = q > 0, h = HAIR[look.hair] || HAIR.short, cols = hi ? 18 : q < 0 ? 6 : 9, rows = hi ? 7 : q < 0 ? 3 : 4, id = look.hair, H = [HEAD, 0, 1];
  const low = (a) => { const k = a / Math.PI * 5, i = Math.min(4, Math.floor(k)); return lerp(h.low[i], h.low[i + 1], smooth(0, 1, k - i)); };
  S.skin(rows + 1, cols, (r, c) => {
    const th = c / cols * Math.PI * 2 + Math.PI / 2, a = Math.acos(Math.max(-1, Math.min(1, Math.sin(th)))), y0 = low(a), last = r === rows;
    const t = Math.min(1, r / (rows - 1)), top = 1.788 + h.top, y = r === 0 ? top : lerp(top, y0, 1 - Math.cos(t * Math.PI / 2 * 0.96) + t * 0.0025);
    const yy = y0 > 1.55 ? y0 + (y - y0) * (1.788 - y0) / (top - y0) : Math.max(1.63, Math.min(1.788, y - h.top * smooth(1.66, 1.80, y))), s = skull(yy);
    let k = h.th * (0.35 + 0.65 * smooth(0, 0.22, 1 - t)); if (last) k = -0.006;
    let rx = s[1] + k, rz = s[2] + k, z = s[3];
    if (r === 0) rx = rz = 0;
    if (id === 'curly' && !last && r) { const b = Math.sin(c * 2.6 + r * 1.9) * Math.cos(c * 1.3 - r * 2.3); rx += b * 0.007; rz += b * 0.007; }
    if (y < 1.62 && (id === 'long' || id === 'headscarf')) {          // falls over neck and shoulders
      const d = smooth(1.62, 1.42, y); if (id === 'long') { rx = lerp(rx, 0.098, d); rz = lerp(rz, 0.074, d); z = lerp(z, -0.050, d); } else { rx = lerp(rx, 0.092, d); rz = lerp(rz, 0.090, d); z = lerp(z, -0.004, d); }
    }
    return { p: [Math.cos(th) * rx, y, z + Math.sin(th) * rz], o: [0, y, z], j: [HEAD, 0, y < 1.6 ? smooth(1.38, 1.58, y) : 1], t: 0.88 + 0.12 * Math.sin(c * 2.1 + 1), a: last ? 0.5 : 0.8 + 0.2 * smooth(1.5, 1.75, y) };
  }, true, SLOT.hair);
  if (id === 'headscarf') S.tube([[1.425, 0.115, 0.098, -0.006], [1.468, 0.098, 0.088, -0.002], [1.515, 0.066, 0.074, 0.006], [1.560, 0.060, 0.078, 0.014]].map(([y, a, b, z]) => ({ c: [0, y, z], a, b, j: [HEAD, 0, smooth(1.44, 1.57, y)], t: 0.93, ao: 0.9 })), hi ? 16 : 8, SLOT.hair, true);
  if (id === 'ponytail') {
    S.tube([[1.722, -0.098, 0.018, 0.016], [1.718, -0.122, 0.021, 0.019], [1.690, -0.146, 0.027, 0.023], [1.640, -0.156, 0.029, 0.024], [1.580, -0.153, 0.025, 0.020], [1.525, -0.146, 0.016, 0.013], [1.495, -0.142, 0.005, 0.005]].filter((_, i) => hi || i % 2 === 0 || i === 6).map(([y, z, a, b]) => ({ c: [0, y, z], a, b, j: [HEAD, 0, lerp(0.7, 1, smooth(1.5, 1.7, y))], t: 0.94 })), hi ? 8 : 5, SLOT.hair);
    if (hi) S.ball([0, 1.721, -0.103], 0.021, 0.020, 0.010, 8, 5, SLOT.dark, H);
  }
}

function addBody(S, look, q) {
  const w = look.body === 'woman' ? 1 : 0, hi = q > 0, tiny = q < 0, m = (a, b) => lerp(a, b, w), seg = hi ? 12 : tiny ? 5 : 7, limb = hi ? 8 : tiny ? 3 : 4;
  const pick = (rows, keep) => (hi ? rows : rows.filter((_, i) => keep.includes(i) && !(tiny && keep.length > 3 && keep.indexOf(i) % 2 && i < rows.length - 1)));
  const chest = (y) => [TORSO, 0, smooth(0.96, 1.26, y)];
  // trousers: seat and two legs
  S.tube(pick([[1.02, m(0.146, 0.138), 0.100, 0], [0.965, m(0.157, 0.164), 0.112, -0.006], [0.915, m(0.163, 0.174), 0.120, -0.012], [0.865, m(0.150, 0.160), 0.114, -0.012], [0.825, 0.098, 0.088, -0.006], [0.800, 0.045, 0.050, 0]], [0, 2, 4]).map(([y, a, b, z]) => ({ c: [0, y, z], a, b, e: 2.3, j: chest(y), ao: y < 0.87 ? 0.7 : 0.95 })), seg, SLOT.legs);
  const legW = (y) => y > 0.56 ? 0.45 + 0.55 * smooth(0.965, 0.84, y) : 1 + smooth(0.56, 0.44, y);
  for (const s of [-1, 1]) {
    S.tube(pick([[0.955, 0.084, 0.056, 0.070, -0.004], [0.910, 0.087, m(0.076, 0.082), 0.094, -0.004], [0.84, 0.088, m(0.084, 0.086), 0.098, 0.002], [0.74, 0.087, m(0.077, 0.076), 0.088, 0.004], [0.63, 0.085, m(0.067, 0.064), 0.076, 0.005], [0.55, 0.083, m(0.060, 0.056), 0.066, 0.005], [0.50, 0.082, m(0.058, 0.054), 0.063, 0.005], [0.45, 0.081, m(0.055, 0.051), 0.060, 0], [0.37, 0.080, m(0.056, 0.052), 0.063, -0.007], [0.26, 0.079, m(0.052, 0.047), 0.058, -0.007], [0.15, 0.078, m(0.050, 0.044), 0.055, -0.003], [0.088, 0.078, m(0.052, 0.045), 0.060, 0.002]], [0, 2, 4, 6, 8, 11]).map(([y, x, a, b, z]) => ({ c: [s * x, y, z], a, b, j: [LEG, s, legW(y)], ao: y > 0.8 ? 0.8 : 0.96, t: y < 0.1 ? 0.88 : 1 })), limb, SLOT.legs);
    // shoe: upper and pale sole, toes turned out a little
    const co = 0.995, si = 0.1 * s, J = [LEG, s, 3], U = [co, 0, -si], shoe = (rows, slot, seg2, e, t) => S.tube(rows.map(([z, a, lo, up]) => ({ c: [s * 0.078 + z * si, (lo + up) / 2, z * co], a, b: (up - lo) / 2, u: U, v: [0, 1, 0], e, j: J, t })), seg2, slot);
    shoe(pick([[-0.074, 0.024, 0.02, 0.082], [-0.055, 0.035, 0.015, 0.106], [0, 0.038, 0.012, 0.106], [0.045, 0.040, 0.012, 0.086], [0.095, 0.045, 0.012, 0.064], [0.140, 0.042, 0.014, 0.050], [0.170, 0.026, 0.018, 0.038]], [0, 2, 4, 6]), SLOT.shoe, hi ? 8 : tiny ? 3 : 4, 2.4);
    if (hi) shoe([[-0.082, 0.024, 0, 0.024], [-0.062, 0.039, 0, 0.025], [0.02, 0.042, 0, 0.025], [0.10, 0.049, 0, 0.024], [0.150, 0.043, 0.002, 0.024], [0.180, 0.024, 0.006, 0.024]], SLOT.white, 6, 5, 0.86);
  }
  // top
  const dress = look.top === 'dress', tee = dress || look.top === 'tshirt', loose = tee ? -0.004 : 0.004;
  const T0 = [[tee ? 0.90 : 0.885, m(0.172, 0.180) + (hi ? 0 : 0.012), hi ? 0.130 : 0.142, -0.008], [0.92, m(0.176, 0.184), 0.134, -0.009], [1.00, m(0.163, 0.158), 0.120, -0.002], [1.08, m(0.160, 0.140), 0.112, 0.002], [1.17, m(0.171, 0.147), m(0.117, 0.113), 0.004], [1.27, m(0.187, 0.160), m(0.126, 0.127), m(0.002, 0.010)], [1.35, m(0.194, 0.165), m(0.124, 0.117), m(-0.002, 0.002)], [1.41, m(0.190, 0.162), 0.108, -0.006], [1.450, m(0.168, 0.143), 0.088, -0.010], [1.480, m(0.112, 0.097), 0.070, -0.010], [1.503, 0.064, 0.060, -0.008]];
  S.tube(pick(T0, [0, 2, 3, 5, 7, 9, 10]).map(([y, a, b, z], i) => ({ c: [0, y, z], a: a + loose, b: b + loose, e: 2.35, j: chest(y), t: !tee && y < 0.9 ? 0.86 : 1, ao: y > 1.44 ? 0.9 : 1 })), hi ? 16 : tiny ? 6 : 8, SLOT.top, true);
  // dress: the skirt follows the hips and ends above the knee
  if (dress) S.tube(pick([[1.05, 0.143, 0.106, 0.002], [0.94, 0.182, 0.138, -0.006], [0.80, 0.208, 0.178, 0], [0.665, 0.232, 0.212, 0.006]], [0, 1, 3]).map(([y, a, b, z]) => ({ c: [0, y, z], a, b, j: chest(y), t: y < 0.7 ? 0.92 : 1 })), hi ? 16 : tiny ? 6 : 9, SLOT.top, true);
  if (tee) { if (hi) S.tube([[1.478, 0.086, 0.074], [1.500, 0.075, 0.068], [1.512, 0.069, 0.064], [1.508, 0.058, 0.054]].map(([y, a, b]) => ({ c: [0, y, -0.006], a, b, j: chest(1.5), t: 0.85 })), 12, SLOT.top, true); }
  else if (!tiny) {
    // hood lying on the back, collar
    S.tube([[1.415, 0.055, 0.022, -0.118], [1.445, 0.104, 0.040, -0.104], [1.485, 0.112, 0.050, -0.082], [1.522, 0.090, 0.044, -0.062], [1.540, 0.052, 0.022, -0.054]].filter((_, i) => hi || i % 2 === 0).map(([y, a, b, z]) => ({ c: [0, y, z], a, b, e: 2.2, j: [TORSO, 0, 1], t: 0.94, ao: 0.92 })), hi ? 10 : 6, SLOT.top);
    if (hi) S.tube([[1.478, 0.094, 0.076, 0.000], [1.512, 0.074, 0.072, 0.002], [1.530, 0.068, 0.068, 0.002], [1.524, 0.056, 0.056, 0]].map(([y, a, b, z]) => ({ c: [0, y, z], a, b, j: [TORSO, 0, 1], t: 0.92, ao: 0.85 })), 12, SLOT.top, true);
    if (hi && look.hair !== 'headscarf') for (const s of [-1, 1]) S.tube([[1.492, 0.0760], [1.45, 0.0945], [1.40, 0.110], [1.36, 0.1185]].map(([y, z]) => ({ c: [s * 0.024, y, z + m(0, 0.001)], a: 0.0032, b: 0.0032, j: [TORSO, 0, 1], t: 0.9 })), 3, SLOT.white);
  }
  // arms hang a little away from the body
  const ax = m(0.183, 0.157), out = (y) => ax + (1.43 - y) * 0.115 + 0.004, r = m(1, 0.86), elbow = (y) => 1 + smooth(1.20, 1.08, y), arm = (rows, slot, t, sg) => { for (const s of [-1, 1]) S.tube(rows.map(([y, a, b, z = 0]) => ({ c: [s * (y > 1.44 ? ax - (y - 1.44) * 1.3 : out(y)), y, z - 0.004], a: a * r, b: b * r, j: [ARM, s, elbow(y)], t, ao: 0.95 })), sg || limb, slot); };
  const sleeve = [[1.466, 0.026, 0.034], [1.450, 0.044, 0.052], [1.415, 0.055, 0.063], [1.365, 0.056, 0.063], [1.29, 0.051, 0.056], [1.21, 0.047, 0.050], [1.15, 0.045, 0.048], [1.09, 0.044, 0.048], [1.00, 0.040, 0.043], [0.925, 0.037, 0.039]];
  if (tee) { arm(pick(sleeve.slice(0, 5), [0, 2, 4]).map(([y, a, b]) => [y, a + (y < 1.4 ? 0.004 : 0), b + (y < 1.4 ? 0.004 : 0)]), SLOT.top, 1); arm(pick([[1.33, 0.044, 0.048], [1.22, 0.040, 0.043], [1.14, 0.037, 0.039], [1.07, 0.037, 0.040], [0.98, 0.030, 0.033], [0.905, 0.023, 0.028]], [0, 2, 3, 5]), SLOT.skin, 1); }
  else { arm(pick(sleeve, [0, 2, 4, 6, 9]), SLOT.top, 1); if (hi) arm([[0.930, 0.036, 0.038], [0.922, 0.039, 0.041], [0.893, 0.037, 0.039], [0.890, 0.028, 0.030]], SLOT.top, 0.84); }
  arm(pick([[0.905, 0.021, 0.026], [0.875, 0.021, 0.034, 0.003], [0.840, 0.020, 0.041, 0.006], [0.805, 0.019, 0.040, 0.009], [0.770, 0.016, 0.033, 0.014], [0.742, 0.011, 0.020, 0.018]], [0, 2, 5]), SLOT.skin, 1, hi ? 8 : tiny ? 3 : 4);
  if (hi) for (const s of [-1, 1]) S.tube([[0.872, 0.026, 0.013], [0.845, 0.043, 0.0125], [0.815, 0.051, 0.0105], [0.798, 0.052, 0.006]].map(([y, z, k]) => ({ c: [s * (out(y) - 0.012), y, z], a: k * r, b: k * r, j: [ARM, s, 2] })), 5, SLOT.skin);
}

// An ordinary student backpack: main and front pocket with zips, bottle pockets, straps. It carries no symbol; the visitor's own
// gets a small patch in avatar.js.
function addBag(S, look, q) {
  const hi = q > 0, J = [TORSO, 0, 1], w = look.body === 'woman' ? 0.93 : 1, hood = look.top === 'tshirt' ? 0 : 0.012, z0 = -0.182 - hood;
  const box = (rows, slot, seg, t, x0 = 0, e = 4.5) => S.tube(rows.map(([y, a, b, z, k]) => ({ c: [x0, y, z0 + z], a: a * w, b, e, j: J, t: k || t })), seg, slot);
  const sack = [[1.030, 0.100, 0.045, 0.005, 0.6], [1.045, 0.128, 0.068, 0, 0.66], [1.10, 0.138, 0.078, -0.002], [1.28, 0.138, 0.076, 0], [1.37, 0.130, 0.069, 0.006], [1.415, 0.108, 0.053, 0.015], [1.440, 0.072, 0.032, 0.023], [1.448, 0.040, 0.016, 0.026]];
  const pocket = [[1.074, 0.106, 0.036, -0.068], [1.19, 0.106, 0.036, -0.066], [1.235, 0.094, 0.030, -0.062], [1.252, 0.066, 0.014, -0.058]];
  box(sack.filter((_, i) => hi || [0, 2, 4, 6].includes(i)), SLOT.bag, hi ? 14 : q < 0 ? 4 : 8);
  if (q >= 0) box(hi ? pocket : [pocket[0], pocket[2]], SLOT.bag, hi ? 12 : 8, 0.88);
  if (hi) {
    // outer surface of a part at height y and distance x from the middle, so that zips lie on the cloth
    const face = (rows, x, y) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < y) i++; const t = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), [, a, b, z] = rows[i].map((v, k) => lerp(v, rows[i + 1][k], t)); return z0 + z - b * (1 - Math.min(0.98, Math.abs(x) / a) ** 4.5) ** (1 / 4.5); };
    const zip = (rows, pts) => S.tube(pts.map(([x, y], i) => { const p = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)], dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy); return { c: [x * w, y, face(rows, x, y) - 0.0025], a: 0.0042, b: 0.0030, u: [-dy / l, dx / l, 0], v: [0, 0, 1], j: J, t: 0.38 }; }), 3, SLOT.bag, true);
    const pull = (rows, x, y) => box([[y - 0.030, 0.0048, 0.0022, face(rows, x, y - 0.026) - z0 - 0.004], [y, 0.0034, 0.0022, face(rows, x, y) - z0 - 0.004]], SLOT.white, 4, 0.72, x * w, 2);
    zip(sack, [[-0.108, 1.235], [-0.110, 1.31], [-0.101, 1.365], [-0.076, 1.397], [-0.034, 1.413], [0.034, 1.413], [0.076, 1.397], [0.101, 1.365], [0.110, 1.31], [0.108, 1.235]]); pull(sack, 0.108, 1.262);
    zip(pocket, [[-0.090, 1.172], [-0.084, 1.206], [-0.062, 1.227], [0.062, 1.227], [0.084, 1.206], [0.090, 1.172]]); pull(pocket, -0.074, 1.216);
    for (const s of [-1, 1]) box([[1.056, 0.016, 0.050, 0.002], [1.165, 0.021, 0.054, 0.004]], SLOT.bag, 8, 0.70, s * 0.133 * w, 3);      // bottle pockets
    S.tube([-1, -0.6, 0.6, 1].map((k) => ({ c: [k * 0.034, 1.440 + (Math.abs(k) < 1 ? 0.030 : 0), z0 + 0.024], a: 0.005, b: 0.008, u: [0, 1, 0], v: [0, 0, 1], j: J })), 5, SLOT.bag, false);
  }
  straps(S, look, q);
}
function straps(S, look, q) {
  const hi = q > 0, w = look.body === 'woman' ? 0.93 : 1, hood = look.top === 'tshirt' ? 0 : 0.012;
  const up = hood * 0.6;
  if (q >= 0) for (const s of [-1, 1]) S.tube([[0.088, 1.405, -0.128 - hood], [0.092, 1.462, -0.092], [0.095, 1.490, -0.040], [0.096, 1.486, 0.020], [0.098, 1.440, 0.078], [0.100, 1.360, 0.108], [0.104, 1.260, w < 1 ? 0.118 : 0.110], [0.120, 1.150, 0.086], [0.146, 1.090, 0.020], [0.140, 1.070, -0.090], [0.120, 1.065, -0.140]].filter((_, i) => hi || [0, 3, 5, 7, 10].includes(i)).map(([x, y, z], i, a) => {
    const p = a[Math.max(0, i - 1)], n = a[Math.min(a.length - 1, i + 1)], ty = n[1] - p[1], tz = n[2] - p[2], l = Math.hypot(ty, tz) || 1;
    return { c: [s * x * (w < 1 ? (y > 1.3 ? 0.9 : w) : y < 1.2 ? 1.17 : 1), y + (z > -0.1 && y > 1.4 ? up : 0), z + (z > 0 ? up : 0)], a: y < 1.2 ? 0.012 : 0.021, b: 0.0075, u: [1, 0, 0], v: [0, -tz / l, ty / l], e: 3, j: chestJ(y), t: 0.8 };
  }), hi ? 6 : 3, SLOT.bag);
}
// The visitor's bag: black, with a rolled top held by a strap and buckle, a large front pocket and a reflective strip.
function addRolltop(S, look, q) {
  const hi = q > 0, J = [TORSO, 0, 1], w = look.body === 'woman' ? 0.93 : 1, z0 = -0.182 - (look.top === 'tshirt' ? 0 : 0.012);
  const box = (rows, slot, seg, t, x0 = 0, e = 5) => S.tube(rows.map(([y, a, b, z, k]) => ({ c: [x0, y, z0 + z], a: a * w, b, e, j: J, t: k || t })), seg, slot);
  box([[1.018, 0.116, 0.050, 0.004], [1.030, 0.134, 0.064, 0], [1.10, 0.137, 0.068, -0.002], [1.27, 0.134, 0.064, 0], [1.37, 0.131, 0.050, 0.008], [1.430, 0.146, 0.026, 0.016]].filter((_, i) => hi || i % 2 === 1), SLOT.bag, hi ? 14 : 8);
  box([[1.036, 0.139, 0.069, -0.002], [1.10, 0.1415, 0.0735, -0.003], [1.256, 0.1385, 0.0705, -0.002, 1.05], [1.262, 0.1365, 0.0675, -0.001, 1.9]].filter((_, i) => hi || i % 2 === 0), SLOT.bag, hi ? 14 : 8, 1.05);      // front pocket with its hem
  // rolled top: wider than the bag, ends hanging a little
  const roll = (y0, h, d, z, wide, t) => S.tube((hi ? [-1, -0.94, -0.5, 0.5, 0.94, 1] : [-1, 1]).map((k) => ({ c: [k * wide * w, y0 - Math.abs(k) ** 3 * 0.012, z0 + z], a: h * (hi && Math.abs(k) === 1 ? 0.75 : 1), b: d, u: [0, 1, 0], v: [0, 0, 1], e: 3, j: J, t })), hi ? 8 : 5, SLOT.bag);
  roll(1.452, 0.024, 0.030, 0.006, 0.170, 1.15); if (hi) roll(1.424, 0.011, 0.034, 0.008, 0.160, 0.85);
  if (hi) {
    const band = (pts, wd, t, slot = SLOT.bag, th = 0.0025) => S.tube(pts.map(([y, z], i) => { const p = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)], dy = n[0] - p[0], dz = n[1] - p[1], l = Math.hypot(dy, dz); return { c: [0, y, z0 + z], a: wd, b: th, u: [1, 0, 0], v: [0, -dz / l, dy / l], e: 5, j: J, t }; }), 6, slot);
    band([[1.478, 0.012], [1.474, -0.014], [1.452, -0.027], [1.424, -0.030], [1.396, -0.040], [1.290, -0.0665]], 0.017, 1.9);                 // strap
    band([[1.436, -0.030], [1.400, -0.040]], 0.0225, 3.2, SLOT.bag, 0.006);                                                                      // buckle
    for (const s of [-1, 1]) S.tube([[1.036, -0.066], [1.10, -0.0725], [1.258, -0.069]].map(([y, z]) => ({ c: [s * 0.108 * w, y, z0 + z], a: 0.0014, b: 0.0025, j: J, t: 1.9 })), 3, SLOT.bag, true);      // seams
    band([[1.0755, -0.0745], [1.0805, -0.0748]], 0.0255, 0.62, SLOT.white, 0.0012);                                                           // reflective strip
    S.tube([-1, -0.6, 0.6, 1].map((k) => ({ c: [k * 0.045, 1.462 + (Math.abs(k) < 1 ? 0.028 : 0), z0 + 0.026], a: 0.005, b: 0.010, u: [0, 1, 0], v: [0, 0, 1], j: J, t: 1.3 })), 5, SLOT.bag);
  }
  straps(S, look, q);
}
// Where the logo sits on the front pocket of the visitor's bag.
export const badgeAt = (look) => [0, 1.166, -0.182 - (look.top === 'tshirt' ? 0 : 0.012) - 0.0762];
// Places something that is fixed to the back of a figure; m: matrix of the figure from placed(), P: its pose
const Mb = new T.Matrix4();
export function onBack(target, m, P) {
  target.copy(m).multiply(Mb.makeTranslation(0, P[10], 0)).multiply(Mb.makeRotationY(P[13])).multiply(Mb.makeTranslation(0, 0.98, 0)).multiply(Mb.makeRotationX(P[11])).multiply(Mb.makeTranslation(0, -0.98, 0)); return target;
}
const chestJ = (y) => [TORSO, 0, smooth(0.96, 1.26, y)];

// a bicycle around a rider whose hips are at z = 0; wheels on the ground
export function bicycle(S, q) {
  const J = [FIXED, 0, 0], Z = 0.2, bar = (a, b, w, slot, seg = 3) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), up = Math.abs(d[0]) > l * 0.9, u = up ? [0, 1, 0] : [1, 0, 0], v = up ? [0, 0, 1] : [0, -d[2] / l, d[1] / l]; S.tube([a, b].map((c) => ({ c: [c[0], c[1], c[2] + Z], a: w, b: w, u, v, j: J })), seg, slot, true); };
  const n = q < 0 ? 9 : q > 0 ? 26 : 14;
  for (const zc of [-0.53, 0.53]) S.skin(n + 1, 3, (i, k) => { const t = i / n * Math.PI * 2, h = k / 3 * Math.PI * 2, R = 0.335 + Math.cos(h) * 0.022, c = [0, 0.357 + Math.sin(t) * 0.335, Z + zc + Math.cos(t) * 0.335]; return { p: [Math.sin(h) * 0.018, 0.357 + Math.sin(t) * R, Z + zc + Math.cos(t) * R], o: c, j: J }; }, true, SLOT.dark);
  const crank = [0, 0.30, -0.05], seat = [0, 0.86, -0.23], head = [0, 0.93, 0.36], rear = [0, 0.357, -0.53], front = [0, 0.357, 0.53];
  bar(crank, seat, 0.017, SLOT.bag); bar(crank, head, 0.020, SLOT.bag); bar([0, 0.80, -0.21], head, 0.017, SLOT.bag); bar(rear, crank, 0.012, SLOT.bag); bar(rear, [0, 0.82, -0.215], 0.010, SLOT.bag); bar(front, [0, 1.06, 0.315], 0.014, SLOT.bag);
  bar([-0.27, 1.07, 0.32], [0.27, 1.07, 0.32], 0.012, SLOT.dark);
  if (q > 0) {                                               // mudguards, carrier, lamps, crank, grips
    for (const [zc, t0, t1] of [[-0.53, 0.25, 2.9], [0.53, 0.7, 2.3]]) S.tube([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const t = lerp(t0, t1, k / 8), s = Math.sin(t), c = Math.cos(t); return { c: [0, 0.357 + s * 0.382, Z + zc + c * 0.382], a: 0.030, b: 0.005, u: [1, 0, 0], v: [0, s, c], j: J }; }), 6, SLOT.bag);
    for (const s of [-1, 1]) { bar([s * 0.055, 0.785, -0.74], [s * 0.055, 0.785, -0.30], 0.007, SLOT.dark); bar([s * 0.055, 0.785, -0.66], [s * 0.03, 0.357, -0.53], 0.006, SLOT.dark); bar([s * 0.18, 1.07, 0.32], [s * 0.285, 1.07, 0.32], 0.019, SLOT.shoe, 6); }
    for (const z of [-0.70, -0.52, -0.34]) bar([-0.06, 0.787, z], [0.06, 0.787, z], 0.006, SLOT.dark);
    S.ball([0, 0.965, 0.385 + Z], 0.034, 0.034, 0.028, 8, 4, SLOT.white, J); S.ball([0, 0.765, -0.745 + Z], 0.034, 0.020, 0.012, 6, 4, SLOT.hair, J);
    S.tube([-0.045, -0.035].map((x) => ({ c: [x, 0.30, -0.05 + Z], a: 0.085, b: 0.085, u: [0, 1, 0], v: [0, 0, 1], j: J })), 14, SLOT.dark);
  }
  if (q >= 0) S.tube([[-0.36, 0.07, 0.012], [-0.27, 0.075, 0.022], [-0.12, 0.022, 0.016]].map(([z, a, b]) => ({ c: [0, 0.885, z + Z], a, b, u: [1, 0, 0], v: [0, 1, 0], j: J })), 6, SLOT.dark);
}
// quality 1: the visitor's own bicycle
export function bike(quality) { const S = new Shape(); bicycle(S, quality); return S.build(); }
export const RIDER = { y: 0.30, z: 0.15, r: 0.165, hy: 1.10, hz: 0.50, sit: 0.985, lean: 0.36 };

// quality 1: seen from a few steps away; 0: passers-by and shadows. extra(S): more parts, such as a bicycle
export function figure(look, quality = 1, extra) {
  const S = new Shape(); addBody(S, look, quality); addHead(S, look, quality); if (look.bag === 'backpack') addBag(S, look, quality); if (look.bag === 'rolltop') addRolltop(S, look, quality); if (extra) extra(S, quality);
  return S.build();
}

// ---- movement --------------------------------------------------------------------------
// Joint angles over one full stride (two steps), in degrees, starting when the heel touches the ground.
const curve = (keys) => {                                  // smooth periodic curve through [share of the stride, value]
  const N = 64, out = new Float32Array(N + 1), n = keys.length, at = (i) => { const k = ((i % n) + n) % n; return [keys[k][0] + Math.floor(i / n), keys[k][1]]; };
  for (let s = 0; s <= N; s++) { let x = s / N, i = 0; if (x < keys[0][0]) x += 1; while (at(i + 1)[0] <= x) i++; const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), h = c[0] - b[0], t = (x - b[0]) / h, m0 = (c[1] - a[1]) / (c[0] - a[0]) * h, m1 = (d[1] - b[1]) / (d[0] - b[0]) * h, t2 = t * t, t3 = t2 * t; out[s] = ((2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m1) * Math.PI / 180; }
  return (p) => { p = (p - Math.floor(p)) * N; const i = Math.floor(p); return out[i] + (out[i + 1] - out[i]) * (p - i); };
};
const WALK = { hip: curve([[0, 27], [0.12, 22], [0.3, 6], [0.5, -11], [0.62, -3], [0.75, 20], [0.87, 30]]), knee: curve([[0, 4], [0.13, 17], [0.28, 11], [0.4, 6], [0.52, 16], [0.63, 42], [0.73, 60], [0.86, 32], [0.96, 4]]), ankle: curve([[0, 1], [0.07, -6], [0.25, 4], [0.45, 10], [0.55, 0], [0.63, -17], [0.75, -2], [0.88, 2]]) };
const RUN = { hip: curve([[0, 38], [0.12, 28], [0.25, 5], [0.38, -13], [0.5, -4], [0.65, 32], [0.8, 52], [0.92, 45]]), knee: curve([[0, 18], [0.13, 40], [0.25, 30], [0.37, 16], [0.5, 50], [0.65, 98], [0.78, 80], [0.92, 24]]), ankle: curve([[0, 6], [0.13, 20], [0.25, 10], [0.38, -20], [0.5, -14], [0.7, 0], [0.9, 6]]) };
const TAU = Math.PI * 2;
export const newPose = () => new Float32Array(20);          // 16 values for the shader, sideways shift, tilt, then the waving arm: raised to the side, forearm

function legs(P, ph, amp, run) {
  let low = 9;
  for (let s = 0; s < 2; s++) {
    const p = ph + s * 0.5, h = lerp(WALK.hip(p), RUN.hip(p), run) * amp, k = lerp(WALK.knee(p), RUN.knee(p), run) * (0.25 + 0.75 * amp), a = lerp(WALK.ankle(p), RUN.ankle(p), run) * amp;
    P[s] = h; P[2 + s] = k; P[4 + s] = a;
    const y = HIP - (HIP - KNEE) * Math.cos(h) - (KNEE - ANKLE) * Math.cos(h - k), f = h - k + a, c = Math.cos(f), q = Math.sin(f);
    low = Math.min(low, y - ANKLE * c - 0.075 * q, y - ANKLE * c + 0.125 * q);
  }
  return low;                                               // height of the lowest point of both feet
}
// length of one stride, so that the foot on the ground stays where it is
const strideOf = (amp, run) => {
  const P = newPose(), N = 60, foot = (ph, s, toe) => { legs(P, ph, amp, run); const h = P[s], g = h - P[2 + s], f = g + P[4 + s], e = toe ? 0.11 : -0.06; return [(HIP - KNEE) * Math.sin(h) + (KNEE - ANKLE) * Math.sin(g) + ANKLE * Math.sin(f) + e * Math.cos(f), -(HIP - KNEE) * Math.cos(h) - (KNEE - ANKLE) * Math.cos(g) - ANKLE * Math.cos(f) + e * Math.sin(f)]; };
  let sum = 0, n = 0;
  for (let i = 0; i < N; i++) {                                                  // speed of the point that touches the ground, seen from the hips
    let best = null; for (const s of [0, 1]) for (const toe of [0, 1]) { const q = foot(i / N, s, toe); if (!best || q[1] < best[0]) best = [q[1], s, toe]; }
    const d = (foot(i / N - 0.004, best[1], best[2])[0] - foot(i / N + 0.004, best[1], best[2])[0]) / 0.008; if (d > 0) { sum += d; n++; }
  }
  return sum / n;
};
const MEAN = [0.4, 0.7, 1, 1.3].map((a) => { const P = newPose(); let s = 0; for (let i = 0; i < 30; i++) s += legs(P, i / 30, a, 1); return s / 30; });      // running: the hips do not follow every bend of the legs
const WS = [0.4, 0.7, 1, 1.3].map((a) => strideOf(a, 0)), RS = [0.4, 0.7, 1, 1.3].map((a) => strideOf(a, 1));
const strideAt = (amp, run) => { const k = Math.max(0, Math.min(2.999, (amp - 0.4) / 0.3)), i = Math.floor(k), t = k - i; return lerp(lerp(WS[i], WS[i + 1], t), lerp(RS[i], RS[i + 1], t), run); };

// One figure's state of movement. go(dt, speed, time) moves it on and fills the pose.
export function createGait(phase = 0) {
  const P = newPose(), g = { P, ph: phase, amp: 0, run: 0, lean: 0, turn: 0, look: 0, up: 0, go };
  function go(dt, v, time, { turn = 0, look = 0, up = 0 } = {}) {
    const k = dt ? Math.min(1, dt * 7) : 1, still = v < 0.12;
    g.run += (smooth(2.1, 3.7, v) - g.run) * k; g.amp += ((still ? 0 : Math.min(1.25, 0.62 + v * (0.35 - 0.23 * g.run))) - g.amp) * k;
    g.lean += (v * 0.012 + g.run * 0.09 - g.lean) * k * 0.7; g.turn += (Math.max(-1, Math.min(1, turn)) - g.turn) * k * 0.6; g.look += (look - g.look) * k * 0.5; g.up += (up - g.up) * k * 0.5;
    const amp = g.amp, run = g.run, on = Math.min(1, amp * 1.6);
    g.ph += dt * Math.min(lerp(1.5, 1.62, g.run), v / Math.max(0.5, strideAt(Math.max(0.4, amp), run)));
    const low = legs(P, g.ph, amp, run), c = Math.cos(g.ph * TAU), idle = 1 - on, breath = Math.sin(time * 1.7 + phase * 9);
    const swing = lerp(0.36, 0.62, run) * amp, bend = lerp(0.16 + 0.10 * on, 1.42, run);
    const fa = Math.cos((g.ph + 0.5 - 0.95) * TAU), fb = Math.cos((g.ph - 0.95) * TAU);      // each arm goes with the opposite leg
    P[6] = swing * fa * (fa > 0 ? 0.85 : 1) + run * -0.12 + idle * breath * 0.012; P[7] = swing * fb * (fb > 0 ? 0.85 : 1) + run * -0.12 + idle * breath * 0.012;
    P[8] = bend + (0.16 + 0.1 * run) * amp * fa; P[9] = bend + (0.16 + 0.1 * run) * amp * fb;
    const hop = run * 0.035 * Math.max(0, Math.sin(g.ph * TAU * 2 - 1.9));
    const k3 = Math.max(0, Math.min(2.999, (amp - 0.4) / 0.3)), i3 = Math.floor(k3); P[10] = -lerp(low, lerp(MEAN[i3], MEAN[i3 + 1], k3 - i3), run * 0.45) + hop; P[11] = g.lean + idle * breath * 0.006;
    const tw = Math.cos((g.ph - 0.97) * TAU);
    P[12] = lerp(0.07, 0.12, run) * amp * tw; P[13] = -lerp(0.08, 0.20, run) * amp * tw + g.turn * 0.10;
    P[14] = g.look + idle * Math.sin(time * 0.43 + phase * 5) * 0.10 - P[13] * 0.8; P[15] = P[11] * 0.85 + g.up;
    P[16] = -Math.sin((g.ph + 0.02) * TAU) * 0.018 * amp * (1 - 0.5 * run) + idle * Math.sin(time * 0.6 + phase * 3) * 0.006;   // weight over the standing leg
    P[17] = -g.turn * 0.07 * Math.min(1, v / 3);                                                                              // leans into a turn
    return P;
  }
  return g;
}

// Raises the right arm and waves; t: seconds since the start. Goes on top of any walking pose.
export const WAVE = 2.8;
export function wave(P, t) {
  const k = t < 0 || t > WAVE ? 0 : smooth(0, 0.45, t) * smooth(WAVE, WAVE - 0.5, t);
  P[18] = 1.15 * k; P[19] = k * (1.55 + 0.42 * Math.sin((t - 0.4) * 9.5)); if (!k) return;
  P[6] += (0.25 - P[6]) * k; P[8] += (0.12 - P[8]) * k; P[13] *= 1 - k * 0.6;
}

// Sitting on a bicycle whose crank is at (y, z) with radius r, hands at (hy, hz); turn: angle of the crank
export function ridePose(P, turn, { y, z, r, hy, hz, sit, lean }) {
  const A = HIP - KNEE, B = KNEE - ANKLE, U = SHOULDER - ELBOW, F = ELBOW - 0.83, up = sit - HIP, ik = (dy, dz, a, b) => { const d = Math.min(a + b - 0.002, Math.hypot(dy, dz)), bend = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b)), off = Math.acos((a * a + d * d - b * b) / (2 * a * d)); return [Math.atan2(dz, dy), bend, off]; };
  for (let s = 0; s < 2; s++) {
    const t = turn + s * Math.PI, [dir, bend, off] = ik(sit - (y + Math.cos(t) * r + 0.10), z + Math.sin(t) * r - 0.06, A, B);
    P[s] = dir + off; P[2 + s] = bend; P[4 + s] = -(P[s] - bend) - 0.12 + 0.12 * Math.sin(t);
    const L = SHOULDER - 0.98, sy = 0.98 + up + L * Math.cos(lean), sz = L * Math.sin(lean), [d2, b2, o2] = ik(sy - hy, hz - sz, U, F);
    P[6 + s] = d2 - o2 + lean; P[8 + s] = b2;
  }
  P[10] = up; P[11] = lean; P[12] = P[13] = 0; P[14] = 0; P[15] = lean * 0.9; P[16] = 0; P[17] = 0;
  return P;
}

// Sitting on something of the given height, feet on the ground, hands beside the hips. Goes on top of a standing pose.
export function sitPose(P, height) {
  const look = P[14], breath = P[11];
  ridePose(P, 0, { y: -0.015, z: 0.52, r: 0, hy: height + 0.09, hz: 0.10, sit: height + 0.10, lean: 0.08 });
  P[4] += 0.12; P[5] += 0.12; P[11] += breath; P[14] = look; P[15] = P[11] * 0.85; P[18] = P[19] = 0;
}

// ---- drawing ---------------------------------------------------------------------------
const VS = /* glsl */`
attribute vec3 aJ,aM;attribute vec4 iP0,iP1,iP2,iP3;attribute vec4 iC0,iC1;
varying vec3 vP,vN,vC;varying float vA;uniform vec3 uSun;
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c+p.z*s,p.z*c-p.y*s);}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
void tilt(inout vec3 p,inout vec3 n,vec2 o,float a){p.xy=rot(p.xy-o,a)+o;n.xy=rot(n.xy,a);}
void bend(inout vec3 p,inout vec3 n,float y,float a){p.y-=y;p=rx(p,a);p.y+=y;n=rx(n,a);}
vec3 rgb(float h){return vec3(floor(h/65536.),mod(floor(h/256.),256.),mod(h,256.))/255.;}
void main(){
  vec3 p=position,n=normal;float k=aJ.x,z=aJ.z;bool a=aJ.y<0.;
  if(k<3.5){
    float w=1.;
    if(k>0.5&&k<1.5){                              // leg: ankle, knee, hip
      bend(p,n,${ANKLE},(a?iP1.x:iP1.y)*clamp(z-2.,0.,1.));bend(p,n,${KNEE.toFixed(2)},-(a?iP0.z:iP0.w)*clamp(z-1.,0.,1.));bend(p,n,${HIP},(a?iP0.x:iP0.y)*min(z,1.));
      w=0.;
    }else if(k>1.5&&k<2.5){bend(p,n,${ELBOW},(a?iP2.x:iP2.y)*clamp(z-1.,0.,1.));if(a&&iC0.w>0.)tilt(p,n,vec2(-0.205,${ELBOW}),-iC1.w*clamp(z-1.,0.,1.));bend(p,n,${SHOULDER},a?iP1.z:iP1.w);if(a&&iC0.w>0.)tilt(p,n,vec2(-0.170,${SHOULDER}),-iC0.w);}
    else if(k>2.5){vec3 o=vec3(0.,1.53,-0.004);p-=o;p=ry(rx(p,iP3.w*z),iP3.z*z);n=ry(rx(n,iP3.w*z),iP3.z*z);p+=o;}
    else w=z;
    if(w>0.)bend(p,n,0.98,-iP2.w*w);
    float t=mix(iP3.x,iP3.y,w);p=ry(p,t);n=ry(n,t);p.y+=iP2.z;
  }
  vec4 q=WMAT*vec4(p,1.);
#ifdef FLAT
  q.xyz-=uSun*(max(q.y,0.)/uSun.y);q.y=0.03;
#endif
  float s=aM.x;
  vC=(s<0.5?rgb(iC0.x):s<1.5?rgb(iC0.y):s<2.5?rgb(iC0.z):s<3.5?rgb(iC1.x):s<4.5?rgb(iC1.y):s<5.5?rgb(iC1.z):s<6.5?vec3(0.95,0.95,0.93):vec3(0.09,0.08,0.09))*aM.y;
  vA=aM.z;vP=q.xyz;vN=normalize(mat3(WMAT)*n);gl_Position=projectionMatrix*viewMatrix*q;
}`;
const FS = /* glsl */`
uniform float uFade,uLit;varying vec3 vP,vN,vC;varying float vA;
#ifdef FLAT
uniform vec3 uPlane;uniform vec2 uRes;
#endif
void main(){
  if(uFade<0.99&&h1(floor(gl_FragCoord.xy))>uFade)discard;
#ifdef FLAT
  gl_FragColor=vec4(vec3(mix(1.,0.36,shadow(vP,vec3(0.,1.,0.))*smoothstep(160.,60.,distance(vP,uCam)))),1.);
  vec2 q=gl_FragCoord.xy/uRes*2.-1.;gl_FragDepth=dot(uPlane,vec3(q,1.))*0.5+0.5;    // the ground's own depth: overlapping limbs do not darken twice
#else
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  gl_FragColor=vec4(fin(shade(lin(vC),n,shadow(vP,n),vA)+lin(vC)*uLit*(0.25+0.75*max(dot(n,normalize(uCam-vP+vec3(0.,1.2,0.))),0.)),vP),1.);
#endif
}`;

// Up to n figures of one shape in one draw call (flat: their shadows on the ground). Fill with begin, put, end.
// lit: extra light from the camera's side, for looking at a figure up close
export function crowd(geo, n, flat, fade = { value: 1 }, lit = { value: 0 }) {
  const uni = { uFade: fade, uLit: lit }, g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
  if (flat) { uni.uPlane = { value: new T.Vector3() }; uni.uRes = { value: new T.Vector2() }; }
  const m = new T.InstancedMesh(g, material({ name: flat ? 'people-shadow' : 'people', vs: VS, fs: FS, uniforms: uni, defines: flat ? { FLAT: 1 } : {}, side: T.DoubleSide, transparent: !!flat }), n);
  const A = {}; for (const [k, s] of [['iP0', 4], ['iP1', 4], ['iP2', 4], ['iP3', 4], ['iC0', 4], ['iC1', 4]]) { A[k] = new T.InstancedBufferAttribute(new Float32Array(n * s), s); A[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, A[k]); }
  m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.userData.noShadow = m.userData.noEnv = true; m.count = 0;
  if (flat) {
    const f = m.material, pl = new T.Vector4(), im = new T.Matrix4(); f.blending = T.CustomBlending; f.blendSrc = T.ZeroFactor; f.blendDst = T.SrcColorFactor; f.depthFunc = T.LessDepth; m.renderOrder = -3;
    m.onBeforeRender = (r, sc, cam) => {              // the plane y = 0.03 in screen space: depth = ax + by + c
      pl.set(0, 1, 0, -0.03).applyMatrix4(im.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert().transpose());
      uni.uPlane.value.set(-pl.x / pl.z, -pl.y / pl.z, -pl.w / pl.z); r.getCurrentViewport(pl); uni.uRes.value.set(pl.z, pl.w);
    };
  }
  return {
    mesh: m, begin() { m.count = 0; },
    put(matrix, P, C) {
      const i = m.count++; matrix.toArray(m.instanceMatrix.array, i * 16);
      for (let k = 0; k < 4; k++) { A.iP0.array[i * 4 + k] = P[k]; A.iP1.array[i * 4 + k] = P[4 + k]; A.iP2.array[i * 4 + k] = P[8 + k]; A.iP3.array[i * 4 + k] = P[12 + k]; }
      for (let k = 0; k < 3; k++) { A.iC0.array[i * 4 + k] = C[k]; A.iC1.array[i * 4 + k] = C[3 + k]; } A.iC0.array[i * 4 + 3] = P[18]; A.iC1.array[i * 4 + 3] = P[19];
    },
    end() { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; for (const k in A) A[k].needsUpdate = true; },
    shape(geo2) { for (const k in geo2.attributes) g.setAttribute(k, geo2.attributes[k]); g.setIndex(geo2.index); },
  };
}
const o = new T.Object3D(), side = new T.Vector3();
// where a figure stands: position, heading (0 = +z), size, with the sideways shift and tilt of its pose
export function placed(x, z, h, scale, P) { o.position.set(x + Math.cos(h) * P[16], 0, z - Math.sin(h) * P[16]); o.rotation.order = 'YXZ'; o.rotation.set(0, h, P[17]); o.scale.setScalar(scale); o.updateMatrix(); return o.matrix; }
