// Walking network of the campus: where one may walk, the shortest way between two points,
// and plain-language directions with the buildings along the way as landmarks.

const COST = [1, 1.5, 1.6], BIKE = [1, 1.05, 9];          // path, road, steps; a bicycle goes round steps if it can

// data: nav.json (paths and destinations) after applyData() in doors.js; area: area.json (outline of the walkable ground)
export function createNav(data, area) {
  const { xy, E, C } = data;
  const n = xy.length / 2, m = C.length, X = (i) => xy[i * 2] / 10, Z = (i) => xy[i * 2 + 1] / 10;
  const ground = data.ground, cost = (e, len) => len * (onBike ? BIKE : COST)[C[e]]; let onBike = false;
  // adjacency lists
  const deg = new Uint16Array(n + 1);
  for (let e = 0; e < m; e++) { deg[E[e * 2]]++; deg[E[e * 2 + 1]]++; }
  const off = new Uint32Array(n + 1); for (let i = 0; i < n; i++) off[i + 1] = off[i] + deg[i];
  const adj = new Uint16Array(m * 2), adjE = new Uint16Array(m * 2), fill = new Uint32Array(n);
  for (let e = 0; e < m; e++) { const a = E[e * 2], b = E[e * 2 + 1]; adj[off[a] + fill[a]] = b; adjE[off[a] + fill[a]++] = e; adj[off[b] + fill[b]] = a; adjE[off[b] + fill[b]++] = e; }
  // edges in a hash grid (16 m cells)
  const CELL = 16, grid = new Map(), key = (i, j) => (i + 512) * 4096 + (j + 512);
  for (let e = 0; e < m; e++) {
    const a = E[e * 2], b = E[e * 2 + 1], pad = 8;
    const i0 = Math.floor((Math.min(X(a), X(b)) - pad) / CELL), i1 = Math.floor((Math.max(X(a), X(b)) + pad) / CELL), j0 = Math.floor((Math.min(Z(a), Z(b)) - pad) / CELL), j1 = Math.floor((Math.max(Z(a), Z(b)) + pad) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e); }
  }
  function project(e, x, z) {
    const a = E[e * 2], b = E[e * 2 + 1], ax = X(a), az = Z(a), ex = X(b) - ax, ez = Z(b) - az, l2 = ex * ex + ez * ez || 1e-9;
    let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + ex * t, pz = az + ez * t; return { e, t, px, pz, d: Math.hypot(x - px, z - pz), a, b, len: Math.sqrt(l2) };
  }
  // nearest path to a point; paths that can be reached in a straight line, without a wall between, come first
  function nearestEdge(x, z, ring = 1, walkOnly = false) {
    const seen = new Set(), near = [], ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - ring; i <= ci + ring; i++) for (let j = cj - ring; j <= cj + ring; j++) {
      const l = grid.get(key(i, j)); if (!l) continue;
      for (const e of l) { if (seen.has(e) || (walkOnly && C[e] === 1)) continue; seen.add(e); near.push(project(e, x, z)); }
    }
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < near.length && i < 40; i++) if (near[i].d < 0.8 || ground.clear(x, z, near[i].px, near[i].pz)) return near[i];
    if (ring < 9) { const far = nearestEdge(x, z, ring * 3, walkOnly); if (far) return far; }
    return near[0] || null;
  }

  // walkable: all open ground inside the campus outline. Buildings are kept out by their walls (engine/walk.js).
  const O = area.outline.map((v) => v / 10), on = O.length;
  const region = {
    ok(x, z) {
      let inside = false;
      for (let i = 0, j = on - 2; i < on; j = i, i += 2) { const az = O[j + 1], bz = O[i + 1]; if ((az > z) !== (bz > z) && x < (O[i] - O[j]) * (z - az) / (bz - az) + O[j]) inside = !inside; }
      return inside;
    },
    // keeps a point at least `gap` metres inside the outline, so that one slides along it; returns [x, z, touched]
    clamp(x, z, gap = 0.4) {
      let best = 1e9, bx = 0, bz = 0, nx = 0, nz = 0; const inside = this.ok(x, z);
      for (let i = 0, j = on - 2; i < on; j = i, i += 2) {
        const ax = O[j], az = O[j + 1], ex = O[i] - ax, ez = O[i + 1] - az, l2 = ex * ex + ez * ez || 1e-9;
        let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + ex * t, pz = az + ez * t, d = Math.hypot(x - px, z - pz);
        if (d < best) { best = d; bx = px; bz = pz; nx = -ez / Math.sqrt(l2); nz = ex / Math.sqrt(l2); }
      }
      if (inside && best >= gap) return [x, z, false];
      if (best > 1e-3) { const k = (inside ? 1 : -1) / best; nx = (x - bx) * k; nz = (z - bz) * k; }
      return [bx + nx * gap, bz + nz * gap, true];
    },
  };
  // shortest way from a free position to a network node (Dijkstra with a small binary heap)
  function spread(from, toNode) {
    const s = nearestEdge(from.x, from.z, 1, true) || nearestEdge(from.x, from.z); if (!s) return null;
    const dist = new Float64Array(n).fill(Infinity), real = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = [];
    const push = (d, i) => { heap.push([d, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return t; };
    dist[s.a] = s.d + cost(s.e, s.t * s.len); dist[s.b] = s.d + cost(s.e, (1 - s.t) * s.len); real[s.a] = s.d + s.t * s.len; real[s.b] = s.d + (1 - s.t) * s.len; push(dist[s.a], s.a); push(dist[s.b], s.b);
    while (heap.length) {
      const [d, u] = pop(); if (d > dist[u]) continue; if (u === toNode) break;
      for (let q = off[u]; q < off[u + 1]; q++) { const v = adj[q], len = Math.hypot(X(v) - X(u), Z(v) - Z(u)), w = d + cost(adjE[q], len); if (w < dist[v]) { dist[v] = w; real[v] = real[u] + len; prev[v] = u; push(w, v); } }
    }
    return { dist, real, prev, s };
  }
  // walking distance from a position to every network node
  const distances = (from) => { const r = spread(from, -1); return r && r.real; };
  function route(from, toNode) {
    const sp = spread(from, toNode); if (!sp) return null; const { dist, prev, s } = sp;
    if (!isFinite(dist[toNode])) return null;
    const pts = []; for (let u = toNode; u >= 0; u = prev[u]) pts.push([X(u), Z(u)]);
    pts.push([s.px, s.pz]); if (s.d > 0.8) pts.push([from.x, from.z]); pts.reverse();
    // drop the first network node when it lies behind the start (walking back along the same edge)
    const out = [pts[0]]; for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - out[out.length - 1][0], pts[i][1] - out[out.length - 1][1]) > 0.15) out.push(pts[i]);
    // no walking to a corner and straight back when the next point can be reached directly
    for (let i = 1; i < out.length - 1; i++) { const a = out[i - 1], b = out[i], c = out[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1]; if (ux * vx + uz * vz < -0.75 * Math.hypot(ux, uz) * Math.hypot(vx, vz) && ground.clear(a[0], a[1], c[0], c[1])) { out.splice(i, 1); i = Math.max(0, i - 2); } }
    const cum = [0]; for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    return { pts: out, cum, len: cum[cum.length - 1] };
  }

  // position along a route: nearest point on the polyline, searched around the last known segment
  function locate(r, x, z, hint = 0) {
    let best = { d: 1e9, s: 0, i: 0 };
    const i0 = Math.max(0, hint - 6), i1 = Math.min(r.pts.length - 2, hint + 14);
    for (let i = i0; i <= i1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-9;
      let t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); if (d < best.d) best = { d, s: r.cum[i] + Math.sqrt(l2) * t, i };
    }
    return best;
  }
  const pointAt = (r, s) => { let i = 1; while (i < r.cum.length - 1 && r.cum[i] < s) i++; const a = r.pts[i - 1], b = r.pts[i], l = r.cum[i] - r.cum[i - 1] || 1, t = Math.max(0, Math.min(1, (s - r.cum[i - 1]) / l)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };

  // distance from a point to a building outline (flat array in decimetres)
  function polyDist(p, x, z) {
    let d = 1e9, inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ax = p[j] / 10, az = p[j + 1] / 10, bx = p[i] / 10, bz = p[i + 1] / 10, ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
      let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
      if ((az > z) !== (bz > z) && x < ex * (z - az) / (ez || 1e-9) + ax) inside = !inside;
    }
    return inside ? 0 : d;
  }
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const short = (d) => (/^Building /.test(d.n) ? 'building ' + d.id : d.n);
  function landmark(x, z, skip) {
    let best = null;
    for (const d of data.dest) { if (d === skip || Math.abs(d.x - x) > 90 || Math.abs(d.z - z) > 90) continue; const q = polyDist(d.p, x, z); if (q < 24 && (!best || q < best.q)) best = { q, d }; }
    return best && best.d;
  }
  // turn-by-turn steps: [{ s: metres from the start, text, kind }]
  function directions(r, dest) {
    const steps = [], P = r.pts, H = (s) => { const a = pointAt(r, Math.max(0, s - 7)), b = pointAt(r, s), c = pointAt(r, Math.min(r.len, s + 7)); return [Math.atan2(b[0] - a[0], -(b[1] - a[1])), Math.atan2(c[0] - b[0], -(c[1] - b[1]))]; };
    let last = -99;
    for (let i = 1; i < P.length - 1; i++) {
      const s = r.cum[i]; if (s < 10 || r.len - s < 8) continue;
      const [h0, h1] = H(s); let dh = h1 - h0; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); const deg = dh * 180 / Math.PI, ad = Math.abs(deg);
      if (ad < 40) continue;
      if (s - last < 16) { const p = steps[steps.length - 1]; if (ad > p.ad) { p.s = s; p.ad = ad; p.deg = deg; p.at = P[i]; } continue; }
      steps.push({ s, ad, deg, at: P[i] }); last = s;
    }
    for (const t of steps) {
      const side = t.deg > 0 ? 'right' : 'left', lm = landmark(t.at[0], t.at[1], null);
      t.kind = side; t.text = (t.ad < 58 ? 'Keep ' + side : t.ad > 128 ? 'Turn sharp ' + side : 'Turn ' + side) + (lm ? ' at ' + short(lm) : '');
    }
    // where the door is, seen from the last metres of the walk
    const e = P[P.length - 1], b = pointAt(r, Math.max(0, r.len - 6)), hd = Math.atan2(e[0] - b[0], -(e[1] - b[1]));
    const goal = dest.door !== 'near' && dest.e && Math.hypot(dest.e[0] - e[0], dest.e[1] - e[1]) > 0.8 ? dest.e : [dest.x, dest.z];
    let rel = Math.atan2(goal[0] - e[0], -(goal[1] - e[1])) - hd; rel = Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI;
    const where = Math.abs(rel) < 40 ? 'straight ahead' : Math.abs(rel) > 140 ? 'behind you' : rel > 0 ? 'on your right' : 'on your left';
    steps.push({ s: r.len, kind: 'arrive', text: dest.door === 'confirmed' ? 'The entrance of ' + short(dest) + ' is ' + where : dest.door === 'likely' ? 'The likely entrance of ' + short(dest) + ' is ' + where : cap(short(dest)) + ' is ' + where + '. Its door is not known yet, look for it nearby' });
    return steps;
  }

  // search: every word must appear in the destination's search text; numbers match with or without the dot
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/\bhs(?=[\s\d]|$)\s*/g, 'horsaal ');      // HS 37 = Hörsaal 37
  const index = data.dest.map((d) => ' ' + norm(d.q + ' ' + d.n) + ' ');
  function search(q, limit = 40) {
    const words = norm(q).split(/[\s,]+/).filter(Boolean), phrase = words.join(' '); const out = [];     // the words side by side, as in "Hörsaal 101", come first
    data.dest.forEach((d, i) => {
      let score = 0;
      for (const w of words) { const p = index[i].indexOf(w); if (p < 0) { score = -1; break; } score += (d.id.startsWith(w) || norm(d.n).startsWith(w)) ? 3 : 1; }
      if (score >= 0) out.push([score + (index[i].includes(' ' + phrase + ' ') ? 4 : 0), d]);
    });
    out.sort((a, b) => b[0] - a[0] || (a[1].id < b[1].id ? -1 : 1));
    return out.slice(0, limit).map((o) => o[1]);
  }
  const nodePos = (i) => ({ x: X(i), z: Z(i) });
  return { setBike(on) { onBike = on; }, data, region, outline: O, ground, route, distances, locate, pointAt, directions, search, nearestEdge, nodePos, short, polyDist, edges: { E, C, X, Z, m } };
}
