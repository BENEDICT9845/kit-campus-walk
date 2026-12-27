// First-person walking: drag to look (with a little momentum), left-thumb stick or WASD to
// walk, tap/click the ground to stroll there, or follow a route on its own (preview).
// Movement slides along colliders (wall segments in a spatial grid, round posts) and along the
// outline of the walkable region. Being stopped for a moment is reported, so the app can say why.
import * as T from 'three';

// Wall segments [ax, az, bx, bz] in a hash grid, so thousands of them cost nothing per step.
export function segmentGrid(segs, cell = 8) {
  const map = new Map(), key = (i, j) => i * 4096 + j;
  segs.forEach((s, n) => {
    const i0 = Math.floor((Math.min(s[0], s[2]) - 1) / cell), i1 = Math.floor((Math.max(s[0], s[2]) + 1) / cell);
    const j0 = Math.floor((Math.min(s[1], s[3]) - 1) / cell), j1 = Math.floor((Math.max(s[1], s[3]) + 1) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let a = map.get(k); if (!a) map.set(k, a = []); a.push(n); }
  });
  const none = [];
  const at = (x, z) => map.get(key(Math.floor(x / cell), Math.floor(z / cell))) || none;
  return { segs, at };
}

export function createWalker({ canvas, camera, stickEl, start, region, colliders, eye = 1.65, onStep, onArrive, onManual, onBlocked }) {
  // bearing: compass radians (0 north = -z, east = +x); pitch: radians up
  const st = { x: start.x, z: start.z, bearing: start.bearing, pitch: start.pitch || 0, vb: 0, vp: 0, vx: 0, vz: 0, go: null, on: false, bob: 0, moved: 0, run: false, auto: null, speed: 0, lookAge: 9 };
  const key = Object.create(null);
  let joy = null, look = null, grid = segmentGrid(colliders.walls || []), runK = 0, foot = 0, fov0 = camera.fov, edgeT = 0, wallT = 0, quiet = 0;
  const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3(), ndc = new T.Vector2();
  const PMIN = -1.05, PMAX = 1.45;
  const manual = () => { if (st.auto) { st.auto = null; onManual && onManual(); } };

  const down = (e) => {
    if (!st.on) return;
    canvas.setPointerCapture?.(e.pointerId);
    const o = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, m: 0, dx: 0, dy: 0 };
    const r = canvas.getBoundingClientRect();
    if (e.pointerType !== 'mouse' && e.clientX < r.left + r.width * 0.42 && e.clientY > r.top + r.height * 0.45 && !joy) {
      joy = o; if (stickEl) { stickEl.style.display = 'block'; stickEl.style.left = o.x + 'px'; stickEl.style.top = o.y + 'px'; stickEl.firstElementChild.style.transform = ''; }
    } else if (!look) { look = o; st.vb = st.vp = 0; }
  };
  const move = (e) => {
    for (const o of [joy, look]) if (o && o.id === e.pointerId) {
      const dx = e.clientX - o.x, dy = e.clientY - o.y; o.m += Math.abs(dx) + Math.abs(dy); o.x = e.clientX; o.y = e.clientY;
      if (o === look && o.m > 5) {
        const k = 0.0042 * (fov0 / 60);
        st.bearing -= dx * k; st.pitch = Math.max(PMIN, Math.min(PMAX, st.pitch + dy * k)); st.lookAge = 0;
        o.dx = o.dx * 0.5 + dx * k * 0.5; o.dy = o.dy * 0.5 + dy * k * 0.5; o.tm = e.timeStamp;
      }
      if (o === joy) {
        const a = o.x - o.x0, b = o.y - o.y0, l = Math.hypot(a, b), k = l > 46 ? 46 / l : 1; o.jx = a * k / 46; o.jy = b * k / 46;
        if (stickEl) stickEl.firstElementChild.style.transform = `translate(${a * k}px,${b * k}px)`;
        if (l > 8) { st.go = null; manual(); }
      }
    }
  };
  const up = (e) => {
    for (const o of [joy, look]) if (o && o.id === e.pointerId) {
      if (e.type === 'pointerup' && o.m < 8 && e.timeStamp - o.t < 400) tap(e.clientX, e.clientY);     // event times, so slow frames do not break taps
      if (o === joy) { joy = null; if (stickEl) stickEl.style.display = 'none'; }
      else { if (o.tm && e.timeStamp - o.tm < 80) { st.vb = -o.dx * 60; st.vp = o.dy * 60; } look = null; }
    }
  };
  function tap(cx, cy) {
    const r = canvas.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(ground, hit)) return;
    const d = Math.hypot(hit.x - st.x, hit.z - st.z); if (d > 60 || d < 0.3) return;
    manual(); st.go = { x: hit.x, z: hit.z, stuck: 0 };
  }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { if (!st.on) return; e.preventDefault(); st.bearing += e.deltaX * 0.002; st.pitch = Math.max(PMIN, Math.min(PMAX, st.pitch - e.deltaY * 0.0015)); st.lookAge = 0; }, { passive: false });
  const kd = (e) => { if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName || '')) return; key[e.code] = 1; if (/^Arrow|^Space$/.test(e.code)) e.preventDefault(); };
  const ku = (e) => { key[e.code] = 0; }, blur = () => { for (const k in key) key[k] = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);

  // collision: push out of round posts and away from wall segments
  function resolve(x, z) {
    const R = 0.38;
    for (let it = 0; it < 2; it++) {
      for (const c of colliders.posts) { const dx = x - c[0], dz = z - c[1]; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const d = Math.hypot(dx, dz), m = c[2] + R; if (d < m && d > 1e-4) { x = c[0] + dx / d * m; z = c[1] + dz / d * m; } }
      for (const n of grid.at(x, z)) {
        const s = grid.segs[n], ax = s[0], az = s[1], ex = s[2] - ax, ez = s[3] - az, l2 = ex * ex + ez * ez || 1e-9;
        let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = ax + ex * t, pz = az + ez * t, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), m = R + 0.25;
        if (d < m && d > 1e-4) { x = px + dx / d * m; z = pz + dz / d * m; }
      }
    }
    return [x, z];
  }

  function step(dt) {
    st.lookAge += dt; quiet -= dt;
    // look momentum
    if (!look) {
      st.bearing += st.vb * dt; st.pitch = Math.max(PMIN, Math.min(PMAX, st.pitch + st.vp * dt));
      const f = Math.exp(-dt * 5.5); st.vb *= f; st.vp *= f;
    }
    const turn = ((key.ArrowRight || 0) - (key.ArrowLeft || 0)); if (turn) { st.bearing += turn * dt * 1.5; st.lookAge = 0; }
    let a = 0, b = 0;
    if (joy && joy.jx !== undefined) { a = joy.jx; b = joy.jy; }
    a += (key.KeyD || 0) - (key.KeyA || 0); b += (key.KeyS || key.ArrowDown || 0) - (key.KeyW || key.ArrowUp || 0);
    const l = Math.hypot(a, b), sb = Math.sin(st.bearing), cb = Math.cos(st.bearing); let wx = 0, wz = 0, sp = 0, free = false;
    const running = st.run || key.ShiftLeft || key.ShiftRight;
    if (l > 0.08) {
      st.go = null; manual(); const m = Math.min(1, l); a /= l; b /= l;
      // forward = (sb, -cb), right = (cb, sb)
      wx = (a * cb - b * sb) * m; wz = (a * sb + b * cb) * m; sp = running ? 4.6 : 2.4;
    } else if (st.auto) {
      // follow the route: head for the next point, look a few metres ahead along the path
      const A = st.auto; let p = A.pts[A.i];
      while (p && Math.hypot(p[0] - st.x, p[1] - st.z) < Math.max(0.7, st.speed * dt * 1.6)) p = A.pts[++A.i];
      if (!p) { st.auto = null; onArrive && onArrive(); }
      else {
        const dx = p[0] - st.x, dz = p[1] - st.z, d = Math.hypot(dx, dz); wx = dx / d; wz = dz / d; free = true;
        // a fast preview slows down to walking pace for the last stretch before the door
        sp = Math.min(A.speed, 3.6 + (d + A.rest[A.i]) * 0.3);
        if (st.lookAge > 2.2) {
          let ahead = 7 + sp * 0.9, j = A.i, qx = st.x, qz = st.z, tx = p[0], tz = p[1];
          for (;;) { const q = A.pts[j]; if (!q) break; const s = Math.hypot(q[0] - qx, q[1] - qz); if (s >= ahead) { tx = qx + (q[0] - qx) * ahead / s; tz = qz + (q[1] - qz) * ahead / s; break; } ahead -= s; qx = q[0]; qz = q[1]; tx = qx; tz = qz; j++; }
          const want = Math.atan2(tx - st.x, -(tz - st.z)); let db = want - st.bearing; db = Math.atan2(Math.sin(db), Math.cos(db));
          st.bearing += db * Math.min(1, dt * (2.2 + sp * 0.12)); st.pitch += (0.02 - st.pitch) * Math.min(1, dt * 1.5);
        }
      }
    } else if (st.go) {
      const dx = st.go.x - st.x, dz = st.go.z - st.z, d = Math.hypot(dx, dz);
      if (st.go.stuck > 0.6 && d > 1.5) wallT = 9;                          // tapped something behind a wall: say so
      if (d < 0.25 || st.go.stuck > 0.6) st.go = null; else { wx = dx / d; wz = dz / d; sp = Math.min(running ? 4.6 : 2.6, 0.6 + d * 1.6); }
    }
    const tvx = wx * sp, tvz = wz * sp, acc = Math.min(1, dt * 9);
    st.vx += (tvx - st.vx) * acc; st.vz += (tvz - st.vz) * acc;
    const v = Math.hypot(st.vx, st.vz); st.speed = v;
    if (v > 0.01) {
      let nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
      if (!free) {
        [nx, nz] = resolve(nx, nz);
        const wall = Math.hypot(nx - st.x, nz - st.z) < v * dt * 0.3;    // pushing against something that does not give way
        const c = region.clamp(nx, nz); if (c[2]) [nx, nz] = region.clamp(c[0], c[1]);
        if (c[2] && !region.ok(nx, nz)) { nx = st.x; nz = st.z; }
        const held = Math.hypot(nx - st.x, nz - st.z) < v * dt * 0.8;
        edgeT = c[2] && held ? edgeT + dt : 0; wallT = wallT === 9 ? 9 : !c[2] && wall && v > 1 ? wallT + dt : 0;
      }
      const adv = Math.hypot(nx - st.x, nz - st.z);
      // tell the visitor what is in the way once, then stay quiet for a while
      if (quiet <= 0 && (edgeT > 0.5 || wallT > 0.9)) { quiet = 7; onBlocked && onBlocked(edgeT > 0.5 ? 'edge' : 'wall'); }
      if (wallT === 9) wallT = 0;
      if (st.go) st.go.stuck = adv < v * dt * 0.3 ? st.go.stuck + dt : 0;
      st.x = nx; st.z = nz; st.bob += adv * (1 - 0.22 * runK); st.moved += adv;
    }
    runK += ((v > 3.3 && !st.auto ? 1 : 0) - runK) * Math.min(1, dt * 4);
    // no head bob and no footsteps while a preview flies along faster than anyone can run
    const ph = st.bob * (st.auto ? 1.9 : 3.3), amp = (st.auto ? 0.012 : 0.022 + 0.03 * runK) * Math.min(1, v / 1.5) * (v > 6 ? Math.max(0, 1 - (v - 6) / 3) : 1);
    const f = Math.floor(ph / Math.PI); if (f !== foot) { foot = f; if (v > 0.5 && v < 6.5 && onStep) onStep(runK, v); }
    const fov = fov0 + 5 * runK; if (Math.abs(fov - camera.fov) > 0.08) { camera.fov = fov; camera.updateProjectionMatrix(); }
    place(Math.sin(ph) * amp, Math.sin(ph * 0.5) * (0.004 + 0.008 * runK) * Math.min(1, v / 1.5), dt);
  }
  let rig = null;
  function place(bob = 0, roll = 0, dt = 0) {
    if (rig) { rig(st, dt); return; }                                  // camera behind the figure
    camera.position.set(st.x, eye + bob, st.z);
    camera.rotation.order = 'YXZ'; camera.rotation.set(st.pitch, -st.bearing, roll);
    camera.updateMatrixWorld();
  }
  place();
  return {
    st, step, place,
    setWalls(segs) { grid = segmentGrid(segs); },
    setFov(v) { fov0 = v; },
    setRig(f) { rig = f; place(); }, near: (x, z) => grid.at(x, z).map((i) => grid.segs[i]),
    teleport(x, z, bearing) { manual(); st.x = x; st.z = z; st.vx = st.vz = 0; st.go = null; if (bearing !== undefined) st.bearing = bearing; st.pitch = 0.02; place(); },
    follow(pts, speed) { const rest = new Float32Array(pts.length + 1); for (let i = pts.length - 2; i >= 0; i--) rest[i] = rest[i + 1] + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); st.go = null; st.auto = { pts, i: 0, speed, rest }; st.lookAge = 9; },
    stop() { st.auto = null; st.go = null; },
    destroy() { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); },
  };
}
