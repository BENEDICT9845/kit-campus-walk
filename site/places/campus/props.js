// Small things across the campus, each where OpenStreetMap has it: lamps, benches, bins, bike
// stands with parked bikes, picnic tables, flag poles. Built in squares of 128 m, so that only
// the squares near the visitor are drawn. Data: array "pr" of campus.bin (see wide/props.py).
import * as T from 'three';
import { Builder, hex, shadeCol, rng } from '../../engine/geom.js';
import { solidMaterial, decalMaterial } from '../../engine/shade.js';
import { paint } from '../../engine/tex.js';

const CELL = 128, SHOW = 230;
const GREY = hex('#4d5357'), GLOBE = hex('#f4f4f0'), GALV = hex('#8f979a'), GREEN = hex('#5f7d6e'), WOOD = hex('#8a6a4a'), DARK = hex('#2b2f33'), STEEL = hex('#7d8588');
const BIKES = ['#c9cbc9', '#23262a', '#7a2622', '#2a3f66', '#2f5a44', '#d8d4c8', '#1c1d1f', '#b8892c', '#3a6f8a', '#54585e'].map(h => hex(h));

// one bike from the side, pale frame so that the colour of each bike can be mixed in
function bikeTexture() {
  return paint(256, 160, (c) => {
    c.clearRect(0, 0, 256, 160); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#1b1b1c'; c.lineWidth = 7; for (const x of [52, 204]) { c.beginPath(); c.arc(x, 108, 44, 0, 6.3); c.stroke(); }
    c.strokeStyle = '#8d9294'; c.lineWidth = 1.2; for (const x of [52, 204]) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; c.beginPath(); c.moveTo(x, 108); c.lineTo(x + Math.cos(a) * 41, 108 + Math.sin(a) * 41); c.stroke(); }
    c.strokeStyle = '#f2f2f0'; c.lineWidth = 6.5; c.beginPath(); c.moveTo(52, 108); c.lineTo(88, 46); c.lineTo(170, 44); c.lineTo(116, 108); c.lineTo(52, 108); c.moveTo(88, 46); c.lineTo(116, 108); c.moveTo(170, 44); c.lineTo(204, 108); c.stroke();
    c.strokeStyle = '#2a2b2d'; c.lineWidth = 5; c.beginPath(); c.moveTo(88, 46); c.lineTo(83, 28); c.moveTo(170, 44); c.lineTo(164, 22); c.lineTo(182, 16); c.moveTo(116, 108); c.lineTo(124, 122); c.stroke();
    c.lineWidth = 8; c.beginPath(); c.moveTo(70, 27); c.lineTo(96, 27); c.stroke();
  }, { mip: true });
}

function lamp(B, x, z, road, rot) {
  if (road) {                                     // tall road lamp with its head over the carriageway
    const a = rot * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a), h = 8.2;
    B.cyl(x, 0, z, h, 0.09, 0.05, 6, GALV, 0); B.box(x + dx * 0.45, h, z + dz * 0.45, 0.24, 0.08, 1.0, hex('#9ba2a5'), -a);
  } else if (x > -200 && x < 112 && z > -130 && z < 112) {   // around the Forum and the library: white globe on a grey mast, 3.6 m (photos of 2009 to 2013)
    B.cyl(x, 0, z, 3.2, 0.055, 0.045, 6, GREY, 0); for (const [y0, y1, r0, r1] of [[3.17, 3.27, 0.09, 0.17], [3.27, 3.46, 0.17, 0.17], [3.46, 3.57, 0.17, 0.07]]) B.cyl(x, y0, z, y1, r0, r1, 8, GLOBE, y1 > 3.5 ? 2 : 0);
  } else {                                        // path lamp: slim green mast with a round head
    B.cyl(x, 0, z, 3.9, 0.06, 0.045, 6, GREEN, 0); B.cyl(x, 3.9, z, 4.25, 0.2, 0.26, 8, hex('#e6e8e2'), 0); B.cyl(x, 4.25, z, 4.32, 0.3, 0.05, 8, shadeCol(GREEN, 0.8), 2);
  }
}
function bench(B, x, z, rot) {                    // rot: the way the sitter looks
  const a = rot * Math.PI / 180, ry = -a, fx = Math.sin(a), fz = -Math.cos(a);
  B.box(x, 0.44, z, 1.8, 0.06, 0.46, WOOD, ry, 1); B.box(x - fx * 0.24, 0.72, z - fz * 0.24, 1.8, 0.34, 0.05, shadeCol(WOOD, 0.92), ry, 1);
  for (const s of [-0.75, 0.75]) B.box(x + Math.cos(a) * s - fx * 0.02, 0.21, z + Math.sin(a) * s - fz * 0.02, 0.06, 0.42, 0.4, DARK, ry, 3);
}
function table(B, x, z, rot) {
  const a = rot * Math.PI / 180, ry = -a, px = Math.sin(a), pz = -Math.cos(a);
  B.box(x, 0.74, z, 1.8, 0.05, 0.75, WOOD, ry, 1);
  for (const s of [-0.68, 0.68]) B.box(x + px * s, 0.44, z + pz * s, 1.8, 0.05, 0.26, shadeCol(WOOD, 0.93), ry, 1);
  for (const s of [-0.7, 0.7]) B.box(x + Math.cos(a) * s, 0.36, z + Math.sin(a) * s, 0.07, 0.72, 1.5, DARK, ry, 3);
}

// pause: an async function, called often enough that no piece of the work holds up a frame
export async function buildProps(pr, pause) {
  const group = new T.Group(); group.name = 'campus-props';
  const cells = new Map(), cell = (x, z) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { B: new Builder(), x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL }); return c.B; };
  const K = new Builder(), r = rng(977), posts = [], count = { lamps: 0, benches: 0, bikes: 0 };
  for (let i = 0; i < pr.length; i += 5) {
    if (i % 300 === 0) await pause();
    const x = pr[i] / 10, z = pr[i + 1] / 10, kind = pr[i + 2], rot = pr[i + 3], n = pr[i + 4], B = cell(x, z);
    if (kind < 2) { lamp(B, x, z, kind === 1, rot); posts.push([x, z, 0.16]); count.lamps++; }
    else if (kind === 2) { bench(B, x, z, rot); posts.push([x, z, 0.55]); count.benches++; }
    else if (kind === 3) { B.cyl(x, 0, z, 0.85, 0.2, 0.23, 8, DARK, 2, shadeCol(DARK, 1.3)); posts.push([x, z, 0.3]); }
    else if (kind === 5) { table(B, x, z, rot); posts.push([x, z, 0.9]); }
    else if (kind === 6) { B.cyl(x, 0, z, 8, 0.05, 0.03, 6, hex('#d9dcdc'), 2); posts.push([x, z, 0.14]); }
    else if (kind === 4) {
      // a row of hoops along the stand, bikes leaning at about two of three places
      const a = rot * Math.PI / 180, ax = Math.sin(a), az = -Math.cos(a), rows = n > 24 ? 2 : 1, per = Math.ceil(n / rows), L = per * 0.62;
      for (let row = 0; row < rows; row++) {
        const ox = -az * (row - (rows - 1) / 2) * 2.3, oz = ax * (row - (rows - 1) / 2) * 2.3;
        for (let j = 0; j < per; j++) {
          const t = (j + 0.5) * 0.62 - L / 2, bx = x + ox + ax * t, bz = z + oz + az * t;
          if (j % 2 === 0) { const hx = bx + ax * 0.31, hz = bz + az * 0.31; B.box(hx - az * 0.3, 0.4, hz + ax * 0.3, 0.045, 0.8, 0.045, STEEL, 0, 3); B.box(hx + az * 0.3, 0.4, hz - ax * 0.3, 0.045, 0.8, 0.045, STEEL, 0, 3); B.box(hx, 0.8, hz, 0.045, 0.045, 0.64, STEEL, -a - Math.PI / 2, 0); }
          if (r() > 0.66) continue;
          // flat picture of a bike, standing across the row with a slight lean
          const h = a + Math.PI / 2 + (r() - 0.5) * 0.3, dx = Math.sin(h) * 0.86, dz = -Math.cos(h) * 0.86, lean = (r() - 0.5) * 0.16, lx = Math.cos(h) * lean, lz = Math.sin(h) * lean, flip = r() > 0.5 ? 1 : 0;
          const col = BIKES[Math.floor(r() * BIKES.length)], uv = flip ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
          K.quad([bx - dx, 0, bz - dz], [bx + dx, 0, bz + dz], [bx + dx + lx, 1.06, bz + dz + lz], [bx - dx + lx, 1.06, bz - dz + lz], [col[0], col[1], col[2], 0.6], uv); count.bikes++;
        }
      }
    }
  }
  const solid = solidMaterial(), list = []; let bikes = null;
  for (const c of cells.values()) { if (!c.B.p.length) continue; const m = new T.Mesh(c.B.build(), solid); m.name = 'props'; m.visible = false; group.add(m); list.push({ m, x: c.x, z: c.z }); await pause(); }
  if (K.p.length) { const m = new T.Mesh(K.build(), decalMaterial(bikeTexture())); m.name = 'parked-bikes'; m.visible = false; bikes = m; m.userData.noEnv = true; group.add(m); }
  // only the squares near the visitor are drawn
  function update(x, z) { if (bikes) bikes.visible = true; for (const c of list) c.m.visible = Math.max(Math.abs(c.x - x), Math.abs(c.z - z)) < SHOW + CELL / 2; }
  return { group, update, posts, count };
}
