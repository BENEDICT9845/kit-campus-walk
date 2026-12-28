// The KIT letters in front of the library (KIT's "photo point", there since 9 December 2025): a fan of three
// teal and three light rays, K, I and T in black, on a low grey base. Shape read from photos, size from KIT's
// press release and the aerial photo (LGL): 5.4 m long, 2.06 m high. It is part of the mesh of centre.js, so
// it adds no draw call. The mark itself is KIT's and not covered by the MIT licence: LOGO_STRUCTURE in looks.js
// takes the letters and the people in front of them out.
import { hex, shadeCol } from '../../engine/geom.js';

const TEAL = hex('#2896a4'), BLACK = hex('#2a2c2d'), LIGHT = hex('#d3d6d6'), GREY = hex('#7d848b'), BASE = hex('#9a9fa2'), JOINT = hex('#7f8587'), GAP = hex('#2f3133');
// middle of the base, and the direction in which somebody reads the letters from left to right (seen from the Adenauerring)
const X = 84.6, Z = 103.3, TURN = 5 * Math.PI / 180, RX = Math.sin(TURN), RZ = -Math.cos(TURN);
const LONG = 5.37, DEEP = 0.8, FOOT = 0.06, TOP = 0.32;
// u: metres to the right of the middle, y: up, d: towards the reader
export const at = (u, d) => [X + RX * u - RZ * d, Z + RZ * u + RX * d];
const P = (u, y, d) => { const [x, z] = at(u, d); return [x, y, z]; };

// outlines in centimetres: right of the middle, above the base. Convex pieces, counter-clockwise; 'in' marks edges inside a letter
const APEX = [-66, 0];
const RAYS = [                                                               // colour, set back, corners from right to left along the outer edge
  [TEAL, 0, [-239, 0], [-238, 21], [-234, 43]],
  [LIGHT, 6, [-190, 30], [-182, 55]],
  [TEAL, 0, [-222, 75], [-212, 93], [-200, 111]],
  [LIGHT, 6, [-163, 83], [-145, 100]],
  [TEAL, 0, [-175, 135], [-158, 147], [-140, 157]],
  [GREY, 6, [-118, 119], [-101, 127]],
  [BLACK, 0, [-108, 169], [-87, 172.5], [-66, 174]],
];
const LETTERS = [
  [[-53, 87], [-8, 87], [62, 174], [10, 174], [-53, 106]], [[-53, 68], [11, 0], [63, 0], [-8, 87], [-53, 87]],       // K
  [[71, 0], [122, 0], [122, 174], [71, 174]],                                                                        // I
  [[133, 135], [251, 135], [251, 174], [133, 174]], [[167, 0], [217, 0], [217, 135], [167, 135]],                    // T
];
const INSIDE = new Set(['-53,87|-8,87', '-8,87|-53,87', '217,135|167,135']);

function plate(B, q, front, back, col) {
  const p = (c, d) => P(c[0] / 100, TOP + c[1] / 100, d), side = shadeCol(col, 0.94);
  for (let i = 1; i + 1 < q.length; i++) { B.tri(p(q[0], front), p(q[i], front), p(q[i + 1], front), col); B.tri(p(q[0], back), p(q[i + 1], back), p(q[i], back), col); }
  q.forEach((a, i) => { const b = q[(i + 1) % q.length]; if (!INSIDE.has(a + '|' + b)) B.quad(p(b, front), p(a, front), p(a, back), p(b, back), side); });
}

export function buildLogo(B, posts, walls) {
  const f = 0.17, ry = Math.atan2(-RZ, RX);                                  // letters are 34 cm deep
  for (const [col, set, ...edge] of RAYS) plate(B, [APEX, ...[...edge].reverse()], f - set / 100, -f + set / 100, col);
  for (const q of LETTERS) plate(B, q, f, -f, BLACK);
  B.box(X, (FOOT + TOP) / 2, Z, LONG, TOP - FOOT, DEEP, BASE, ry, 1);
  B.box(X, FOOT / 2, Z, LONG - 0.12, FOOT, DEEP - 0.12, GAP, ry, 3);
  for (const u of [-0.65, 1.23]) for (const s of [-1, 1]) { const d = s * (DEEP / 2 + 0.003); B.quad(P(u - s * 0.006, FOOT, d), P(u + s * 0.006, FOOT, d), P(u + s * 0.006, TOP, d), P(u - s * 0.006, TOP, d), JOINT); }   // the base is made of three parts
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * LONG / 2, b * DEEP / 2));
  c.forEach((p, i) => walls.push([...p, ...c[(i + 1) % 4]]));
  for (const p of [...GROUP, PHOTOGRAPHER]) posts.push([...at(p.u, p.d), 0.3]);
}

// A few people having their picture taken. They stand beside the letters or sit low between I and T, so that all three stay readable.
// kind: number in KINDS of life.js
export const GROUP = [
  { u: -3.12, d: 0.42, kind: 0, tall: 0.96 }, { u: -2.62, d: 0.82, kind: 1, tall: 1.02 },
  { u: 1.45, d: 0.36, kind: 3, tall: 1, sit: TOP }, { u: 3.05, d: 0.5, kind: 2, tall: 0.97, waves: true },
];
export const PHOTOGRAPHER = { u: 3.5, d: 5.6, tall: 0.97 };
