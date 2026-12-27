// Way-finding interface: search for a building, choose where you are, follow the route
// (directions, distance, small map), open the big map, play the walk as a preview.
import { DOOR } from './engine/doors.js';
const $ = (id) => document.getElementById(id);
const POPULAR = ['30.95', '01.13', '30.50', '30.21', '10.21', '50.34', '50.35', '11.40', '20.40', '10.50', '30.41', '10.91', '10.11', 'KOM'];
const ARROW = {
  left: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20v-7a4 4 0 00-4-4H5"/><path d="M9 5L5 9l4 4"/></svg>',
  right: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20v-7a4 4 0 014-4h9"/><path d="M15 5l4 4-4 4"/></svg>',
  up: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5"/><path d="M6 11l6-6 6 6"/></svg>',
  arrive: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0113 0C18.500 15.400 12 21 12 21z"/><circle cx="12" cy="10.500" r="2.300"/></svg>',
};
const fmtD = (m) => (m < 30 ? Math.max(1, Math.round(m)) + ' m' : m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km');
const fmtT = (m) => Math.max(1, Math.round(m / 80)) + ' min';          // 4.8 km/h

export function createUI({ nav, guide, signs, walker, audio, opts = {} }) {
  const D = nav.data.dest, st = walker.st, byId = new Map(D.map((d) => [d.id, d]));
  let route = null, dest = null, steps = [], hint = 0, offT = 0, arrived = false, acc = 0, mode = 'to', dists = null, fromName = '', mapT = 0;
  const tipEl = $('tip'); let tipTimer = 0, stood = null, hereT = 9, outT = 0;
  // "From": the chosen spot while the visitor is still there, otherwise the nearest building
  function here() {
    if (stood && Math.hypot(st.x - stood[0], st.z - stood[1]) < 20) return fromName;
    let best = null; for (const d of D) { if (Math.abs(d.x - st.x) > 140 || Math.abs(d.z - st.z) > 140) continue; const q = nav.polyDist(d.p, st.x, st.z); if (!best || q < best.q) best = { q, d }; }
    return best ? (best.q < 25 ? 'At ' : 'Near ') + nav.short(best.d) : 'On campus';
  }
  const toast = (t, ms = 5000) => { tipEl.textContent = t; tipEl.classList.add('on'); clearTimeout(tipTimer); tipTimer = setTimeout(() => tipEl.classList.remove('on'), ms); };

  // the numbered building within r metres, and where the route goes on as seen by the visitor
  const building = (r) => { let best = null; for (const d of D) { if (Math.abs(d.x - st.x) > d.w + r || Math.abs(d.z - st.z) > d.w + r) continue; const q = nav.polyDist(d.p, st.x, st.z); if (q < r && (!best || q < best.q)) best = { q, d }; } return best && best.d; };
  function turnTo() {
    if (!route || arrived) return '';
    const loc = nav.locate(route, st.x, st.z, hint), p = nav.pointAt(route, Math.min(route.len, loc.s + 9)); let a = Math.atan2(p[0] - st.x, -(p[1] - st.z)) - st.bearing;
    a = Math.atan2(Math.sin(a), Math.cos(a)) * 180 / Math.PI; return Math.abs(a) < 35 ? 'ahead' : Math.abs(a) > 140 ? 'behind you' : a > 0 ? 'to your right' : 'to your left';
  }

  // where a way starts, seen from the visitor
  function side(way) {
    let i = 1; while (i < way.pts.length - 1 && way.cum[i] < 5) i++;
    const p = way.pts[i]; let a = Math.atan2(p[0] - st.x, -(p[1] - st.z)) - st.bearing; a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) > 2.3 ? 'behind you' : a > 0.35 ? 'on your right' : a < -0.35 ? 'on your left' : 'ahead of you';
  }
  // the first metres of the way round a building towards where the visitor wanted to go, or from the edge of the map back to a path
  function openWay(edge) {
    const sb = Math.sin(st.bearing), cb = -Math.cos(st.bearing);
    for (const q of edge ? [-30, -50, -15] : [60, 40, 90, 25]) {
      const x = st.x + sb * q, z = st.z + cb * q; if (!nav.region.ok(x, z)) continue;
      const e = nav.nearestEdge(x, z, 2); if (!e) continue; const r = nav.route({ x: st.x, z: st.z }, e.t < 0.5 ? e.a : e.b);
      if (!r || r.len < 8 || r.len > 60 + Math.abs(q) * 5) continue;
      const pts = [r.pts[0]], cum = [0]; for (let i = 1; i < r.pts.length && cum[cum.length - 1] < 40; i++) { const a = r.pts[i - 1], b = r.pts[i], l = r.cum[i] - r.cum[i - 1], k = Math.min(1, (40 - cum[cum.length - 1]) / l); pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); cum.push(cum[cum.length - 1] + l * k); }
      return { pts, cum, len: cum[cum.length - 1] };
    }
    return null;
  }

  // ---------------------------------------------------------------- route
  function reroute(quiet) {
    if (!dest) return;
    const r = nav.route({ x: st.x, z: st.z }, dest.node);
    if (!r) { if (!quiet) toast('No walking route found from here.'); return; }
    route = r; steps = nav.directions(r, dest); guide.set(r, dest.e, dest.door); if (signs) signs.select(dest.id); hint = 0; offT = 0; arrived = r.len < 4; hud(true);
  }
  function setDest(d, quiet) {
    dest = d; walker.stop(); reroute(quiet);
    $('q').hidden = !!route; $('turn').hidden = !route; $('eta').hidden = !route; $('bPrev').textContent = 'Preview'; $('hud').classList.toggle('routing', !!route);
    if (route && !quiet && d.door === 'likely') toast('The entrance of ' + nav.short(d) + ' is our best guess. ' + (d.note || 'A mapped path ends there.'), 6500);
    if (route && !quiet && d.door === 'near') toast(d.sure ? 'The door of ' + nav.short(d) + ' is on a side that this 3D model closes off, such as a yard. The route takes you right next to the building.' : 'We do not know the door of ' + nav.short(d) + ' yet. The route takes you right next to the building.', 6500);
  }
  function clearRoute() { dest = route = null; steps = []; walker.stop(); guide.clear(); if (signs) signs.select(null); $('q').hidden = false; $('turn').hidden = true; $('eta').hidden = true; $('hud').classList.remove('routing'); }
  function hud(force) {
    if (!route) return;
    const loc = nav.locate(route, st.x, st.z, hint); hint = loc.i; guide.progress(loc.s);
    const left = Math.max(0, route.len - loc.s);
    if (!st.auto && loc.d > 18) { offT += 0.25; if (offT > 1.4) { reroute(true); return; } } else offT = 0;
    const was = arrived; arrived = left < 5.5;
    let next = steps.find((s) => s.s > loc.s + 1.5) || steps[steps.length - 1];
    const tT = $('turnT'), tD = $('turnD'), tI = $('turnI');
    let text, sub, icon;
    if (arrived) { text = 'You are at ' + nav.short(dest); sub = next.text; icon = 'arrive'; }
    else if (next.kind === 'arrive') { text = 'Straight on to ' + nav.short(dest); sub = fmtD(left) + ' · ' + next.text; icon = 'up'; }
    else { text = next.text; sub = 'in ' + fmtD(next.s - loc.s); icon = next.kind; }
    if (tT.textContent !== text) { tT.textContent = text; tI.innerHTML = ARROW[icon]; }
    if (tD.textContent !== sub) tD.textContent = sub;
    const eb = arrived ? 'Arrived' : fmtD(left) + ' · ' + fmtT(st.ride ? left / 3 : left); if ($('etaB').textContent !== eb) $('etaB').textContent = eb;
    const es = dest.id === 'KOM' ? dest.n : dest.n + (/^Building /.test(dest.n) ? '' : ' · ' + dest.id); if ($('etaS').textContent !== es) $('etaS').textContent = es;
    if (arrived && !was) { walker.stop(); $('bPrev').textContent = 'Preview'; }
    $('etaR').hidden = arrived;
  }
  $('end').onclick = clearRoute;
  $('bPrev').onclick = () => {
    if (!route) return;
    if (st.auto) { walker.stop(); $('bPrev').textContent = 'Preview'; return; }
    // the preview stops a few steps before the door, so that the entrance is in view
    const loc = nav.locate(route, st.x, st.z, hint), stop = Math.max(loc.s, route.len - 4.5), pts = [nav.pointAt(route, loc.s)];
    for (let i = loc.i + 1; i < route.pts.length && route.cum[i] < stop; i++) pts.push(route.pts[i]);
    // a short route is walked at a brisk pace; a long one is flown through, so that no preview takes much longer than 45 seconds
    pts.push(nav.pointAt(route, stop)); walker.follow(pts, Math.min(16, Math.max(st.ride ? 6.5 : 4.2, (stop - loc.s) / 45))); $('bPrev').textContent = 'Pause';
  };
  // straight to the end of the route: stand a few steps before the door and look at it
  $('bSkip').onclick = () => {
    if (!route) return;
    const p = nav.pointAt(route, Math.max(0, route.len - 4.5)), t = dest.e || [dest.x, dest.z];
    walker.teleport(p[0], p[1], Math.atan2(t[0] - p[0], -(t[1] - p[1]))); st.pitch = 0.1; walker.place(); hint = 0; hud(true);
    if (opts.far && opts.far(p[0], p[1])) toast('This part of the campus is still loading. Buildings appear in a moment.', 5000);
  };
  // on and off the bicycle; a route is worked out again, because a bicycle avoids steps
  function setRide(on) {
    if (on === st.ride) return; walker.ride(on); nav.setBike(on); $('bBike').setAttribute('aria-pressed', on); if (opts.onRide) opts.onRide(on);
    if (st.auto) { walker.stop(); $('bPrev').textContent = 'Preview'; } if (dest) reroute(true);
    if (on && !rode) { rode = true; toast(matchMedia('(pointer:fine)').matches ? 'W to ride, A and D to steer, S to brake. B gets you off the bike.' : 'Push forward to ride, left or right to steer, back to brake.', 5000); }
  }
  let rode = false; $('bBike').onclick = () => setRide(!st.ride);
  addEventListener('keydown', (e) => { if (e.code === 'KeyB' && st.on && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|TEXTAREA/.test(e.target.tagName || '')) setRide(!st.ride); });
  $('bSnd').onclick = () => { $('bSnd').setAttribute('aria-pressed', audio.toggle()); };

  // ---------------------------------------------------------------- search sheet
  const sheet = $('sheet'), qi = $('qi'), res = $('res');
  function openSheet(m) {
    mode = m; sheet.hidden = false; qi.value = ''; dists = nav.distances({ x: st.x, z: st.z });
    $('from').hidden = m !== 'to'; $('fromT').textContent = here();
    qi.placeholder = m === 'to' ? 'e.g. 30.95, Audimax, Gerthsen' : 'Where are you? Building number or name';
    list(); if (matchMedia('(pointer:fine)').matches) qi.focus();
  }
  const closeSheet = () => { sheet.hidden = true; qi.blur(); };
  function list() {
    const q = qi.value.trim(); let items;
    if (q) items = nav.search(q); else { const pop = POPULAR.map((i) => byId.get(i)).filter(Boolean); items = [...pop, ...D.filter((d) => !POPULAR.includes(d.id)).sort((a, b) => (a.id < b.id ? -1 : 1))]; }
    res.textContent = '';
    if (mode === 'from' && !q) {
      if (navigator.geolocation) res.append(row({ no: 'GPS', n: "Use my phone's location", s: 'Works outdoors on campus' }, locate));
      res.append(row({ no: 'Map', n: 'Pick my spot on the map', s: 'Tap where you are standing' }, () => { closeSheet(); openMap(true); }));
    }
    if (!items.length) { const li = document.createElement('li'); li.className = 'hint'; li.textContent = 'Nothing found. Try the building number, such as 30.95, or part of the name.'; res.append(li); return; }
    for (const d of items) {
      const w = dists ? dists[d.node] : NaN;
      res.append(row({ no: d.id === 'KOM' ? '' : d.id, n: d.n, s: [d.s.replace(/^Building [0-9.a-z]+( · )?/, ''), d.door === 'confirmed' ? '' : DOOR[d.door]].filter(Boolean).join(' · ') || DOOR.confirmed, ds: mode === 'to' && isFinite(w) ? fmtD(w) + '\n' + fmtT(w) : '' }, () => pick(d)));
    }
  }
  function row(o, fn) {
    const li = document.createElement('li'), b = document.createElement('button'); b.className = 'row';
    const no = document.createElement('span'); no.className = 'no'; no.textContent = o.no;
    const nm = document.createElement('span'); nm.className = 'nm'; const t = document.createElement('b'); t.textContent = o.n; const s = document.createElement('span'); s.textContent = o.s; nm.append(t, s);
    b.append(no, nm);
    if (o.ds) { const ds = document.createElement('span'); ds.className = 'ds'; ds.style.whiteSpace = 'pre'; ds.textContent = o.ds; b.append(ds); }
    b.onclick = fn; li.append(b); return li;
  }
  function standAt(x, z, name, face) {
    const e = nav.nearestEdge(x, z, 2, true) || nav.nearestEdge(x, z, 4); if (!e || e.d > 90) return false;
    const free = nav.ground.ok(x, z), px = free ? x : e.px, pz = free ? z : e.pz;      // on open ground stay put, otherwise go to the nearest path
    walker.teleport(px, pz, face); fromName = name; stood = [px, pz]; hereT = 9; if (opts.far && opts.far(px, pz)) toast('This part of the campus is still loading. Buildings appear in a moment.', 5000);
    if (dest) { reroute(true); if (route && route.pts[1]) { const p = route.pts[Math.min(route.pts.length - 1, 2)]; st.bearing = Math.atan2(p[0] - st.x, -(p[1] - st.z)); walker.place(); } }
    return true;
  }
  function pick(d) {
    closeSheet();
    if (mode === 'to') { setDest(d); return; }
    const p = nav.nodePos(d.node); standAt(p.x, p.z, d.n, Math.atan2(p.x - d.x, -(p.z - d.z)));
    toast('You are now at ' + nav.short(d) + '.', 3000);
    if (!dest) openSheet('to');
  }
  function locate() {
    toast('Asking your phone for its location…', 8000);
    navigator.geolocation.getCurrentPosition((p) => {
      const g = nav.data.geo, dl = p.coords.longitude - g[0], dp = p.coords.latitude - g[1], x = g[2] * dl + g[3] * dp, z = g[4] * dl + g[5] * dp, b = nav.data.box;
      const e = x > b[0] && x < b[2] && z > b[1] && z < b[3] && nav.nearestEdge(x, z, 3);
      if (!e || e.d > 60) { toast('Your phone reports a place outside Campus Süd. Pick your spot from the list or on the map.', 6500); return; }
      closeSheet(); standAt(x, z, 'My location'); toast('Placed you at your location (within about ' + Math.max(5, Math.round(p.coords.accuracy / 5) * 5) + ' m).', 5000);
      if (!dest) openSheet('to');
    }, () => toast('Location is not available here. Pick your spot from the list or on the map.', 6500), { enableHighAccuracy: true, timeout: 9000, maximumAge: 15000 });
  }
  $('qTo').onclick = () => openSheet('to'); $('qFrom').onclick = () => openSheet('from'); $('sBack').onclick = () => { if (mode === 'from') openSheet('to'); else closeSheet(); };
  $('fromB').onclick = () => openSheet('from'); qi.oninput = list;

  // ---------------------------------------------------------------- maps
  const cs = getComputedStyle(document.documentElement), AC = cs.getPropertyValue('--ac').trim() || '#7fd3c4';
  // draws the campus around (cx, cz); rot = visitor's bearing for a heading-up map, 0 for north-up
  function draw(cv, cx, cz, scale, rot, big) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const c = Math.cos(rot), s = Math.sin(rot), ox = w / 2, oy = big ? h / 2 : h * 0.6;
    const T = (x, z) => [ox + ((x - cx) * c + (z - cz) * s) * scale, oy + (-(x - cx) * s + (z - cz) * c) * scale];
    const R = Math.hypot(w, h) / 2 / scale + 30;
    // the walkable campus, a little lighter than what lies outside
    const O = nav.outline; g.beginPath(); for (let i = 0; i < O.length; i += 2) { const q = T(O[i], O[i + 1]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.closePath();
    g.fillStyle = 'rgba(127,170,150,.10)'; g.fill(); g.strokeStyle = 'rgba(243,245,244,.35)'; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.stroke(); g.setLineDash([]);
    // buildings
    for (const d of D) {
      if (Math.abs(d.x - cx) > R + d.w || Math.abs(d.z - cz) > R + d.w) continue;
      g.beginPath(); for (let i = 0; i < d.p.length; i += 2) { const q = T(d.p[i] / 10, d.p[i + 1] / 10); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.closePath();
      g.fillStyle = d === dest ? 'rgba(127,211,196,.55)' : 'rgba(150,170,182,.34)'; g.fill();
    }
    // paths
    const { E, C, X, Z, m } = nav.edges; g.lineCap = 'round';
    for (const pass of [1, 0]) {
      g.beginPath();
      for (let e = 0; e < m; e++) {
        if ((C[e] === 1) !== !!pass) continue; const a = E[e * 2], b = E[e * 2 + 1], ax = X(a), az = Z(a);
        if (Math.abs(ax - cx) > R || Math.abs(az - cz) > R) continue;
        const p = T(ax, az), q = T(X(b), Z(b)); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
      }
      g.strokeStyle = pass ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.30)'; g.lineWidth = pass ? Math.max(2, 5 * scale) : Math.max(1, 1.6 * scale); g.stroke();
    }
    if (guide.hinting) {                                                  // the open way after being blocked
      g.beginPath(); guide.hinting.pts.forEach((p, i) => { const q = T(p[0], p[1]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
      g.strokeStyle = '#ffc861'; g.lineWidth = big ? 4 : 3.5; g.lineJoin = 'round'; g.stroke();
    }
    if (route) {
      g.beginPath(); route.pts.forEach((p, i) => { const q = T(p[0], p[1]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
      g.strokeStyle = AC; g.lineWidth = big ? 4 : 3.5; g.lineJoin = 'round'; g.stroke();
      const e = route.pts[route.pts.length - 1], q = T(e[0], e[1]); g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 7); g.fillStyle = '#0d6f64'; g.fill();
    }
    if (big && scale > 0.75) {
      g.font = '600 12px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(243,245,244,.9)';
      for (const d of D) { if (d.id === 'KOM' || d.w * scale < 26) continue; const q = T(d.x, d.z); if (q[0] > -20 && q[0] < w + 20 && q[1] > -10 && q[1] < h + 10) g.fillText(d.id, q[0], q[1]); }
    }
    // the visitor
    const p = T(st.x, st.z), a = st.bearing - rot; g.save(); g.translate(p[0], p[1]); g.rotate(a);
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4.5); g.lineTo(-7, 8); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5; g.fill(); g.stroke(); g.restore();
    if (!big) {                                                           // north mark on the rim
      const r = w / 2 - 11, nx = w / 2 + Math.sin(-rot) * r, ny = h / 2 - Math.cos(-rot) * r; g.font = '600 13px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(243,245,244,.85)'; g.fillText('N', nx, ny);
    }
    return T;
  }
  const mini = $('mini'), big = $('big'), mapv = $('mapv');
  const view = { x: 0, z: 0, s: 1 }; let picking = false;
  function fit() {
    const w = big.clientWidth || innerWidth, h = big.clientHeight || innerHeight * 0.6; let x0, x1, z0, z1;
    if (route) { x0 = x1 = st.x; z0 = z1 = st.z; for (const p of route.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } }
    else { x0 = st.x - 170; x1 = st.x + 170; z0 = st.z - 170; z1 = st.z + 170; }
    view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2; view.s = Math.max(0.25, Math.min(3, Math.min(w / (x1 - x0 + 90), h / (z1 - z0 + 90))));
  }
  function openMap(pickSpot) {
    picking = !!pickSpot; mapv.hidden = false; $('pick').hidden = !picking;
    $('mTitle').textContent = route ? 'To ' + nav.short(dest) : 'Campus Süd'; $('mHere').textContent = picking ? 'Cancel' : "I'm here…";
    const ol = $('steps'); ol.textContent = ''; ol.hidden = !route || picking;
    if (route) for (const sp of steps) { const li = document.createElement('li'), a = document.createElement('span'); a.textContent = fmtD(sp.s); const t = document.createElement('div'); t.textContent = sp.kind === 'arrive' ? 'Arrive. ' + sp.text + '.' : sp.text + '.'; li.append(a, t); ol.append(li); }
    requestAnimationFrame(() => { fit(); draw(big, view.x, view.z, view.s, 0, true); });
  }
  const closeMap = () => { mapv.hidden = true; picking = false; };
  $('mBack').onclick = closeMap; mini.onclick = () => openMap(false); mini.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') openMap(false); };
  $('mHere').onclick = () => openMap(!picking);
  // big map: drag to move, pinch or wheel to zoom, tap a building to go there (or your spot when picking)
  const ptr = new Map(); let moved = 0, pinch = 0;
  const redraw = () => draw(big, view.x, view.z, view.s, 0, true);
  big.addEventListener('pointerdown', (e) => { big.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; });
  big.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
    if (ptr.size === 1) { moved += Math.abs(dx) + Math.abs(dy); view.x -= dx / view.s; view.z -= dy / view.s; }
    else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.s = Math.max(0.2, Math.min(5, view.s * d / pinch)); pinch = d; moved = 99; }
    redraw();
  });
  const upMap = (e) => {
    const had = ptr.delete(e.pointerId); pinch = 0;
    if (!had || e.type !== 'pointerup' || moved > 8 || ptr.size) return;
    const r = big.getBoundingClientRect(), x = view.x + (e.clientX - r.left - r.width / 2) / view.s, z = view.z + (e.clientY - r.top - r.height / 2) / view.s;
    if (picking) {
      if (standAt(x, z, 'Spot on the map')) { closeMap(); toast('Placed you there. Drag to look around.', 3500); if (!dest) openSheet('to'); } else toast('No path near that spot. Tap closer to a path.');
      return;
    }
    const hit = D.find((d) => Math.abs(d.x - x) < d.w && Math.abs(d.z - z) < d.w && nav.polyDist(d.p, x, z) === 0);
    if (hit) { setDest(hit); closeMap(); }
  };
  big.addEventListener('pointerup', upMap); big.addEventListener('pointercancel', upMap);
  big.addEventListener('wheel', (e) => { e.preventDefault(); view.s = Math.max(0.2, Math.min(5, view.s * Math.exp(-e.deltaY * 0.0015))); redraw(); }, { passive: false });

  // ---------------------------------------------------------------- frame tick
  function tick(dt) {
    acc += dt; mapT += dt; hereT += dt; outT += dt; guide.tick(dt);
    // a way out, whatever happened: nobody stays inside a building
    if (outT > 0.6) { outT = 0; if (!st.auto && !nav.ground.ok(st.x, st.z)) { const q = nav.ground.nearest(st.x, st.z, 200); if (q) { walker.teleport(q[0], q[1]); toast('That spot is inside a building. You are back outside.', 3500); if (dest) reroute(true); } } }
    if (hereT > 1) { hereT = 0; const t = here(); if ($('qFromT').textContent !== t) $('qFromT').textContent = t; }
    if (acc > 0.25) { acc = 0; hud(); }
    if (mapT > 0.1 && mapv.hidden && sheet.hidden) { mapT = 0; draw(mini, st.x, st.z, mini.clientWidth / 150, st.bearing, false); }
  }
  // link of the form  #to=30.95&from=01.13
  function fromHash() {
    const m = /[#&]to=([^&]+)/.exec(location.hash), f = /[#&]from=([^&]+)/.exec(location.hash);
    const fd = f && byId.get(decodeURIComponent(f[1])), td = m && byId.get(decodeURIComponent(m[1]));
    if (fd) { const p = nav.nodePos(fd.node); standAt(p.x, p.z, fd.n, Math.atan2(p.x - fd.x, -(p.z - fd.z))); }
    if (td) setDest(td, true);
    return !!td;
  }
  return {
    tick, toast, setDest, clearRoute, openSheet, openMap, fromHash, standAt,
    onManual() { $('bPrev').textContent = 'Preview'; },
    // why the visitor cannot walk on, and the open way: drawn on the ground, not only said
    onBlocked(what) {
      if (route && !arrived) reroute(true);                                  // the green line now starts at the visitor's feet
      const way = turnTo(), open = !way && openWay(what === 'edge'); if (open) guide.hint(open);
      const go = way ? 'Follow the green line' + (way === 'ahead' ? '.' : ' ' + way + '.') : open ? 'The arrows ' + side(open) + ' show the open way.' : '';
      if (what === 'edge') { toast('The campus map ends here. ' + (go || 'Turn around to keep exploring.'), 4500); return; }
      const d = building(4), name = d ? nav.short(d) : 'This building';
      toast(name[0].toUpperCase() + name.slice(1) + ' is in the way. ' + (go || 'Walk around it.'), 4500);
    },
    onArrive() { if (dest) { const t = dest.e || [dest.x, dest.z]; st.bearing = Math.atan2(t[0] - st.x, -(t[1] - st.z)); st.pitch = 0.1; walker.place(); } hud(true); },
    get route() { return route; }, get dest() { return dest; }, byId,
  };
}
