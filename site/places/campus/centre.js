// The middle of the campus: what the city model does not contain around the Forum and the Mensa.
// The canopy of the Audimax and its revolving doors, the steel sculpture "Triade", the low concrete
// walls along the round paths, the KIT letters at the library (logo.js), and the coloured paving. Positions are read from the aerial photo (LGL),
// heights from open street photos; DATA.md lists them. Two meshes, two draw calls.
import * as T from 'three';
import { Builder, hex } from '../../engine/geom.js';
import { solidMaterial } from '../../engine/shade.js';
import { groundMaterial } from '../informatikom/ground.js';
import { LOGO_STRUCTURE } from '../../looks.js';
import { buildLogo } from './logo.js';

const STEEL = hex('#aeb4b8'), DARK = hex('#54585b'), SLAB = hex('#a3aaad'), UNDER = [0.36, 0.375, 0.38, 0.75], CONCRETE = hex('#b3afa6'), WHITE = hex('#e9eaea'), GLASS = hex('#1c2529');

// a low wall along a line: top, both sides and both ends
function lowWall(B, line, h, w, col = CONCRETE) {
  const n = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2]; });
  const L = (i, y) => [line[i][0] + n[i][0], y, line[i][1] + n[i][1]], R = (i, y) => [line[i][0] - n[i][0], y, line[i][1] - n[i][1]];
  const last = line.length - 1, side = [col[0] * 0.92, col[1] * 0.92, col[2] * 0.92, 0.85];
  for (let i = 0; i < last; i++) { B.quad2(L(i, 0), L(i + 1, 0), L(i + 1, h), L(i, h), side); B.quad2(R(i, 0), R(i + 1, 0), R(i + 1, h), R(i, h), side); B.quad(L(i, h), L(i + 1, h), R(i + 1, h), R(i, h), col); }
  B.quad2(L(0, 0), R(0, 0), R(0, h), L(0, h), side); B.quad2(L(last, 0), R(last, 0), R(last, h), L(last, h), side);
}

// 30.95 Audimax: a thin roof on the south and east side, 8 m up, running on to 30.96
function canopy(B, posts) {
  const y = 8.05, inner = [[-76.6, -75.9], [-34, -72.9], [-31, -120], [-31, -142.6]], outer = [[-82, -70.4], [-28.6, -66.7], [-25.1, -118], [-23, -145.3]], t0 = 0.42, t1 = 0.07;
  const strip = (a, b, c, d) => {                         // a, b at the wall; c, d at the edge
    B.quad2([a[0], y + t0, a[1]], [b[0], y + t0, b[1]], [d[0], y + t1, d[1]], [c[0], y + t1, c[1]], SLAB);
    B.quad2([c[0], y, c[1]], [d[0], y, d[1]], [b[0], y - 0.12, b[1]], [a[0], y - 0.12, a[1]], UNDER);
    B.quad2([c[0], y, c[1]], [d[0], y, d[1]], [d[0], y + t1, d[1]], [c[0], y + t1, c[1]], DARK);
  };
  strip([-78.8, -75.9], inner[0], outer[0], [-76, -70]);
  for (let i = 0; i < 3; i++) strip(i ? inner[i] : inner[0], inner[i + 1], i ? outer[i] : [-76, -70], outer[i + 1]);
  strip([-37.5, -112.4], [-37.5, -105.4], [-31.4, -112.4], [-31.4, -105.4]);                          // the roof between the two houses
  // upright ribs on top, thin wedges from the wall to the edge
  const rib = (a, b) => B.quad2([a[0], y + 0.2, a[1]], [b[0], y + 0.05, b[1]], [b[0], y + 0.16, b[1]], [a[0], y + 1.0, a[1]], DARK);
  for (const [a, b] of [[[-75.2, -75.5], [-79.7, -70.8]], [[-70.4, -75], [-72, -70.4]], [[-63, -74.6], [-64, -69.6]], [[-56, -74.1], [-55.8, -69.2]], [[-48.6, -73.6], [-47, -68.6]], [[-39, -73], [-35.8, -67.7]],
    [[-32.6, -78.6], [-28.3, -75]], [[-32.5, -88.5], [-27.6, -85]], [[-32, -96], [-26.9, -94.2]], [[-31.8, -103], [-26.2, -102.6]]]) rib(a, b);
  for (const [x, z] of [[-79, -74], [-27.6, -110], [-26.6, -124], [-25.4, -138]]) { B.cyl(x, 0, z, y, 0.09, 0.09, 8, DARK, 0); posts.push([x, z, 0.12]); }
  // the two round revolving doors
  for (const [x, z] of [[-48.1, -73.5], [-43.4, -73.2]]) {
    B.cyl(x, 0, z, 2.25, 1.3, 1.3, 14, GLASS, 0); B.cyl(x, 2.25, z, 2.62, 1.36, 1.36, 14, WHITE, 2);
    for (const a of [0.35, 2.79]) { const c = Math.cos(a), s = Math.sin(a), e = Math.cos(a + 0.42 * Math.sign(1.57 - a) * -1), f = Math.sin(a + 0.42 * Math.sign(1.57 - a) * -1); B.quad2([x + c * 1.34, 0, z + s * 1.34], [x + e * 1.34, 0, z + f * 1.34], [x + e * 1.34, 2.25, z + f * 1.34], [x + c * 1.34, 2.25, z + s * 1.34], WHITE); }
  }
}

// "Triade" by Jens Wittenburg: stainless steel tubes that lean on each other, 3.3 m high
function triade(B, posts) {
  const x = -72.3, z = -60, top = [], low = [];
  for (let k = 0; k < 3; k++) { const a = k * 2.0944 + 0.4, b = a + 1.0472; top.push([x + Math.cos(a) * 0.95, 3.15, z + Math.sin(a) * 0.95]); low.push([x + Math.cos(b) * 1.25, 0.95, z + Math.sin(b) * 1.25]); }
  for (let k = 0; k < 3; k++) { B.tube(top[k], low[k], 0.17, 0.17, 8, STEEL); B.tube(low[k], top[(k + 1) % 3], 0.17, 0.17, 8, STEEL); const f = [x - (low[k][0] - x) * 0.55, 0.12, z - (low[k][2] - z) * 0.55]; B.tube(low[k], f, 0.17, 0.17, 8, STEEL); }
  posts.push([x, z, 1.5]);
}

// ground: [kind, corners]; kind 0 red brick, 1 grey stones with a grid of white ones, 2 the red cycle strip
// 3 dark stones under the trees of the library forecourt, 4 brown-grey stones beside them
const PAVING = [
  [3, [[71.8, 69.3], [95.3, 70.6], [93.7, 94], [69.8, 92.6]]],
  [4, [[95.3, 66.5], [101.6, 66.5], [99.9, 94.4], [93.7, 94]]],
  [0, [[-142.3, 36.8], [-114.1, 37.2], [-114.8, 50], [-116.3, 68], [-141.4, 66.4]]],
  [1, [[-152.7, 91.2], [-110.4, 93.6], [-111.2, 101.8], [-116.7, 102], [-116.7, 107.9], [-153.8, 106.4]]],
  [2, [[-136.2, 124.2], [-134.4, 126.6], [-121.4, 110.4], [-123, 108.5]]],
];

// low: the low walls of area.json (data/centre.json)
// bike stands that the map does not have, between the trees of that forecourt (photos of 2012 and 2013, aerial photo):
// the same five numbers as in campus.bin, see props.js
export const STANDS = [[779, 815, 4, 4, 22], [830, 819, 4, 4, 22], [883, 822, 4, 4, 22], [973, 850, 4, 4, 24]].flat();

export function buildCentre(low) {
  const B = new Builder(), posts = [], walls = [];
  canopy(B, posts); triade(B, posts); if (LOGO_STRUCTURE) buildLogo(B, posts, walls);
  for (const [h, w, ...q] of low) {
    const line = []; for (let i = 0; i < q.length; i += 2) line.push([q[i] / 10, q[i + 1] / 10]);
    lowWall(B, line, h / 10, w / 10); for (let i = 1; i < line.length; i++) walls.push([...line[i - 1], ...line[i]]);
  }
  const m = new T.Mesh(B.build(), solidMaterial({ side: T.DoubleSide })); m.name = 'centre'; m.frustumCulled = false;
  const p = []; let kind = [];
  for (const [k, q] of PAVING) for (let i = 1; i + 1 < q.length; i++) for (const c of [q[0], q[i], q[i + 1]]) { p.push(c[0], 0.004, c[1]); kind.push(k); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aKind', new T.BufferAttribute(new Float32Array(kind), 1)); g.computeBoundingSphere();
  const mat = groundMaterial(18); mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2;
  const paving = new T.Mesh(g, mat); paving.name = 'centre-paving'; paving.userData.noShadow = true; paving.renderOrder = -4.5;
  return { meshes: [m, paving], posts, walls };
}
