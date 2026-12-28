// Everything that stands on the forecourt and along the street: concrete seats, bikes, lamp
// masts, the station-style clock, the bus shelter, signs, signals, parked cars, hedges, flags
// and the old stone wall. Positions come from OpenStreetMap, the aerial photo and measured
// street-level references; posters and sign contents are invented and neutral.
import * as T from 'three';
import { Builder, hex, shadeCol, rng } from '../../engine/geom.js';
import { solidMaterial, decalMaterial, paneMaterial } from '../../engine/shade.js';
import { paint } from '../../engine/tex.js';
import { toWorld } from './building.js';

const STEEL = hex('#70777b'), DARK = hex('#26292c'), CONC = hex('#e4e3de'), GALV = hex('#8f979a');

// ---- sign/poster atlas (512 x 512) ----------------------------------------------------
function atlas() {
  return paint(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512);
    // clock face, 10:56 like the morning light of the scene
    c.fillStyle = '#f4f3ee'; c.beginPath(); c.arc(128, 128, 122, 0, 6.3); c.fill();
    c.strokeStyle = '#16181a'; c.lineWidth = 9; c.beginPath(); c.arc(128, 128, 118, 0, 6.3); c.stroke();
    for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, l = i % 5 ? 8 : 24; c.lineWidth = i % 5 ? 2.5 : 7; c.beginPath(); c.moveTo(128 + Math.sin(a) * 106, 128 - Math.cos(a) * 106); c.lineTo(128 + Math.sin(a) * (106 - l), 128 - Math.cos(a) * (106 - l)); c.stroke(); }
    const hand = (a, len, w) => { c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.moveTo(128 - Math.sin(a) * 16, 128 + Math.cos(a) * 16); c.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); c.stroke(); };
    hand((10 + 56 / 60) / 12 * 6.2832, 62, 11); hand(56 / 60 * 6.2832, 96, 7);
    // poster A: warm, abstract
    let g = c.createLinearGradient(256, 0, 256, 160); g.addColorStop(0, '#f6ecd2'); g.addColorStop(1, '#f1d7c4'); c.fillStyle = g; c.fillRect(256, 0, 128, 160);
    c.fillStyle = '#e9a7a0'; c.beginPath(); c.arc(320, 70, 34, 0, 6.3); c.fill(); c.fillStyle = '#d98a6a'; c.beginPath(); c.arc(320, 70, 16, 0, 6.3); c.fill(); c.fillStyle = '#8a5a4a'; c.fillRect(280, 20, 80, 8); c.fillRect(276, 124, 88, 7); c.fillRect(290, 138, 60, 5);
    c.strokeStyle = '#30343a'; c.lineWidth = 6; c.strokeRect(259, 3, 122, 154);
    // poster B: cool, abstract
    g = c.createLinearGradient(384, 0, 512, 160); g.addColorStop(0, '#1f6f78'); g.addColorStop(1, '#8fd0c4'); c.fillStyle = g; c.fillRect(384, 0, 128, 160);
    c.fillStyle = '#eaf6f2'; c.fillRect(400, 22, 60, 60); c.fillStyle = '#143f46'; c.fillRect(400, 100, 96, 9); c.fillRect(400, 118, 70, 7);
    c.strokeStyle = '#30343a'; c.lineWidth = 6; c.strokeRect(387, 3, 122, 154);
    // poster C: red panel on the shelter end
    g = c.createLinearGradient(256, 288, 256, 448); g.addColorStop(0, '#7b4a42'); g.addColorStop(1, '#5a3531'); c.fillStyle = g; c.fillRect(256, 288, 128, 160);
    c.fillStyle = '#c9a99a'; c.fillRect(276, 312, 88, 60); c.fillStyle = '#e2cfc4'; c.fillRect(276, 392, 70, 8); c.fillRect(276, 408, 50, 6); c.strokeStyle = '#30343a'; c.lineWidth = 6; c.strokeRect(259, 291, 122, 154);
    // bus stop sign (standard German "H")
    c.fillStyle = '#f5d800'; c.beginPath(); c.arc(304, 208, 46, 0, 6.3); c.fill(); c.strokeStyle = '#0b7a3b'; c.lineWidth = 9; c.beginPath(); c.arc(304, 208, 40, 0, 6.3); c.stroke();
    c.fillStyle = '#0b7a3b'; c.font = '700 58px system-ui,Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 304, 211);
    // blue round sign: pass on the right
    c.fillStyle = '#1d5fb4'; c.beginPath(); c.arc(400, 208, 46, 0, 6.3); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(400, 208, 43, 0, 6.3); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(384, 190); c.lineTo(416, 226); c.stroke(); c.beginPath(); c.moveTo(416, 226); c.lineTo(416, 204); c.moveTo(416, 226); c.lineTo(394, 226); c.stroke();
    // grey back of a round sign
    c.fillStyle = '#9aa0a3'; c.beginPath(); c.arc(480, 208, 30, 0, 6.3); c.fill();
    // blue street name plate (no legible name)
    c.fillStyle = '#1b4fa0'; c.fillRect(0, 264, 250, 40); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(4, 268, 242, 32); c.fillStyle = '#fff'; c.fillRect(22, 280, 150, 8); c.fillRect(182, 280, 40, 8);
    // timetable / info sheet
    c.fillStyle = '#f2f2ee'; c.fillRect(0, 320, 120, 170); c.fillStyle = '#2b5fa8'; c.fillRect(0, 320, 120, 26); c.fillStyle = '#888'; for (let i = 0; i < 9; i++) c.fillRect(10, 358 + i * 14, 60 + (i * 37 % 40), 5);
    // flat white, for plain parts drawn with the same material
    c.fillStyle = '#fff'; c.fillRect(140, 330, 80, 80);
    // lettering over the entrance of the Studentenhaus
    c.fillStyle = '#4a5156'; c.font = '700 40px system-ui,Arial,sans-serif'; c.save(); c.translate(386, 482); c.scale(Math.min(1, 240 / c.measureText('STUDENTENHAUS').width), 1); c.fillText('STUDENTENHAUS', 0, 0); c.restore();
  }, { aniso: 4 });
}
const UVR = (x, y, w, h) => { const u0 = x / 512, u1 = (x + w) / 512, v0 = 1 - (y + h) / 512, v1 = 1 - y / 512; return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; };

// ---- pieces ---------------------------------------------------------------------------
// three-armed faceted concrete seat, wider at the top than at the foot
function seat(B, x, z, rot, k = 1) {
  const arms = [1.72, 1.38, 1.18], top = [], bot = [];
  for (let a = 0; a < 3; a++) {
    const th = rot + a * 2.0944, L = arms[a] * k, w = 0.46 * k, c = Math.cos(th), s = Math.sin(th);
    top.push([c * L * 0.9 + s * w, s * L * 0.9 - c * w], [c * L + s * w * 0.45, s * L - c * w * 0.45], [c * L - s * w * 0.45, s * L + c * w * 0.45], [c * L * 0.9 - s * w, s * L * 0.9 + c * w]);
    const tn = th + 1.0472; top.push([Math.cos(tn) * 0.58 * k, Math.sin(tn) * 0.58 * k]);
  }
  for (const p of top) bot.push([p[0] * 0.74, p[1] * 0.74]);
  const yT = 0.47, yB = 0.0, n = top.length, cT = CONC, cS = shadeCol(CONC, 0.93);
  for (let i = 0; i < n; i++) {
    const a = top[i], b = top[(i + 1) % n], c = bot[(i + 1) % n], d = bot[i];
    B.tri([x, yT, z], [x + b[0], yT, z + b[1]], [x + a[0], yT, z + a[1]], cT);
    B.quad([x + d[0], yB, z + d[1]], [x + a[0], yT, z + a[1]], [x + b[0], yT, z + b[1]], [x + c[0], yB, z + c[1]], [cS[0], cS[1], cS[2], 0.8]);
  }
}

function wheel(B, c, ax, r, tube, col, seg = 14) {
  // ring around centre c in the vertical plane containing direction ax (unit, horizontal)
  let p = null;
  for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, q = [c[0] + ax[0] * Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + ax[1] * Math.cos(a) * r]; if (p) B.tube(p, q, tube, tube, 3, col); p = q; }
}
function bike(B, x, z, heading, lean, col, rnd) {
  const m = new T.Matrix4().makeTranslation(x, 0, z).multiply(new T.Matrix4().makeRotationY(heading)).multiply(new T.Matrix4().makeRotationX(lean));
  const prev = B.m; B.xf(m);
  const tyre = hex('#1d1e20'), R = 0.335, fr = 0.019;
  wheel(B, [0, R, 0.52], [0, 1], R, 0.015, tyre); wheel(B, [0, R, -0.52], [0, 1], R, 0.015, tyre);
  wheel(B, [0, R, 0.52], [0, 1], R * 0.93, 0.008, GALV, 10); wheel(B, [0, R, -0.52], [0, 1], R * 0.93, 0.008, GALV, 10);
  const bb = [0, 0.29, 0.06], st = [0, 0.86, 0.2], hd = [0, 0.9, -0.36], ra = [0, R, 0.52], fa = [0, R, -0.52];
  B.tube(bb, st, fr, fr, 4, col).tube(bb, hd, fr * 1.1, fr * 1.1, 4, col).tube(st, hd, fr, fr, 4, col).tube(st, ra, fr * 0.7, fr * 0.7, 3, col).tube(bb, ra, fr * 0.7, fr * 0.7, 3, col).tube([0, 1.0, -0.34], fa, fr * 0.8, fr * 0.8, 3, GALV);
  B.tube([0, 0.86, 0.2], [0, 0.98, 0.24], fr * 0.7, fr * 0.7, 3, GALV);
  B.box(0, 1.0, 0.24, 0.13, 0.05, 0.26, hex('#17181a'));                 // saddle
  B.tube([-0.27, 1.03, -0.33], [0.27, 1.03, -0.33], 0.012, 0.012, 3, hex('#17181a'));  // handlebar
  if (rnd > 0.55) B.box(0, 0.72, 0.6, 0.3, 0.02, 0.34, hex('#2a2b2d'));    // rack
  if (rnd > 0.8) B.box(0, 0.84, 0.6, 0.3, 0.22, 0.3, hex('#7a2a25'));       // crate / bag
  B.xf(prev);
}

function mast(B, x, z, h, dirx, dirz) {            // slim conical mast with a flat LED head on a short arm
  B.cyl(x, 0, z, h, 0.085, 0.045, 8, GALV, 0, shadeCol(GALV, 1.05));
  B.cyl(x, 0, z, 0.9, 0.105, 0.1, 8, shadeCol(GALV, 0.8), 2);
  const ry = Math.atan2(-dirz, dirx);
  B.box(x + dirx * 0.36, h + 0.02, z + dirz * 0.36, 0.86, 0.07, 0.24, hex('#9ba2a5'), ry);
  B.box(x + dirx * 0.46, h - 0.025, z + dirz * 0.46, 0.5, 0.02, 0.18, hex('#e9ecec'), ry);
}
function stele(B, x, z) {                           // dark light stele with a pale light band
  B.box(x, 1.75, z, 0.15, 3.5, 0.15, hex('#2f3a36')); B.box(x, 3.65, z, 0.15, 0.3, 0.15, hex('#e9ebe6'));
}
function signalPole(B, x, z, h, facing, heads = 1) {
  B.cyl(x, 0, z, h, 0.06, 0.055, 6, hex('#3d7250'), 2);
  for (let i = 0; i < heads; i++) {
    const a = facing + i * 1.5708, dx = Math.sin(a), dz = -Math.cos(a), y = 2.7 + (i ? 0.0 : 0), ry = -a;
    B.box(x + dx * 0.2, y, z + dz * 0.2, 0.26, 0.82, 0.22, hex('#1c1e1f'), ry);
    B.box(x + dx * 0.315, y + 0.26, z + dz * 0.315, 0.14, 0.14, 0.02, hex('#b22a22'), ry);
    B.box(x + dx * 0.315, y, z + dz * 0.315, 0.14, 0.14, 0.02, hex('#3a3122'), ry);
    B.box(x + dx * 0.315, y - 0.26, z + dz * 0.315, 0.14, 0.14, 0.02, hex('#1f3a2a'), ry);
  }
}
function streetLamp(B, x, z, h, n) {              // tall mast with a crown of n short upturned arms and small heads
  const c = hex('#6f8a7c');
  B.cyl(x, 0, z, h, 0.12, 0.055, 8, c, 0);
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + 0.3, dx = Math.cos(a), dz = Math.sin(a);
    B.tube([x, h - 0.05, z], [x + dx * 0.8, h + 0.42, z + dz * 0.8], 0.03, 0.025, 4, c);
    B.box(x + dx * 1.08, h + 0.46, z + dz * 1.08, 0.62, 0.07, 0.26, hex('#b4bcb9'), -a); }
}
function car(B, x, z, heading, col, van) {
  const m = new T.Matrix4().makeTranslation(x, 0, z).multiply(new T.Matrix4().makeRotationY(heading)); const prev = B.m; B.xf(m);
  const L = van ? 5.6 : 4.35, W = 1.8, glass = hex('#43525c'), dark = hex('#151617');
  // side profile (z along the car, y up), front at -z
  const body = van ? [[-2.8, 0.3], [-2.8, 0.95], [-2.45, 1.45], [-1.5, 2.25], [2.75, 2.3], [2.8, 0.3]]
    : [[-2.17, 0.32], [-2.17, 0.62], [-1.95, 0.80], [-1.05, 0.90], [-0.45, 0.93], [0.25, 0.93], [1.55, 0.96], [2.1, 0.92], [2.17, 0.6], [2.17, 0.32]];
  const roof = van ? null : [[-0.95, 0.9], [-0.35, 1.40], [0.85, 1.43], [1.75, 0.95]];
  for (let i = 0; i + 1 < body.length; i++) { const a = body[i], b = body[i + 1]; B.quad([-W / 2, a[1], a[0]], [-W / 2, b[1], b[0]], [W / 2, b[1], b[0]], [W / 2, a[1], a[0]], col);
    for (const sx of [-1, 1]) B.quad2([sx * W / 2, 0.3, a[0]], [sx * W / 2, a[1], a[0]], [sx * W / 2, b[1], b[0]], [sx * W / 2, 0.3, b[0]], col); }
  if (roof) { const w1 = W / 2 - 0.16;
    for (let i = 0; i + 1 < roof.length; i++) { const a = roof[i], b = roof[i + 1], wa = i === 0 ? W / 2 - 0.04 : w1, wb = i === roof.length - 2 ? W / 2 - 0.04 : w1, c = i === 1 ? col : glass;
      B.quad2([-wa, a[1], a[0]], [-wb, b[1], b[0]], [wb, b[1], b[0]], [wa, a[1], a[0]], c);
      for (const sx of [-1, 1]) B.quad2([sx * (W / 2 - 0.03), 0.9, a[0]], [sx * wa, a[1], a[0]], [sx * wb, b[1], b[0]], [sx * (W / 2 - 0.03), 0.92, b[0]], glass); }
  } else { for (const sx of [-1, 1]) B.box(sx * (W / 2 + 0.005), 1.7, -1.7, 0.01, 0.6, 1.1, glass); B.box(0, 1.72, -2.42, W * 0.86, 0.62, 0.02, glass, 0); }
  for (const sx of [-1, 1]) for (const wz of [-L * 0.31, L * 0.3]) { B.xf(m.clone().multiply(new T.Matrix4().makeTranslation(sx * (W / 2 - 0.12), 0.33, wz)).multiply(new T.Matrix4().makeRotationZ(Math.PI / 2))); B.cyl(0, -0.11, 0, 0.11, 0.33, 0.33, 12, dark, 3, dark); }
  B.xf(m);
  for (const sx of [-1, 1]) { B.box(sx * W * 0.36, 0.64, -L / 2 - 0.005, 0.36, 0.13, 0.03, hex('#e9e9e2')); B.box(sx * W * 0.38, 0.72, L / 2 + 0.005, 0.26, 0.16, 0.03, hex('#7a1a17')); }
  if (roof) for (const sx of [-1, 1]) for (const [pz, w] of [[0.28, 0.09], [1.3, 0.16]]) B.box(sx * (W / 2 - 0.09), 1.16, pz, 0.06, 0.5, w, col); B.box(0, 0.4, 0, W - 0.02, 0.2, L - 0.1, dark);
  B.xf(prev);
}

export function buildFurniture(data) {
  const group = new T.Group(); group.name = 'furniture';
  const B = new Builder(), S = new Builder(), P = new Builder(), r = rng(4242);
  const blobs = [];                       // contact shadows [x,z,rx,rz,rot,k]

  // seats (positions from OpenStreetMap, confirmed in the aerial photo)
  const seats = [[139.7, 99.2, 0.5], [149.2, 102.4, 2.1], [152.2, 106.2, 0.2], [157.2, 105.1, 1.2], [142.3, 108.3, 1.7], [146.0, 108.6, 0.9], [135.5, 114.1, 2.6], [143.7, 113.8, 0.3], [139.3, 116.4, 1.4]];
  for (const [x, z, rot] of seats) { seat(B, x, z, rot); blobs.push([x, z, 1.9, 1.9, 0, 0.5]); }

  // bikes: two at the corner column, a cluster at the next column, a long row along the north glazing
  const bikeCols = ['#b9bbb9', '#23262a', '#6e2320', '#2a3a55', '#2f4a3a', '#c9c6bf', '#1c1d1f', '#3a3d42', '#1f2226', '#54585e'].map(h => hex(h));
  const addBike = (u, v, headingLocal, lean) => { const [x, z] = toWorld(u, v), h = headingLocal - 0.0749; bike(B, x, z, h, lean, bikeCols[Math.floor(r() * bikeCols.length)], r()); blobs.push([x, z, 0.3, 0.95, h, 0.42]); };
  bike(B, 138.7, 87.5, 2.39, 0.1, hex('#d5d7d6'), 0.2); blobs.push([138.7, 87.5, 0.3, 0.95, 2.39, 0.42]);     // leaning by the corner column, side-on from the start point
  bike(B, 139.95, 90.2, 0.82, -0.08, hex('#23262a'), 0.6); blobs.push([139.95, 90.2, 0.3, 0.95, 0.82, 0.42]);
  for (let i = 0; i < 4; i++) addBike(0.15 + r() * 0.6, 12.5 + i * 0.5, 1.2 + (r() - 0.5) * 0.5, (r() - 0.5) * 0.2);
  for (let i = 0; i < 30; i++) { if (i % 8 === 7) continue; addBike(1.5 + (r() - 0.5) * 0.25, 18.6 + i * 0.8, 1.5708 + (r() - 0.5) * 0.25, (r() - 0.5) * 0.16); }
  { const bx = 146.6, bz = 101.35; bike(B, bx, bz, 2.3, 0.14, bikeCols[0], 0.2); blobs.push([bx, bz, 0.3, 0.95, 2.3, 0.4]); }

  // lamp masts along the forecourt edge, dark light steles on the square
  for (const [x, z] of [[134.55, 89.0], [137.0, 59.4], [139.2, 29.8], [132.3, 118.6]]) { mast(B, x, z, 8.6, -1, 0); blobs.push([x, z, 0.3, 0.3, 0, 0.5]); }
  stele(B, 146.9, 100.9); stele(B, 139.3, 113.0); stele(B, 154.5, 112.5);

  // station-style clock with an advertising box on a dark post, standing in the small lawn
  { const x = 131.2, z = 71.3, c = hex('#1d2022');
    B.cyl(x, 0, z, 4.55, 0.075, 0.06, 8, c, 2); B.cyl(x, 0, z, 0.5, 0.11, 0.09, 8, c, 2);
    // drum of the clock: axis east-west so that the faces look up and down the street
    for (let i = 0; i < 20; i++) { const a0 = i / 20 * 6.2832, a1 = (i + 1) / 20 * 6.2832, R = 0.46, y = 4.05;
      B.quad([x + Math.cos(a0) * R, y + Math.sin(a0) * R, z - 0.1], [x + Math.cos(a0) * R, y + Math.sin(a0) * R, z + 0.1], [x + Math.cos(a1) * R, y + Math.sin(a1) * R, z + 0.1], [x + Math.cos(a1) * R, y + Math.sin(a1) * R, z - 0.1], c); }
    for (const s of [-1, 1]) S.quad([x - 0.43 * s, 3.62, z + 0.105 * s], [x + 0.43 * s, 3.62, z + 0.105 * s], [x + 0.43 * s, 4.48, z + 0.105 * s], [x - 0.43 * s, 4.48, z + 0.105 * s], [1, 1, 1, 1], UVR(0, 0, 256, 256));
    B.box(x, 3.02, z, 0.86, 1.02, 0.2, c);
    for (const s of [-1, 1]) S.quad([x - 0.38 * s, 2.56, z + 0.104 * s], [x + 0.38 * s, 2.56, z + 0.104 * s], [x + 0.38 * s, 3.48, z + 0.104 * s], [x - 0.38 * s, 3.48, z + 0.104 * s], [1, 1, 1, 1], UVR(256, 0, 128, 160));
  }

  // bus shelter "Studentenhaus": steel frame, glazed back and ends, shallow hipped roof, bench
  { const x0 = 132.3, x1 = 134.3, z0 = 52.9, z1 = 57.1, h = 2.45, f = hex('#3b4347');
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [x1, (z0 + z1) / 2]]) B.box(x, h / 2, z, 0.09, h, 0.09, f);
    const xr0 = x0 - 0.5, xr1 = x1 + 0.25, zr0 = z0 - 0.3, zr1 = z1 + 0.3, xm = (xr0 + xr1) / 2, yr = h + 0.02, yt = h + 0.42, rc = hex('#4c5a60');
    B.quad([xr0, yr, zr1], [xm, yt, zr1 - 0.9], [xm, yt, zr0 + 0.9], [xr0, yr, zr0], rc); B.quad([xr1, yr, zr0], [xm, yt, zr0 + 0.9], [xm, yt, zr1 - 0.9], [xr1, yr, zr1], rc);
    B.tri([xr0, yr, zr0], [xm, yt, zr0 + 0.9], [xr1, yr, zr0], rc); B.tri([xr1, yr, zr1], [xm, yt, zr1 - 0.9], [xr0, yr, zr1], rc);
    B.quad([xr0, yr, zr0], [xr1, yr, zr0], [xr1, yr, zr1], [xr0, yr, zr1], shadeCol(rc, 0.7));           // underside
    B.box(xm, yr - 0.05, (zr0 + zr1) / 2, xr1 - xr0, 0.1, zr1 - zr0, f, 0, 3);
    P.quad2([x1, 0.25, z0], [x1, 0.25, z1], [x1, h - 0.1, z1], [x1, h - 0.1, z0], [1, 1, 1, 1]);          // back
    P.quad2([x0 + 0.5, 0.25, z1], [x1, 0.25, z1], [x1, h - 0.1, z1], [x0 + 0.5, h - 0.1, z1], [1, 1, 1, 1]);
    B.box(x1 - 0.35, 0.47, (z0 + z1) / 2 + 0.3, 0.4, 0.05, 2.4, hex('#6d5a43')); B.box(x1 - 0.35, 0.23, (z0 + z1) / 2 + 0.3, 0.06, 0.46, 2.2, f);
    // advertising panel in the south end (red, as seen from the entrance), another on the north end
    B.box((x0 + x1) / 2 + 0.35, 1.28, z1 + 0.0, 1.22, 1.86, 0.12, hex('#22262a'));
    S.quad([x0 + 0.42, 0.42, z1 + 0.065], [x1 + 0.28 - 0.05, 0.42, z1 + 0.065], [x1 + 0.23, 2.14, z1 + 0.065], [x0 + 0.42, 2.14, z1 + 0.065], [1, 1, 1, 1], UVR(256, 288, 128, 160));
    B.box((x0 + x1) / 2 + 0.35, 1.28, z0, 1.22, 1.86, 0.12, hex('#22262a'));
    S.quad([x1 + 0.23, 0.42, z0 - 0.065], [x0 + 0.42, 0.42, z0 - 0.065], [x0 + 0.42, 2.14, z0 - 0.065], [x1 + 0.23, 2.14, z0 - 0.065], [1, 1, 1, 1], UVR(384, 0, 128, 160));
    blobs.push([xm, (z0 + z1) / 2, 1.9, 2.8, 0, 0.35]);
    // stop sign post with timetable
    const sx = 131.1, sz = 58.7; B.cyl(sx, 0, sz, 3.3, 0.04, 0.04, 6, GALV, 2);
    for (const s of [-1, 1]) S.quad([sx - 0.3 * s, 2.7, sz + 0.03 * s], [sx + 0.3 * s, 2.7, sz + 0.03 * s], [sx + 0.3 * s, 3.3, sz + 0.03 * s], [sx - 0.3 * s, 3.3, sz + 0.03 * s], [1, 1, 1, 1], UVR(258, 162, 92, 92));
    B.box(sx, 1.75, sz, 0.42, 0.62, 0.06, hex('#3b4347')); S.quad([sx - 0.19, 1.47, sz + 0.035], [sx + 0.19, 1.47, sz + 0.035], [sx + 0.19, 2.03, sz + 0.035], [sx - 0.19, 2.03, sz + 0.035], [1, 1, 1, 1], UVR(0, 320, 120, 170));
  }

  // sign post in the verge: round sign seen from behind, blue street plate above
  { const x = 130.55, z = 91.0; B.cyl(x, 0, z, 3.15, 0.035, 0.035, 6, GALV, 2);
    S.quad([x - 0.3, 2.05, z - 0.03], [x + 0.3, 2.05, z - 0.03], [x + 0.3, 2.65, z - 0.03], [x - 0.3, 2.65, z - 0.03], [1, 1, 1, 1], UVR(450, 178, 60, 60));
    S.quad([x + 0.3, 2.05, z + 0.03], [x - 0.3, 2.05, z + 0.03], [x - 0.3, 2.65, z + 0.03], [x + 0.3, 2.65, z + 0.03], [1, 1, 1, 1], UVR(354, 162, 92, 92));
    for (const s of [-1, 1]) S.quad([x - 0.1 - 0.42 * s, 2.88, z + 0.02 * s], [x - 0.1 + 0.42 * s, 2.88, z + 0.02 * s], [x - 0.1 + 0.42 * s, 3.03, z + 0.02 * s], [x - 0.1 - 0.42 * s, 3.03, z + 0.02 * s], [1, 1, 1, 1], UVR(0, 264, 250, 40));
  }
  // island: keep-right signs, tall double-arm lamp, signals at the crossing
  for (const [x, z, f] of [[120.25, 90.9, 1], [120.1, 103.4, -1]]) { B.cyl(x, 0, z, 1.5, 0.03, 0.03, 6, GALV, 2); S.quad([x - 0.3 * f, 0.95, z - 0.03 * f], [x + 0.3 * f, 0.95, z - 0.03 * f], [x + 0.3 * f, 1.55, z - 0.03 * f], [x - 0.3 * f, 1.55, z - 0.03 * f], [1, 1, 1, 1], UVR(354, 162, 92, 92)); S.quad([x + 0.3 * f, 0.95, z + 0.03 * f], [x - 0.3 * f, 0.95, z + 0.03 * f], [x - 0.3 * f, 1.55, z + 0.03 * f], [x + 0.3 * f, 1.55, z + 0.03 * f], [1, 1, 1, 1], UVR(450, 178, 60, 60)); }
  streetLamp(B, 119.6, 105.4, 12, 5); streetLamp(B, 115.9, 136.4, 12, 5); streetLamp(B, 111.7, 168.4, 12, 2); streetLamp(B, 108.6, 96, 9.5, 2); streetLamp(B, 108.9, 62, 9.5, 2);
  signalPole(B, 127.9, 104.2, 3.4, 0, 2); signalPole(B, 120.2, 104.9, 3.4, 0, 1); signalPole(B, 108.9, 109.9, 3.4, Math.PI, 2); signalPole(B, 120.0, 109.3, 3.4, Math.PI, 1); signalPole(B, 128.2, 108.9, 3.4, Math.PI, 1);
  for (let i = 0; i < 5; i++) B.cyl(129.3, 0, 105.2 + i * 0.95, 0.95, 0.05, 0.05, 6, hex('#d8d8d2'), 2);
  // railing on the far side of the crossing
  for (let i = 0; i < 9; i++) { const z = 86 + i * 2; B.box(108.6, 0.55, z, 0.05, 1.1, 0.05, GALV); if (i < 8) { B.box(108.6, 1.05, z + 1, 0.04, 0.04, 2, GALV); B.box(108.6, 0.55, z + 1, 0.03, 0.03, 2, GALV); } }

  // parked cars on the far side, one van further south
  const parked = [[112.3, 57.6, 0.05, 1.4], [112.0, 63.0, 0.04, 1.4], [111.3, 150, 3.2, 1.95], [125.6, 150, 0.1, 1.4]].flatMap(([x, z, a, l]) => [-1, -0.33, 0.33, 1].map((k) => [x + Math.sin(a) * l * k, z + Math.cos(a) * l * k, 0.95]));      // nobody rides through a car
  car(B, 112.3, 57.6, 0.05, hex('#eeeeec')); car(B, 112.0, 63.0, 0.04, hex('#dfe1e3')); car(B, 111.3, 150, 3.2, hex('#f1f1ee'), true); car(B, 125.6, 150, 0.1, hex('#c8ccd0'));
  for (const [x, z] of [[112.3, 57.6], [112.0, 63.0]]) blobs.push([x, z, 1.15, 2.4, 0, 0.6]);

  S.quad([65.96, 3.74, 67.14], [70.44, 3.74, 67.47], [70.44, 4.5, 67.47], [65.96, 4.5, 67.14], [1, 1, 1, 1], UVR(262, 460, 248, 44));
  // hedges in front of the Studentenhaus and along the library forecourt
  const hedge = (x0, z0, x1, z1, w, h) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.6)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, k = 0.8 + r() * 0.35, g = [0.14 * k, 0.24 * k, 0.08 * k, 0.9]; B.box(x0 + (x1 - x0) * t, h / 2 * (0.94 + r() * 0.12), z0 + (z1 - z0) * t, w * (0.9 + r() * 0.2), h * (0.94 + r() * 0.12), Math.hypot(x1 - x0, z1 - z0) / n * 1.06, g, Math.atan2(x1 - x0, z1 - z0), 1); } };
  hedge(99.6, 20, 98.8, 44, 1.5, 1.5); hedge(98.6, 47, 98.0, 63.5, 1.5, 1.5); hedge(96.5, 66, 94.5, 69, 1.4, 1.3);
  hedge(108.0, 18, 107.6, 44, 1.6, 1.6); hedge(107.5, 48, 107.2, 67, 1.6, 1.6);

  // flag poles at the library corner (plain flags)
  [[72.0, 113.4, '#f3f3f0'], [74.4, 113.6, '#bcd6ea'], [76.8, 113.8, '#f3f3f0'], [79.2, 114.0, '#c9e2c4']].forEach(([x, z, cl], i) => {
    B.cyl(x, 0, z, 9.2, 0.06, 0.04, 6, hex('#e6e6e2'), 2);
    for (let k = 0; k < 4; k++) { const y0 = 5.0 + k * 1.0, o0 = Math.sin(k * 1.3 + i) * 0.12, o1 = Math.sin((k + 1) * 1.3 + i) * 0.12; B.quad2([x + 0.05, y0, z + o0], [x + 1.25, y0, z + o0 * 1.6 + 0.1], [x + 1.25, y0 + 1.0, z + o1 * 1.6 + 0.1], [x + 0.05, y0 + 1.0, z + o1], hex(cl)); }
  });

  // dark natural-stone wall of the former clinic grounds, laid in courses; grey cabinets beside it
  const wall = (x0, z0, x1, z1, h) => {
    const L = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = -tz, nz = tx, th = 0.24, n = Math.ceil(h / 0.31);
    for (let c = 0; c < n; c++) {
      const y0 = c * h / n, y1 = (c + 1) * h / n; let s = 0;
      while (s < L) { const l = Math.min(L - s, 0.7 + r() * 1.3), k = 0.75 + r() * 0.5, col = [0.30 * k, 0.235 * k, 0.205 * k, 0.75 + 0.25 * (c / n)], j = 0.012 + r() * 0.02;
        for (const sd of [1, -1]) { const ox = nx * (th + j) * sd, oz = nz * (th + j) * sd, a = [x0 + tx * s + ox, y0, z0 + tz * s + oz], b = [x0 + tx * (s + l) + ox, y0, z0 + tz * (s + l) + oz], cc = [b[0], y1 - 0.012, b[2]], d = [a[0], y1 - 0.012, a[2]]; sd > 0 ? B.quad(b, a, d, cc, col) : B.quad(a, b, cc, d, col); }
        s += l; }
    }
    B.box((x0 + x1) / 2, h / 2, (z0 + z1) / 2, L, h - 0.02, th * 2, [0.10, 0.08, 0.075, 0.8], Math.atan2(-tz, tx), 1);
    B.box((x0 + x1) / 2, h + 0.05, (z0 + z1) / 2, L + 0.1, 0.12, th * 2 + 0.16, [0.32, 0.26, 0.23, 1], Math.atan2(-tz, tx), 1);
  };
  wall(133.7, 129.1, 145.0, 131.8, 2.25); wall(133.7, 129.1, 137.0, 166, 2.25); wall(145.0, 131.8, 145.8, 134.6, 2.25);
  
  B.box(132.5, 0.62, 134.6, 0.5, 1.24, 1.5, hex('#d2d4d2')); B.box(132.6, 0.42, 137.3, 0.38, 0.84, 0.5, hex('#c6c8c6'));

  // young trees: three stakes and a guard
  for (const [x, z] of [[140.0, 105.2], [148.9, 124.6]]) {
    const st = hex('#2b2f33');
    for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.6, a2 = a + 1.5708, b0 = 0.62, b1 = 0.36;
      B.tube([x + Math.cos(a) * b0, 0, z + Math.sin(a) * b0], [x + Math.cos(a) * b1, 1.85, z + Math.sin(a) * b1], 0.02, 0.02, 4, st);
      B.tube([x + Math.cos(a) * b1, 1.85, z + Math.sin(a) * b1], [x + Math.cos(a2) * b1, 1.85, z + Math.sin(a2) * b1], 0.018, 0.018, 4, st);
      B.tube([x + Math.cos(a) * 0.5, 0.9, z + Math.sin(a) * 0.5], [x + Math.cos(a2) * 0.5, 0.9, z + Math.sin(a2) * 0.5], 0.014, 0.014, 4, st);
      for (let j = 1; j < 4; j++) { const t = j / 4, px = Math.cos(a) * (1 - t) + Math.cos(a2) * t, pz = Math.sin(a) * (1 - t) + Math.sin(a2) * t; B.tube([x + px * b0, 0, z + pz * b0], [x + px * b1, 1.85, z + pz * b1], 0.008, 0.008, 3, st); } }
    B.cyl(x, 0, z, 1.5, 0.07, 0.065, 8, hex('#e9e9e4'), 0);                 // white trunk protection
    blobs.push([x, z, 0.9, 0.9, 0, 0.35]);
  }
  // turret of the former clinic (the LoD2 model only has a small pyramid there)
  { const x = 174.1, z = 172.5, sl = hex('#2b2e36');
    B.cyl(x, 22.5, z, 26.2, 1.7, 1.7, 8, hex('#d9d4c6'), 0); B.cyl(x, 26.2, z, 26.6, 2.0, 2.0, 8, sl, 3);
    B.cyl(x, 26.6, z, 28.6, 1.9, 1.3, 8, sl, 0); B.cyl(x, 28.6, z, 30.4, 1.3, 0.35, 8, sl, 0); B.cyl(x, 30.4, z, 33.4, 0.12, 0.02, 5, sl, 0); }
  // columns of the building get a contact shadow too
  const out = { group, blobs };
  const tex = atlas();
  const add = (b, mat, name, ud = {}) => { if (!b.p.length) return; const m = new T.Mesh(b.build(), mat); m.name = name; m.frustumCulled = false; Object.assign(m.userData, ud); group.add(m); return m; };
  add(B, solidMaterial({ side: T.DoubleSide }), 'furniture'); add(S, decalMaterial(tex), 'signs', { noShadow: true });
  const pm = add(P, paneMaterial(), 'panes', { noShadow: true }); if (pm) pm.renderOrder = 5;
  out.colliders = [...parked, ...seats.map(([x, z]) => [x, z, 1.35]), [131.2, 71.3, 0.4], [134.55, 89.0, 0.35], [137.0, 59.4, 0.35], [146.9, 100.9, 0.35], [139.3, 113.0, 0.35], [140.0, 105.2, 0.8], [133.3, 55, 2.4]];
  return out;
}
