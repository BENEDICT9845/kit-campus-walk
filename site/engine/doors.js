// Adds the hand-kept files data/doors.json and data/halls.json to the campus network when the app
// starts. A corrected door or a new hall name therefore needs no rebuild: edit the file and reload.
import { b64 } from './load.js';

// how well the door of a building is known
export const DOOR = { confirmed: 'Entrance known', likely: 'Likely entrance', near: 'Door not known yet' };
const mapped = (d) => (d.sure && !d.lk ? 'confirmed' : d.lk ? 'likely' : 'near');

// Which square metres can be reached on foot (area.json, made by wide/ground.py). Everything the app
// does with positions goes through this: no route, door or jump may put a visitor inside a building.
export function groundMap(area, box) {
  const [x0, z0, x1, z1] = box, W = x1 - x0, H = z1 - z0, bits = new Uint8Array(W * H), runs = b64(area.ground, Uint16Array);
  let i = 0, on = 0; for (const n of runs) { if (on) bits.fill(1, i, i + n); i += n; on ^= 1; }
  const cell = (c, r) => c >= 0 && r >= 0 && c < W && r < H && bits[r * W + c] === 1;
  // true if the point, or the metre next to it, is open ground
  function ok(x, z) { const c = Math.floor(x - x0), r = Math.floor(z - z0); for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (cell(c + k, r + j)) return true; return false; }
  // is the straight line between two points free of buildings?
  function clear(ax, az, bx, bz) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7)); for (let k = 0; k <= n; k++) if (!ok(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; }
  // the closest open spot to a point, [x, z], or null when there is none within r metres
  function nearest(x, z, r = 90) {
    const c = Math.floor(x - x0), q = Math.floor(z - z0); if (cell(c, q)) return [x, z];
    let best = null, bd = r * r;
    for (let k = 1; k <= r && k * k <= bd + 2 * k; k++) for (let i = -k; i <= k; i++) for (const [a, b] of [[i, -k], [i, k], [-k, i], [k, i]]) if (cell(c + a, q + b)) { const px = x0 + c + a + 0.5, pz = z0 + q + b + 0.5, d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = [px, pz]; } }
    return best;
  }
  return { ok, clear, nearest };
}

// returns a copy of nav.json's data with the corrections in it; problems: entries that could not be used
export function applyData(nav, area, doors, halls) {
  const ground = groundMap(area, nav.box), cut = new Set(area.cut);
  const xy = [...b64(nav.nodes, Int16Array)], E0 = b64(nav.edges, Uint16Array), C0 = b64(nav.cls, Uint8Array), E = [], C = [], problems = [], g = nav.geo;
  C0.forEach((c, e) => { if (!cut.has(e)) { E.push(E0[e * 2], E0[e * 2 + 1]); C.push(c); } });       // without the pieces that lead into buildings
  const X = (i) => xy[i * 2] / 10, Z = (i) => xy[i * 2 + 1] / 10;
  const add = (x, z) => { xy.push(Math.round(x * 10), Math.round(z * 10)); return xy.length / 2 - 1; }, join = (a, b, c) => { E.push(a, b); C.push(c); };
  for (const l of area.links) { let a = l[0]; for (let i = 2; i < l.length; i += 2) { const n = add(l[i] / 10, l[i + 1] / 10); join(a, n, 0); a = n; } join(a, l[1], 0); }      // the ways around them
  const m0 = C.length;
  const dest = nav.dest.map((d) => ({ ...d, no: d.no ?? d.id, door: mapped(d) })), byId = new Map(dest.map((d) => [d.id, d]));
  // lets the routes to building d end at (x, z), joined to the nearest path without crossing a building
  function place(d, x, z, from) {
    const free = ground.nearest(x, z, 15); if (!free) { problems.push(from + ': ' + d.id + ' is not on open ground'); return false; } [x, z] = free;
    const near = [];
    for (let e = 0; e < m0; e++) {
      const a = E[e * 2], b = E[e * 2 + 1], ax = X(a), az = Z(a), ex = X(b) - ax, ez = Z(b) - az, l2 = ex * ex + ez * ez || 1e-9;
      let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + ex * t, pz = az + ez * t, q = Math.hypot(x - px, z - pz); if (q < 80) near.push({ q, e, a, b, px, pz });
    }
    near.sort((a, b) => a.q - b.q); const s = near.find((s) => ground.clear(x, z, s.px, s.pz));
    if (!s) { problems.push(from + ': no straight way from a path to ' + d.id); return false; }
    const c = C[s.e], p = add(s.px, s.pz), n = add(x, z); join(s.a, p, c); join(p, s.b, c); join(p, n, 0); d.node = n;
    // the door itself: the one in the map data if it is close, otherwise the nearest point of the building's outline
    let best = d.e && Math.hypot(d.e[0] - x, d.e[1] - z) < 9 ? 0 : 1e9; if (best) for (let i = 0, j = d.p.length - 2; i < d.p.length; j = i, i += 2) { const ax = d.p[j] / 10, az = d.p[j + 1] / 10, ex = d.p[i] / 10 - ax, ez = d.p[i + 1] / 10 - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = Math.hypot(x - ax - ex * t, z - az - ez * t); if (q < best) { best = q; d.e = [ax + ex * t, az + ez * t]; } }
    return true;
  }
  for (const [id, [x, z]] of Object.entries(area.ends)) { const d = byId.get(id); if (d && !doors[id] && place(d, x / 10, z / 10, 'area.json')) d.door = 'near'; }
  for (const [id, o] of Object.entries(doors)) {
    const d = byId.get(id); if (!d) { problems.push('doors.json: no building ' + id); continue; }
    const dl = o.lon - g[0], dp = o.lat - g[1];
    if (place(d, g[2] * dl + g[3] * dp, g[4] * dl + g[5] * dp, 'doors.json')) { d.door = o.kind || 'confirmed'; d.note = o.note || ''; }
  }
  for (const [id, names] of Object.entries(halls)) {
    const d = byId.get(id); if (!d) { problems.push('halls.json: no building ' + id); continue; }
    for (const h of names) if (!d.q.includes(h.toLowerCase())) { d.q += ' ' + h.toLowerCase(); d.s += ' · ' + h; }
  }
  return { ...nav, xy: Int16Array.from(xy), E: Uint16Array.from(E), C: Uint8Array.from(C), dest, ground, problems };
}
