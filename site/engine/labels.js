// Names the building the visitor is looking at: a ray along the view direction is walked
// across the map and the first building outline it enters is shown.
// labels: [{ n, r, x, z, h, w, p: outline as flat array in decimetres }]
export function createLabels(el, labels) {
  let cur = -2, t = 0;
  const nameEl = el.querySelector('b'), subEl = el.querySelector('span');
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const az = p[j + 1] / 10, bz = p[i + 1] / 10; if ((az > z) !== (bz > z) && x < (p[i] - p[j]) / 10 * (z - az) / (bz - az) + p[j] / 10) c = !c; } return c; };
  function update(dt, st, eyeY) {
    t += dt; if (t < 0.2) return; t = 0;
    let best = -1;
    if (st.pitch > -0.6) {
      const fx = Math.sin(st.bearing), fz = -Math.cos(st.bearing), near = [];
      for (let i = 0; i < labels.length; i++) { const L = labels[i], dx = L.x - st.x, dz = L.z - st.z, along = dx * fx + dz * fz; if (along > -L.w && along < 130 + L.w && Math.abs(dx * fz - dz * fx) < L.w) near.push(i); }
      scan: for (let d = 1.5; d < 130; d += d < 40 ? 1.5 : 3) {
        const x = st.x + fx * d, z = st.z + fz * d;
        for (const i of near) { const L = labels[i]; if (Math.abs(L.x - x) < L.w && Math.abs(L.z - z) < L.w && inside(L.p, x, z)) { if (st.pitch < Math.atan2(L.h - eyeY, d) + 0.45) best = i; break scan; } }
      }
    }
    if (best !== cur) {
      cur = best;
      if (best < 0) el.classList.remove('on');
      else { nameEl.textContent = labels[best].n; subEl.textContent = labels[best].r || ''; el.classList.add('on'); }
    }
  }
  return { update, current: () => (cur >= 0 ? labels[cur].n : '') };
}
