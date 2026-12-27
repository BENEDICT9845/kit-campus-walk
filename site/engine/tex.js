// Procedural textures painted at load time on canvases (nothing is copied from photos).
import * as T from 'three';
import { rng } from './geom.js';

function finish(cv, { repeat = true, aniso = 4, mip = true, srgb = false } = {}) {
  const t = new T.CanvasTexture(cv);
  t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter;
  t.anisotropy = aniso; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.needsUpdate = true;
  return t;
}

// Tileable multi-channel noise, 256x256. R: fine grain, G: soft blotches (about 1/8 tile),
// B: sparse speckles, A: streaky wear. Used by nearly every material instead of shader noise.
export function noiseTexture(aniso = 4) {
  const S = 256, r = rng(1234), d = new Uint8Array(S * S * 4);
  const grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < n * n; i++) g[i] = r(); return g; };
  const samp = (g, n, x, y) => {            // periodic bilinear with smoothstep
    const fx = x * n / S, fy = y * n / S, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = g[(iy % n) * n + ix % n], b = g[(iy % n) * n + (ix + 1) % n], c = g[((iy + 1) % n) * n + ix % n], e = g[((iy + 1) % n) * n + (ix + 1) % n];
    return (a + (b - a) * tx) * (1 - ty) + (c + (e - c) * tx) * ty;
  };
  const g8 = grid(8), g16 = grid(16), g32 = grid(32), g64 = grid(64), g128 = grid(128), s4 = grid(4), st = grid(64);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const fine = samp(g128, 128, x, y) * 0.5 + samp(g64, 64, x, y) * 0.3 + r() * 0.2;
    const blot = samp(g8, 8, x, y) * 0.5 + samp(g16, 16, x, y) * 0.3 + samp(g32, 32, x, y) * 0.2;
    const sp = r() > 0.965 ? 0.3 + r() * 0.7 : 0;
    const streak = samp(s4, 4, x, y) * 0.5 + st[(y % 64) * 64 + ((x >> 3) % 64)] * 0.25 + samp(g32, 32, x * 4 % S, y) * 0.25;
    d[i] = fine * 255; d[i + 1] = blot * 255; d[i + 2] = sp * 255; d[i + 3] = streak * 255;
  }
  const t = new T.DataTexture(d, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// Leaf cluster atlas (2x2 cells). Each cell is a spray of small leaves on twigs with an
// alpha edge; rgb holds a neutral green variation that the tree shader tints per tree.
export function leafAtlas(aniso = 2) {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rng(77);
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * 256 + 128, oy = (cell >> 1) * 256 + 128;
    c.save(); c.beginPath(); c.rect(ox - 127, oy - 127, 254, 254); c.clip();
    // twigs
    c.strokeStyle = 'rgb(92,84,66)'; c.lineCap = 'round';
    const tips = [];
    const nb = 5 + cell;
    for (let b = 0; b < nb; b++) {
      const a = b / nb * 6.283 + r() * 0.9, len = 60 + r() * 52; let x = ox, y = oy; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 6; s++) { const aa = a + (r() - 0.5) * 1.0; x += Math.cos(aa) * len / 6; y += Math.sin(aa) * len / 6; c.lineTo(x, y); tips.push([x, y]); if (s > 1 && r() < 0.5) tips.push([x + (r() - 0.5) * 40, y + (r() - 0.5) * 40]); }
      c.stroke();
    }
    // many small leaves, darker ones first so lighter ones sit on top
    const n = 330;
    for (let i = 0; i < n; i++) {
      const tp = tips[Math.floor(r() * tips.length)], x = tp[0] + (r() - 0.5) * 30, y = tp[1] + (r() - 0.5) * 30;
      if (Math.hypot(x - ox, y - oy) > 120) continue;
      const sz = 5 + r() * 5.5, a = r() * 6.283, k = i / n, l = 0.62 + 0.38 * k + (r() - 0.5) * 0.18;
      const R = Math.round(Math.min(255, (120 + r() * 30) * l)), G = Math.round(Math.min(255, (150 + r() * 22) * l)), B = Math.round(Math.min(255, (78 + r() * 24) * l));
      c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = `rgb(${R},${G},${B})`;
      c.beginPath();
      for (let p = 0; p <= 10; p++) { const an = p / 10 * 6.283, rr = sz * (0.7 + 0.3 * Math.abs(Math.cos(an * 2.5))); p ? c.lineTo(Math.cos(an) * rr, Math.sin(an) * rr * 0.85) : c.moveTo(Math.cos(an) * rr, Math.sin(an) * rr * 0.85); }
      c.closePath(); c.fill();
      c.restore();
    }
    c.restore();
  }
  return finish(cv, { repeat: false, aniso, srgb: false });
}

// Grass blade tuft strip: 4 tufts side by side, alpha-tested.
export function grassTexture() {
  const W = 256, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = rng(99);
  c.lineCap = 'round';
  for (let t = 0; t < 4; t++) {
    for (let i = 0; i < 110; i++) {
      const x0 = t * 64 + 5 + r() * 54, h = (t === 3 ? 46 : 28) + r() * 60 * (0.4 + 0.6 * Math.sin((x0 - t * 64) / 64 * 3.14)), lean = (r() - 0.5) * 26, l = 0.5 + r() * 0.5;
      const dry = r() < (t === 2 ? 0.3 : 0.08);
      c.strokeStyle = dry ? `rgb(${160 * l | 0},${150 * l | 0},${90 * l | 0})` : `rgb(${70 * l | 0},${120 * l | 0},${40 * l | 0})`;
      c.lineWidth = 0.9 + r() * 1.1; c.beginPath(); c.moveTo(x0, H); c.quadraticCurveTo(x0 + lean * 0.2, H - h * 0.6, Math.max(t * 64 + 2, Math.min(t * 64 + 62, x0 + lean)), H - h); c.stroke();
    }
  }
  return finish(cv, { repeat: false, aniso: 2 });
}

// White text on transparent ground; parts = [[text, weight], ...]. Returns {texture, aspect}.
export function textTexture(parts, { height = 128, family = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif', color = '#fff', spacing = 0.02 } = {}) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), px = Math.round(height * 0.86);
  const font = w => `${w} ${px}px ${family}`;
  let w = 0; const ws = parts.map(([t, wt]) => { c.font = font(wt); const m = c.measureText(t).width + px * spacing * t.length; w += m; return m; });
  cv.width = Math.ceil(w + 8); cv.height = height; c.fillStyle = color; c.textBaseline = 'alphabetic';
  let x = 4;
  parts.forEach(([t, wt], i) => { c.font = font(wt); try { c.letterSpacing = (px * spacing) + 'px'; } catch (e) { /* older browsers */ } c.fillText(t, x, height * 0.84); x += ws[i]; });
  const tx = finish(cv, { repeat: false, aniso: 4 });
  return { texture: tx, aspect: cv.width / cv.height };
}

// Generic painter for small signs/posters: fn(ctx,w,h) draws; returns texture.
export function paint(w, h, fn, opts) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d'), w, h); return finish(cv, { repeat: false, ...opts }); }
