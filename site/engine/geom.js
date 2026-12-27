// Small mesh builder: accumulates coloured, lit triangles from simple primitives and
// turns them into one BufferGeometry (one draw call). All coordinates are world metres.
import * as T from 'three';

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.m = null; }
  // optional transform applied to everything that follows (THREE.Matrix4 or null)
  xf(m) { this.m = m; return this; }
  get tris() { return this.p.length / 9; }
  _v(x, y, z, nx, ny, nz, col, u, v) {
    if (this.m) {
      const e = this.m.elements;
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      const NX = e[0] * nx + e[4] * ny + e[8] * nz, NY = e[1] * nx + e[5] * ny + e[9] * nz, NZ = e[2] * nx + e[6] * ny + e[10] * nz;
      x = X; y = Y; z = Z; const l = Math.hypot(NX, NY, NZ) || 1; nx = NX / l; ny = NY / l; nz = NZ / l;
    }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2], col[3] ?? 1); this.u.push(u || 0, v || 0);
  }
  // triangle with flat normal (or given normals)
  tri(a, b, c, col, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const q = uv || [[0, 0], [0, 0], [0, 0]];
    this._v(a[0], a[1], a[2], nx, ny, nz, a[3] || col, q[0][0], q[0][1]);
    this._v(b[0], b[1], b[2], nx, ny, nz, b[3] || col, q[1][0], q[1][1]);
    this._v(c[0], c[1], c[2], nx, ny, nz, c[3] || col, q[2][0], q[2][1]);
    return this;
  }
  // quad a,b,c,d counter-clockwise seen from the front; uv optional [[u,v]x4]
  quad(a, b, c, d, col, uv) {
    const q = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.tri(a, b, c, col, [q[0], q[1], q[2]]); this.tri(a, c, d, col, [q[0], q[2], q[3]]); return this;
  }
  // two-sided quad
  quad2(a, b, c, d, col, uv) { this.quad(a, b, c, d, col, uv); this.quad(d, c, b, a, col, uv && [uv[3], uv[2], uv[1], uv[0]]); return this; }
  // axis-aligned box centred at (x,y,z) rotated by ry around the vertical axis; faces: bit mask to skip (1 bottom, 2 top)
  box(x, y, z, w, h, d, col, ry = 0, skip = 0, colTop) {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2, y0 = y - h / 2, y1 = y + h / 2;
    const P = (lx, lz, yy) => [x + lx * c + lz * s, yy, z - lx * s + lz * c];
    const a = P(-hw, -hd, y0), b = P(hw, -hd, y0), e = P(hw, hd, y0), f = P(-hw, hd, y0), a1 = P(-hw, -hd, y1), b1 = P(hw, -hd, y1), e1 = P(hw, hd, y1), f1 = P(-hw, hd, y1);
    this.quad(b, a, a1, b1, col); this.quad(e, b, b1, e1, col); this.quad(f, e, e1, f1, col); this.quad(a, f, f1, a1, col);
    if (!(skip & 2)) this.quad(a1, f1, e1, b1, colTop || col);
    if (!(skip & 1)) this.quad(a, b, e, f, col);
    return this;
  }
  // cylinder / cone frustum along +y from y0 to y1; smooth normals; caps: 1 bottom, 2 top
  cyl(x, y0, z, y1, r0, r1, seg, col, caps = 2, col1) {
    const c1 = col1 || col;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), cc = Math.cos(a1), ss = Math.sin(a1);
      const A = [x + c0 * r0, y0, z + s0 * r0], B = [x + cc * r0, y0, z + ss * r0], C = [x + cc * r1, y1, z + ss * r1], D = [x + c0 * r1, y1, z + s0 * r1];
      const k = (r0 - r1) / (y1 - y0);
      this._v(...A, c0, k, s0, col); this._v(...C, cc, k, ss, c1); this._v(...B, cc, k, ss, col);
      this._v(...A, c0, k, s0, col); this._v(...D, c0, k, s0, c1); this._v(...C, cc, k, ss, c1);
      if (caps & 2) this.tri([x, y1, z], C, D, c1);
      if (caps & 1) this.tri([x, y0, z], A, B, col);
    }
    return this;
  }
  // tube between two points with radii (for branches, poles, bike frames); smooth normals
  tube(a, b, r0, r1, seg, col, col1) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
    let ux = -d[2], uy = 0, uz = d[0]; let ul = Math.hypot(ux, uz); if (ul < 1e-4) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul;
    const vx = d[1] * uz - d[2] * uy, vy = d[2] * ux - d[0] * uz, vz = d[0] * uy - d[1] * ux, c1 = col1 || col;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), cc = Math.cos(a1), ss = Math.sin(a1);
      const n0 = [ux * c0 + vx * s0, uy * c0 + vy * s0, uz * c0 + vz * s0], n1 = [ux * cc + vx * ss, uy * cc + vy * ss, uz * cc + vz * ss];
      const A = [a[0] + n0[0] * r0, a[1] + n0[1] * r0, a[2] + n0[2] * r0], B = [a[0] + n1[0] * r0, a[1] + n1[1] * r0, a[2] + n1[2] * r0];
      const C = [b[0] + n1[0] * r1, b[1] + n1[1] * r1, b[2] + n1[2] * r1], D = [b[0] + n0[0] * r1, b[1] + n0[1] * r1, b[2] + n0[2] * r1];
      this._v(...A, ...n0, col); this._v(...B, ...n1, col); this._v(...C, ...n1, c1);
      this._v(...A, ...n0, col); this._v(...C, ...n1, c1); this._v(...D, ...n0, c1);
    }
    return this;
  }
  // flat horizontal disc facing up
  disc(x, y, z, r, seg, col) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
      this.tri([x, y, z], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], col);
    }
    return this;
  }
  // vertical wall along a polyline [[x,z],...] from y0 to y1; the front faces the right-hand side of the walking direction
  wall(pts, y0, y1, col, twoSided) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const A = [a[0], y0, a[1]], B = [b[0], y0, b[1]], C = [b[0], y1, b[1]], D = [a[0], y1, a[1]];
      twoSided ? this.quad2(A, B, C, D, col) : this.quad(A, B, C, D, col);
    }
    return this;
  }
  // horizontal convex polygon [[x,z],...] at height y facing up (or down)
  poly(pts, y, col, down) {
    for (let i = 1; i + 1 < pts.length; i++) {
      const a = [pts[0][0], y, pts[0][1]], b = [pts[i][0], y, pts[i][1]], c = [pts[i + 1][0], y, pts[i + 1][1]];
      // pts are given clockwise seen from above (x east, z south) -> normal up needs a,c,b
      const up = ((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) < 0;   // true if a,b,c faces up
      if (up !== !!down) this.tri(a, b, c, col); else this.tri(a, c, b, col);
    }
    return this;
  }
  build() {
    const g = new T.BufferGeometry(), n = this.p.length / 3;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3));
    const nn = new Int8Array(n * 3); for (let i = 0; i < n * 3; i++) nn[i] = Math.round(Math.max(-1, Math.min(1, this.n[i])) * 127);
    g.setAttribute('normal', new T.BufferAttribute(nn, 3, true));
    const cc = new Uint8Array(n * 4); for (let i = 0; i < n * 4; i++) cc[i] = Math.round(Math.max(0, Math.min(1, this.c[i])) * 255);
    g.setAttribute('aC', new T.BufferAttribute(cc, 4, true));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.u), 2));
    g.computeBoundingSphere();
    this.p = this.n = this.c = this.u = null;
    return g;
  }
}

// colour helper: '#rrggbb' -> [r,g,b] 0..1 (sRGB values, the shaders linearise)
export const hex = (h, a = 1) => { const v = parseInt(h.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255, a]; };
export const shadeCol = (c, k, a) => [c[0] * k, c[1] * k, c[2] * k, a ?? c[3] ?? 1];

// deterministic random numbers
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
