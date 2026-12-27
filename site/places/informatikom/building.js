// InformatiKOM 1, built by hand on the outline of the city's LoD2 model and measured
// against open street-level photos (used as reference only): upper volume wrapped in
// vertical fins over a recessed glass ground floor, white soffit, square white columns,
// diagonal entrance wall with the lettering, and the lower glazed wing to the south.
import * as T from 'three';
import { Builder, hex, shadeCol, rng } from '../../engine/geom.js';
import { material, solidMaterial, U } from '../../engine/shade.js';
import { textTexture } from '../../engine/tex.js';

// Local frame: origin at the south-west corner of the upper volume, u east along the
// south face, v north along the west face. All numbers below are metres in that frame.
export const K = {
  S: [139.22, 89.52], E: [0.9972, 0.0747], N: [0.0747, -0.9972],
  Lw: 44.34, Ls: 44.23,                // west and south face lengths of the LoD2 outline
  grow: 0.35,                          // soffit and fin line stand this far outside the LoD2 outline
  soffit: 7.6, top: 27.6, storey: 4.0, storeys: 5,
  wingH: 10.2, eastH: 14.8,
  glassU: 2.6,                         // north part of the west glazing, parallel to the west face
  bend: [[2.6, 19.0], [3.3, 16.4]],    // ... which bends gently towards
  corner: [4.14, 13.85],               // the corner where the diagonal entrance wall starts
  W0: [13.6, -0.6], W1: [22.85, -14.5], W2: [44.3, -0.22], W3: [65.0, 13.56], // wing / south-east facade (glass line)
  cols: [[0.3, 0.25], [0.3, 14.9], [0.3, 29.4], [0.3, 43.9], [7.4, 7.05]],
};
export const toWorld = (u, v) => [K.S[0] + K.E[0] * u + K.N[0] * v, K.S[1] + K.E[1] * u + K.N[1] * v];
// matrix taking local (u, y, -v) to world
export function frame() {
  const m = new T.Matrix4();
  m.set(K.E[0], 0, -K.N[0], K.S[0], 0, 1, 0, 0, K.E[1], 0, -K.N[1], K.S[1], 0, 0, 0, 1);
  return m;
}

const WHITE = hex('#f3f4f3'), FRAME = hex('#1b1d20'), MULL = hex('#cfd2d2');
const FIN_COLS = [hex('#f4f7f8'), hex('#e2eef4'), hex('#b5cfdd'), hex('#a9d3ea'), hex('#74cdd0'), hex('#8fb0c4'), hex('#d2e6ee')];

// smooth value noise on integers, for the patchy fin pattern
function noise2(x, y, seed) {
  const h = (a, b) => { let n = (a * 374761393 + b * 668265263 + seed * 1442695041) | 0; n = (n ^ (n >> 13)) * 1274126177 | 0; return ((n ^ (n >> 16)) >>> 0) / 4294967296; };
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (h(ix, iy) * (1 - sx) + h(ix + 1, iy) * sx) * (1 - sy) + (h(ix, iy + 1) * (1 - sx) + h(ix + 1, iy + 1) * sx) * sy;
}

// ---- fins ---------------------------------------------------------------------------
// A fin is a thin vertical plate standing off the dark facade. o = outward normal,
// t = direction along the face, both 2D in the local (u, -v) plane.
function fin(B, cx, cz, ox, oz, tx, tz, ang, y0, y1, depth, col, slopeBottom, thick = 0.055) {
  const c = Math.cos(ang), s = Math.sin(ang), dx = ox * c + tx * s, dz = oz * c + tz * s, px = -dz, pz = dx, h = depth / 2, th = thick / 2;
  const ix = cx - dx * h, iz = cz - dz * h, ex = cx + dx * h, ez = cz + dz * h;      // inner and outer edge
  const yb0 = y0 + (slopeBottom ? 0.16 : 0), yb1 = y0 - (slopeBottom ? 0.2 : 0);
  // the inner edge sits in the gap between neighbours: darker there (baked occlusion), full light at the tip
  const I = [col[0] * 0.5, col[1] * 0.56, col[2] * 0.64, 0.12], O = [col[0], col[1], col[2], 1], E = [col[0] * 0.95, col[1] * 0.95, col[2] * 0.95, 1];
  const v = (x, y, z, c4) => [x, y, z, c4];
  B.quad(v(ix + px * th, yb0, iz + pz * th, I), v(ex + px * th, yb1, ez + pz * th, O), v(ex + px * th, y1, ez + pz * th, O), v(ix + px * th, y1, iz + pz * th, I), col);
  B.quad(v(ex - px * th, yb1, ez - pz * th, O), v(ix - px * th, yb0, iz - pz * th, I), v(ix - px * th, y1, iz - pz * th, I), v(ex - px * th, y1, ez - pz * th, O), col);
  B.quad([ex + px * th, yb1, ez + pz * th], [ex - px * th, yb1, ez - pz * th], [ex - px * th, y1, ez - pz * th], [ex + px * th, y1, ez + pz * th], E);
  if (slopeBottom) B.quad([ix + px * th, yb0, iz + pz * th], [ix - px * th, yb0, iz - pz * th], [ex - px * th, yb1, ez - pz * th], [ex + px * th, yb1, ez + pz * th], E);
}

function finsAlong(B, ax, az, bx, bz, ox, oz, y0, y1, opt) {
  // fins every opt.step metres on the line a->b, outward normal o
  const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, n = Math.max(1, Math.round(L / opt.step)), st = L / n;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * st, cx = ax + tx * s + ox * opt.off, cz = az + tz * s + oz * opt.off;
    for (let k = 0; k < opt.rows; k++) {
      const ya = y0 + (y1 - y0) * k / opt.rows, yb = y0 + (y1 - y0) * (k + 1) / opt.rows;
      const g = i + opt.seed * 131;
      const pa = noise2(g * 0.07, k * 0.8 + opt.seed, 3), pb = noise2(g * 0.31 + 9, k * 1.7, 5), pc = noise2(g * 0.05 + 3, k * 0.5 + 2, 7), pd = noise2(g * 0.9, k * 3.1, 11);
      // louvre-like: most fins are turned about 50 degrees one way (they close the facade when seen from the front),
      // patches are turned the other way or stand square, which gives the building its pixel-like pattern
      const q0 = pa * 0.7 + pb * 0.3;
      // fins stand square to the facade with slight irregularities; a few patches are turned
      let ang = (pd - 0.5) * 0.24 + (q0 > 0.68 ? 0.38 : q0 < 0.30 ? -0.38 : 0);
      if (opt.flat) ang = (pd - 0.5) * 0.2;
      // colour changes in storey-high segments, neighbouring fins share it (the pixel-like pattern of the facade)
      let ci = 0; const q = noise2(g * 0.17 + 3, k * 0.85 + 2, 7) * 0.7 + noise2(g * 0.45 + 5, k * 1.3 + 7, 13) * 0.3;
      if (!opt.plain) { ci = q < 0.36 ? 3 : q < 0.41 ? 4 : q < 0.46 ? 2 : q > 0.68 ? 5 : q > 0.58 ? 1 : pd > 0.7 ? 6 : 0; }
      const gap = 0;
      fin(B, cx, cz, ox, oz, tx, tz, ang, ya + (k ? gap : 0), yb - (k < opt.rows - 1 ? gap : 0) + (k === opt.rows - 1 ? opt.over || 0 : 0), opt.depth, FIN_COLS[ci], k === 0 && opt.scallop, opt.thick || 0.055);
    }
  }
}

// ---- facade behind the fins and glass: one small procedural material each -----------
const FACADE_FS = /* glsl */`
varying vec3 vP,vN;varying vec2 vU;varying vec4 vC;
void main(){
  vec3 n=normalize(vN);
  float y=vU.y,s=fract(y/4.0)*4.0,px=fwidth(y);
  vec3 a=vec3(0.19,0.21,0.235);                                           // grey metal cladding
  float band=smoothstep(3.42-px,3.42+px,s)+1.-smoothstep(0.34-px,0.34+px,s); // slab edge cladding
  a=mix(a,vec3(0.26,0.29,0.32),clamp(band,0.,1.));
  float win=smoothstep(1.05-px,1.05+px,s)*(1.-smoothstep(3.18-px,3.18+px,s));
  float bay=fract(vU.x/1.2),bp=fwidth(vU.x)/1.2;
  float fr=1.-smoothstep(0.03,0.03+bp,min(bay,1.-bay));
  vec3 v=normalize(vP-uCam),r=reflect(v,n);
  vec3 g=mix(vec3(0.03,0.04,0.05),skyCol(vec3(r.x,abs(r.y),r.z))*0.6,0.22+0.55*pow(1.-max(dot(-v,n),0.),3.));   // display colour
  float sh=shadow(vP,n);
  vec3 c=tone(shade(a,n,sh,vC.a));
  c=mix(c,g*(0.55+0.45*sh),win*(1.-fr*0.8)*vC.r);
  gl_FragColor=vec4(haze(c,vP),1.);
}`;
const UV_VS = /* glsl */`
attribute vec4 aC;varying vec3 vP,vN;varying vec2 vU;varying vec4 vC;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vU=uv;vC=aC;gl_Position=projectionMatrix*viewMatrix*w;}`;

// Glass: baked environment cube with a simple parallax correction, Fresnel, and a cheap
// analytic interior (floor, ceiling lights, back wall) so the building does not look painted.
const GLASS_FS = /* glsl */`
varying vec3 vP,vN;varying vec2 vU;varying vec4 vC;
uniform samplerCube uEnv;uniform vec3 uEnvP;
uniform vec4 uBox;uniform vec3 uFrame;                      // soffit outline in building coordinates, origin + rotation
void main(){
  vec3 n=normalize(vN);
  vec3 v=normalize(vP-uCam);
  if(dot(v,n)>0.)n=-n;
  float nv=max(dot(-v,n),0.);
  // slight unevenness between panes, as in real insulating glass
  float pane=floor(vU.x/2.5)+floor(vU.y/2.85)*7.;
  vec3 nn=normalize(n+vec3(h1(vec2(pane,1.))-0.5,(h1(vec2(pane,2.))-0.5)*0.6,h1(vec2(pane,3.))-0.5)*0.014);
  vec3 r=reflect(v,nn);
  // parallax: intersect the reflected ray with a sphere around the capture point
  vec3 o=vP-uEnvP;float R=48.;float b=dot(o,r),cc=dot(o,o)-R*R;float t=-b+sqrt(max(b*b-cc,0.));
  vec3 env=textureCube(uEnv,o+r*t,1.6).rgb;                                // display colour, slightly blurred
  env=env*(0.62+0.38*env);                                                 // glass mutes the darker parts of the reflection
  // the overhang above reflects as a dark band with the saw-tooth edge of the fins
  if(r.y>0.02&&vP.y<SOFFIT){
    float ts=(SOFFIT-vP.y)/r.y;vec2 h=vP.xz+r.xz*ts-uFrame.xy;
    vec2 e=vec2(cos(uFrame.z),sin(uFrame.z));vec2 l=vec2(dot(h,e),dot(h,vec2(e.y,-e.x)));
    float saw=abs(fract((l.x+l.y)/0.6)-0.5)*0.5;
    float d=min(min(l.x-uBox.x,uBox.z-l.x),min(l.y-uBox.y,uBox.w-l.y))+saw-0.12;
    float aa=fwidth(d)+0.001;
    env=mix(env,vec3(0.105,0.135,0.14),smoothstep(-aa,aa,d));
  }
  float F=0.44+0.56*pow(1.-nv,4.);
  // interior: ray into a dim hall (floor, ceiling with a few lights, back wall)
  vec3 rd=refract(v,n,0.75);
  float depth=vC.g*18.+3.;
  float tb=depth/max(dot(rd,-n),0.05);
  float tf=rd.y<0.?(vP.y)/max(-rd.y,1e-3):1e5;
  float ceilH=vC.b*12.;float tc=rd.y>0.?(ceilH-vP.y)/max(rd.y,1e-3):1e5;
  float tm=min(tb,min(tf,tc));vec3 hp=vP+rd*tm;
  vec3 in_=vec3(0.035,0.04,0.045);
  if(tm==tf){in_=vec3(0.075,0.072,0.068)*(0.5+0.5*exp(-tm*0.15));}
  else if(tm==tc){vec2 g=fract(hp.xz/4.8)-0.5;in_=vec3(0.04)+vec3(0.22,0.20,0.16)*smoothstep(0.035,0.015,length(g))*exp(-tm*0.08);}
  else{float st=step(0.5,fract(dot(hp.xz,vec2(0.21,0.13))));in_=mix(vec3(0.035,0.04,0.045),vec3(0.07,0.066,0.058),st*step(hp.y,3.0));}
  in_*=vec3(0.70,1.0,0.88)*1.5;
  float sh=shadow(vP,n);
  vec3 c=mix(in_*(0.7+0.5*sh),env*vec3(0.66,0.88,0.86),F);
  gl_FragColor=vec4(haze(c,vP),1.);
}`;

const TEXT_FS = /* glsl */`
varying vec3 vP,vN;varying vec2 vU;varying vec4 vC;uniform sampler2D uMap;
void main(){float a=texture2D(uMap,vU).a;if(a<0.5)discard;vec3 n=normalize(vN);
  vec3 c=shade(lin(vC.rgb),n,shadow(vP,n),1.);gl_FragColor=vec4(fin(c,vP),1.);}`;

export function buildKOM() {
  const M = frame(), group = new T.Group(); group.name = 'informatikom';
  const B = new Builder().xf(M);          // white/solid parts
  const F = new Builder().xf(M);          // fins
  const D = new Builder().xf(M);          // dark facade with window bands (uv = along, height)
  const G = new Builder().xf(M);          // glass (uv = along, height)
  const { Lw, Ls, soffit: SO, top: TOP, grow: GR } = K;
  const P = (u, v, y) => [u, y, -v];
  // outline of soffit / fin line
  const X0 = -GR, Y0 = -GR, X1 = Ls + GR, Y1 = Lw + GR;
  const C0 = K.corner, { W0, W1, W2, W3 } = K, GU = K.glassU, NG = Lw - 2.3;   // NG: north glazing line (estimated)

  // -- upper volume: dark facade box, inset behind the fins
  const IN = 0.5;
  const wallUV = (Bd, a, b, y0, y1, col) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); Bd.quad(P(a[0], a[1], y0), P(b[0], b[1], y0), P(b[0], b[1], y1), P(a[0], a[1], y1), col, [[0, y0 - SO], [L, y0 - SO], [L, y1 - SO], [0, y1 - SO]]); };
  const fc = [1, 1, 1, 0.55];
  wallUV(D, [X0 + IN, Y1 - IN], [X0 + IN, Y0 + IN], SO, TOP - 0.5, fc);                         // west
  wallUV(D, [X0 + IN, Y0 + IN], [X1 - IN, Y0 + IN], SO, TOP - 0.5, fc);                         // south
  wallUV(D, [X1 - IN, Y1 - IN], [X0 + IN, Y1 - IN], SO, TOP - 0.5, fc);                         // north
  wallUV(D, [X1 - IN, Y0 + IN], [X1 - IN, Y1 - IN], SO, TOP - 0.5, fc);                         // east
  B.poly([[X0 + IN, -(Y0 + IN)], [X1 - IN, -(Y0 + IN)], [X1 - IN, -(Y1 - IN)], [X0 + IN, -(Y1 - IN)]], TOP - 0.5, hex('#4a4640'));   // roof
  // -- soffit, fascia and downlights
  { // soffit as a small grid: brighter where the sunlit square bounces light up (south-west), dimmer over the shaded part
    const n = 8, ao = (u, v) => 0.6 + 0.6 * Math.exp(-Math.hypot(u + 2, v + 2) / 12) + 0.1 * Math.exp(-Math.max(0, v) / 6);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const u0 = X0 + (X1 - X0) * i / n, u1 = X0 + (X1 - X0) * (i + 1) / n, v0 = Y0 + (Y1 - Y0) * j / n, v1 = Y0 + (Y1 - Y0) * (j + 1) / n;
      const c = (u, v) => [u, SO, -v, [WHITE[0], WHITE[1], WHITE[2], Math.min(1, ao(u, v))]];
      B.quad(c(u0, v0), c(u0, v1), c(u1, v1), c(u1, v0), WHITE);
    } }
  const fasc = hex('#2a2d31');
  B.wall([[X0, -Y1], [X0, -Y0], [X1, -Y0]], SO - 0.02, SO + 0.2, fasc).wall([[X1, -Y1], [X0, -Y1]], SO - 0.02, SO + 0.2, fasc);
  const dl = (u, v) => { const y = SO - 0.008, r = 0.085, c0 = hex('#2c2e30'), c1 = hex('#8a8c8e');
    for (let i = 0; i < 8; i++) { const a0 = i / 8 * 6.2832, a1 = (i + 1) / 8 * 6.2832; B.tri(P(u, v, y), P(u + Math.cos(a0) * r, v + Math.sin(a0) * r, y), P(u + Math.cos(a1) * r, v + Math.sin(a1) * r, y), i % 2 ? c0 : c1); } };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const u = 2.4 + i * 4.8, v = 2.4 + j * 4.8; if (u > K.glassU + 0.4 && v < NG - 0.4 && ((u - C0[0]) * 0.835 + (v - C0[1]) * 0.55 > 0.3 || v > C0[1])) continue; dl(u, v); }
  // -- fins on the four faces of the upper volume (5 storeys), with a few turned ones at the corners
  const fo = { step: 0.58, rows: K.storeys, depth: 0.52, off: -0.2, scallop: true, over: 0.35, thick: 0.08 };
  finsAlong(F, X0, -(Y0 + 0.45), X0, -(Y1 - 0.45), -1, 0, SO + 0.05, TOP, { ...fo, seed: 1 });        // west
  finsAlong(F, X0 + 0.45, -Y0, X1 - 0.45, -Y0, 0, 1, SO + 0.05, TOP, { ...fo, seed: 2 });             // south
  finsAlong(F, X1 - 0.45, -Y1, X0 + 0.45, -Y1, 0, -1, SO + 0.05, TOP, { ...fo, seed: 3 });            // north
  finsAlong(F, X1, -(Y1 - 0.45), X1, -(Y0 + 0.45), 1, 0, K.eastH + 0.3, TOP, { ...fo, seed: 4, rows: 3, scallop: false }); // east, above the lower block
  for (const [cu, cv, a0] of [[X0, Y0, Math.PI * 0.5], [X0, Y1, Math.PI], [X1, Y0, 0], [X1, Y1, -Math.PI * 0.5]]) {
    for (let k = 0; k < K.storeys; k++) for (const da of [0.4, 0.8, 1.2]) {
      const a = a0 + da, ox = Math.cos(a), oz = Math.sin(a);
      const ccx = cu + (cu > 1 ? -0.5 : 0.5), ccz = -(cv + (cv > 1 ? -0.5 : 0.5));        // corner centre half a metre inside both faces
      const y0 = SO + 0.05 + k * (TOP - SO - 0.05) / K.storeys, y1 = y0 + (TOP - SO - 0.05) / K.storeys;
      fin(F, ccx + ox * 0.44, ccz + oz * 0.44, ox, oz, -oz, ox, 0, y0, y1 + (k === K.storeys - 1 ? 0.35 : 0), 0.52, FIN_COLS[(k + Math.round(da * 5)) % 3], k === 0);
    }
  }

  // -- columns (square, white)
  for (const [u, v] of K.cols) B.box(u, SO / 2, -v, 0.68, SO, 0.68, hex('#f4f5f5'), 0, 3);

  // -- ground-floor glass walls. colour: g = room depth, b = ceiling height / 12
  const glassWall = (a, b, y0, y1, depth = 0.5, ceil = SO) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    G.quad(P(a[0], a[1], y0), P(b[0], b[1], y0), P(b[0], b[1], y1), P(a[0], a[1], y1), [0, depth, ceil / 12, 1], [[0, y0], [L, y0], [L, y1], [0, y1]]);
    return L;
  };
  const NP = [[GU, NG], ...K.bend, C0];                             // north part of the west front, bending into the entrance wall
  for (let i = 0; i + 1 < NP.length; i++) glassWall(NP[i], NP[i + 1], 0, SO, 0.6);
  glassWall([Ls - 0.6, NG], [GU, NG], 0, SO, 0.6);                 // north side
  glassWall(C0, W0, 0, SO, 0.9);                                   // diagonal entrance wall
  glassWall(W0, W1, 0, K.wingH, 0.5, K.wingH);                     // wing, south-west face (same line)
  glassWall(W1, W2, 0, K.wingH, 0.5, K.wingH);                     // wing, south-east face
  glassWall(W2, W3, 0, K.eastH, 0.4, 4.2);
  // closing surfaces: wing and east block roofs, upper wall of the lower block
  B.poly([[W0[0], -W0[1]], [W1[0], -W1[1]], [W2[0], -W2[1]], [Ls, 0.6]], K.wingH, hex('#55524c'));
  B.poly([[W2[0], -W2[1]], [W3[0], -W3[1]], [65.05, -44.22], [Ls, -Lw]], K.eastH, hex('#55524c'));
  wallUV(D, W3, [65.05, 44.22], 0, K.eastH, [0.6, 1, 1, 1]); wallUV(D, [65.05, 44.22], [Ls, Lw], 0, K.eastH, [0.6, 1, 1, 1]);
  wallUV(D, [W0[0] + 0.8, 0.45], [Ls, 0.45], K.wingH, SO + 3.2, [0, 1, 1, 1]);
  // dark backing a few metres inside so nothing shows through
  const backing = hex('#07080a');
  B.wall([[GU + 10, -(NG - 2)], [GU + 11, -C0[1]], [W0[0] + 10, -(W0[1] + 5)]], 0, SO, backing, true);

  // -- frames, mullions, doors on the entrance wall (dark) and pale fins on the other glazing
  // along(a,b,s,off): point at distance s from a towards b, moved off metres to the outside
  const along = (a, b, s, off = 0) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tv = (b[1] - a[1]) / L; return [a[0] + tx * s + tv * off, a[1] + tv * s - tx * off, tx, tv, L]; };
  const post = (a, b, s, w, d, y0, y1, col, off = 0, lean = 0) => {
    const [u, v, tx, tv] = along(a, b, s, off), ry = Math.atan2(tv, tx);
    if (!lean) { B.box(u, (y0 + y1) / 2, -v, w, y1 - y0, d, col, ry, 3); return; }
    const u2 = u + tx * lean, v2 = v + tv * lean, hw = w / 2, hd = d / 2, nx = tv, nv = -tx;
    const c = (uu, vv, y, sx, sn) => P(uu + tx * hw * sx + nx * hd * sn, vv + tv * hw * sx + nv * hd * sn, y);
    B.quad(c(u, v, y0, -1, 1), c(u, v, y0, 1, 1), c(u2, v2, y1, 1, 1), c(u2, v2, y1, -1, 1), col);
    B.quad(c(u, v, y0, 1, 1), c(u, v, y0, 1, -1), c(u2, v2, y1, 1, -1), c(u2, v2, y1, 1, 1), col);
    B.quad(c(u, v, y0, -1, -1), c(u, v, y0, -1, 1), c(u2, v2, y1, -1, 1), c(u2, v2, y1, -1, -1), col);
  };
  const rail = (a, b, s0, s1, y, h, d, col, off = 0) => {
    const [u0, v0] = along(a, b, s0, off), [u1, v1, tx, tv] = along(a, b, s1, off), ry = Math.atan2(tv, tx);
    B.box((u0 + u1) / 2, y, -(v0 + v1) / 2, s1 - s0, h, d, col, ry);
  };
  // entrance wall: s runs from the corner towards the wing (positions measured from two reference photos)
  const Le = Math.hypot(W0[0] - C0[0], W0[1] - C0[1]);
  const SILVER = hex('#aeb6ba');
  for (const s of [1.23, 2.75, 7.3, 12.8, 15.0, Le - 0.05]) post(C0, W0, s, 0.06, 0.2, 0, SO, SILVER, 0.06);
  for (const y of [2.85, 4.56]) rail(C0, W0, 0.1, Le, y, 0.055, 0.1, hex('#30343a'), 0.03);
  rail(C0, W0, 0, Le, 0.07, 0.14, 0.14, FRAME, 0.04); rail(C0, W0, 0, Le, SO - 0.09, 0.18, 0.14, FRAME, 0.04);
  post(C0, W0, 0.0, 0.2, 0.3, 0, SO, hex('#dfe1e0'), 0.16, 0.16);                      // pale leaning post at the corner
  // two door portals with dark frames; glass doors with a mid bar
  const doors = [[3.82, 5.7], [9.05, 11.06]];
  for (const [s0, s1] of doors) {
    post(C0, W0, s0, 0.08, 0.5, 0, 2.85, FRAME, 0.25); post(C0, W0, s1, 0.08, 0.5, 0, 2.85, FRAME, 0.25);
    rail(C0, W0, s0 - 0.04, s1 + 0.04, 2.8, 0.12, 0.5, FRAME, 0.25);
    post(C0, W0, (s0 + s1) / 2, 0.05, 0.08, 0, 2.72, FRAME, 0.06);
    rail(C0, W0, s0 + 0.1, s1 - 0.1, 1.05, 0.05, 0.05, hex('#8d9296'), 0.12);              // push bar
    rail(C0, W0, s0 + 0.2, s1 - 0.2, 0.012, 0.02, 0.9, hex('#2c2e30'), 0.55);              // door mat
  }
  // north part and north side: closely spaced pale fins in front of the glass
  { let carry = 1.0;                                                                       // pale fins every 2.4 m along the bending north part
    for (let i = 0; i + 1 < NP.length; i++) {
      const L = Math.hypot(NP[i + 1][0] - NP[i][0], NP[i + 1][1] - NP[i][1]); let sp = carry;
      for (; sp < L - 0.2; sp += 2.4) post(NP[i], NP[i + 1], sp, 0.075, 0.3, 0, SO, MULL, 0.17);
      carry = sp - L; if (carry < 0.3) carry += 2.4;
      for (const y of [2.85, 4.56]) rail(NP[i], NP[i + 1], 0, L, y, 0.06, 0.08, hex('#30343a'), 0.03);
      rail(NP[i], NP[i + 1], 0, L, 0.07, 0.14, 0.12, FRAME, 0.03);
    } }
  for (let s = 1.2; s < Ls - 0.6 - GU; s += 2.4) post([Ls - 0.6, NG], [GU, NG], s, 0.075, 0.3, 0, SO, MULL, 0.17);
  // wing: slim pale fins to 6.3 m, a dense hanging row of fins above, dark fascia on top
  const wingFace = (a, b, seed) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0.02; s < L; s += 2.5) post(a, b, Math.min(s, L - 0.05), 0.1, 0.3, 0, SO + 0.1, MULL, 0.17);
    for (const y of [2.85, 4.56]) rail(a, b, 0, L, y, 0.06, 0.08, hex('#30343a'), 0.03);
    rail(a, b, 0, L, 0.07, 0.14, 0.12, FRAME, 0.03); rail(a, b, 0, L, K.wingH + 0.1, 0.3, 0.2, fasc, 0.02);
    rail(a, b, 0, L, (SO + K.wingH) / 2 + 0.1, K.wingH - SO, 0.08, hex('#101214'), 0.05);          // dark band behind the hanging fins
    const [ax, av, tx, tv] = along(a, b, 0), [bx2, bv2] = along(a, b, L);
    finsAlong(F, ax, -av, bx2, -bv2, tv, tx, SO - 0.05, K.wingH + 0.45, { step: 0.6, rows: 1, depth: 0.26, off: 0.2, scallop: true, seed, plain: true, flat: true, thick: 0.13 });
  };
  wingFace(W0, W1, 11); wingFace(W1, W2, 12);
  { const [ax, av, tx, tv] = along(W2, W3, 0), [bx2, bv2] = along(W2, W3, Math.hypot(W3[0] - W2[0], W3[1] - W2[1]));
    finsAlong(F, ax, -av, bx2, -bv2, tv, tx, 4.4, K.eastH + 0.4, { step: 0.6, rows: 2, depth: 0.7, off: 0.4, scallop: true, seed: 13 }); }
  // info stele and a low post by the glass (invented neutral content)
  { const [, , tx, tv] = along(C0, W0, 0), ry = Math.atan2(tv, tx), u = 11.05, v = 2.1;
    B.box(u, 1.12, -v, 0.6, 2.24, 0.13, hex('#eceeee'), ry); B.box(u, 2.14, -v, 0.61, 0.12, 0.14, hex('#3f7fb0'), ry); B.box(u, 1.5, -v, 0.42, 0.5, 0.14, hex('#c9ced2'), ry);
    const [u2, v2] = along(C0, W0, 2.2, 0.9); B.box(u2, 0.48, -v2, 0.16, 0.96, 0.16, hex('#d9d6cc'), ry); }

  // -- lettering on the entrance wall (between the two transoms)
  const { texture, aspect } = textTexture([['Informati', 600], ['KOM', 800]], { height: 160, spacing: 0.03 });
  const tb = new Builder().xf(M); const ll = 7.9, lh = Math.min(1.02, ll / aspect), ls0 = 3.53, ly = 3.46;
  { const [u0, v0] = along(C0, W0, ls0, 0.16), [u1, v1] = along(C0, W0, ls0 + ll, 0.16);
    tb.quad(P(u0, v0, ly), P(u1, v1, ly), P(u1, v1, ly + lh), P(u0, v0, ly + lh), hex('#ffffff'), [[0, 0], [1, 0], [1, 1], [0, 1]]); }

  // -- meshes
  const solid = solidMaterial({ side: T.DoubleSide });
  const mk = (b, mat, name, extra = {}) => { const m = new T.Mesh(b.build(), mat); m.name = name; m.frustumCulled = false; Object.assign(m.userData, extra); group.add(m); return m; };
  mk(B, solid, 'kom-solid'); mk(F, solid, 'kom-fins');
  mk(D, material({ name: 'kfacade', vs: UV_VS, fs: FACADE_FS }), 'kom-facade');
  mk(G, material({ name: 'glass', vs: UV_VS, fs: GLASS_FS, side: T.DoubleSide, defines: { SOFFIT: SO.toFixed(2) },
    uniforms: { uBox: { value: new T.Vector4(X0, Y0, X1, Y1) }, uFrame: { value: new T.Vector3(K.S[0], K.S[1], Math.atan2(K.E[1], K.E[0])) } } }), 'kom-glass', { noEnv: true });
  const tm = mk(tb, material({ name: 'text', vs: UV_VS, fs: TEXT_FS, uniforms: { uMap: { value: texture } }, side: T.DoubleSide }), 'kom-text', { noShadow: true });
  tm.renderOrder = 2;

  // collision outline (world x,z segments) and posts
  const seg = (a, b) => [...toWorld(a[0], a[1]), ...toWorld(b[0], b[1])];
  const walls = [seg([GU, NG], K.bend[0]), seg(K.bend[0], K.bend[1]), seg(K.bend[1], C0), seg(C0, W0), seg(W0, W1), seg(W1, W2), seg(W2, W3), seg([GU, NG], [Ls, NG])];
  const posts = K.cols.map(([u, v]) => [...toWorld(u, v), 0.5]);
  const ep = toWorld(-1.0, 8.5);
  return { group, walls, posts, envPoint: new T.Vector3(ep[0], 2.4, ep[1]), textAspect: aspect };
}
