// Quiet background life: a few stylised people walking, a cyclist on the cycle path and
// some birds. Figures are animated in the vertex shader (one draw call per kind) and cast a
// flattened shadow on the ground that respects the baked building shadows.
import * as T from 'three';
import { Builder, hex, rng } from '../../engine/geom.js';
import { material } from '../../engine/shade.js';

const VS = /* glsl */`
uniform float uTime;
attribute vec4 aC;attribute vec4 iA;
varying vec3 vP,vN;varying vec4 vC;
uniform vec3 uSun;
void main(){
  vec3 p=position,n=normal;
  float ph=iA.x+uTime*iA.y,part=uv.x;
  if(part>0.5){
    float sgn=(part<1.5||(part>3.5&&part<4.5))?1.:-1.;
    float amp=part<2.5?0.55:0.42;if(part>4.5)amp=0.0;
    float a=sin(ph)*sgn*amp*iA.z;float c=cos(a),s=sin(a);
    float y=p.y-uv.y;p=vec3(p.x,uv.y+y*c-p.z*s,y*s+p.z*c);n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c);
  }
  p.y+=abs(sin(ph))*0.025*iA.z;
  vec4 w=WMAT*vec4(p,1.);
#ifdef FLAT
  w.xyz-=uSun*(w.y/uSun.y);w.y=0.02;
#endif
  vP=w.xyz;vN=normalize(mat3(WMAT)*n);vC=aC;gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */`
varying vec3 vP,vN;varying vec4 vC;
void main(){
#ifdef FLAT
  float sh=shadow(vP,vec3(0.,1.,0.));float d=distance(vP,uCam);
  gl_FragColor=vec4(vec3(mix(1.,0.36,sh*smoothstep(160.,60.,d))),1.);
#else
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  gl_FragColor=vec4(fin(shade(lin(vC.rgb),n,shadow(vP,n),vC.a),vP),1.);
#endif
}`;

function tag(B, part, pivot, fn) { const i0 = B.u.length; fn(); for (let i = i0; i < B.u.length; i += 2) { B.u[i] = part; B.u[i + 1] = pivot; } }

function person(B, shirt, trousers, skin, hair, bag) {
  // faces +z (walking direction)
  B.cyl(0, 0.86, 0, 1.44, 0.17, 0.19, 8, shirt, 3); B.cyl(0, 1.44, 0, 1.5, 0.19, 0.07, 8, shirt, 0);
  B.cyl(0, 1.5, 0, 1.56, 0.055, 0.055, 6, skin, 0); B.cyl(0, 1.55, 0, 1.69, 0.085, 0.105, 8, skin, 0); B.cyl(0, 1.69, 0, 1.79, 0.105, 0.06, 8, hair, 2);
  if (bag) B.box(0, 1.2, -0.2, 0.28, 0.4, 0.14, bag);
  for (const [sx, part] of [[-1, 1], [1, 2]]) tag(B, part, 0.88, () => { B.cyl(sx * 0.09, 0.07, 0, 0.88, 0.065, 0.085, 6, trousers, 0); B.box(sx * 0.09, 0.04, 0.05, 0.1, 0.08, 0.26, hex('#e8e6df')); });
  for (const [sx, part] of [[-1, 4], [1, 3]]) tag(B, part, 1.4, () => { B.cyl(sx * 0.25, 0.82, 0, 1.42, 0.045, 0.06, 6, shirt, 0); B.cyl(sx * 0.25, 0.72, 0, 0.82, 0.04, 0.045, 6, skin, 1); });
}

export function buildLife(drain) {
  const group = new T.Group(); group.name = 'life';
  const mk = (geo, n, defs, extra = {}) => {
    const m = new T.InstancedMesh(geo, material({ name: 'life', vs: VS, fs: FS, side: T.DoubleSide, defines: defs, ...extra }), n);
    geo.setAttribute('iA', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    m.frustumCulled = false; m.userData.noShadow = true; m.userData.noEnv = true; group.add(m); return m;
  };
  const flat = { transparent: true, depthWrite: true };
  const flatMat = (m) => { const f = m.material; f.blending = T.CustomBlending; f.blendSrc = T.ZeroFactor; f.blendDst = T.SrcColorFactor; f.depthFunc = T.LessDepth; f.polygonOffset = true; f.polygonOffsetFactor = -1; f.polygonOffsetUnits = -3; m.renderOrder = -3; };
  // walkers: three colourings in one geometry set would need per-instance colours; keep it simple with 3 small meshes merged per person
  const looks = [['#2f6f73', '#2b3440', '#d9a27e', '#2a1f1a', '#39404a'], ['#c9c5ba', '#3b4a63', '#b98564', '#15110f', null], ['#7c2f36', '#23262b', '#e0b08f', '#6b4a2b', '#1f2a24']];
  const paths = [
    { x: z => 106.9, z0: -40, z1: 195, sp: 1.35, t: 0.42 }, { x: z => 105.9, z0: 195, z1: -40, sp: 1.25, t: 0.2 },
    { x: z => drain(z) - 3.4, z0: 175, z1: 20, sp: 1.4, t: 0.72 },
  ];
  const people = looks.map((l, i) => {
    const B = new Builder(); person(B, hex(l[0]), hex(l[1]), hex(l[2]), hex(l[3]), l[4] && hex(l[4]));
    const geo = B.build(), a = mk(geo, 1, {}), s = mk(geo, 1, { FLAT: 1 }, flat); flatMat(s);
    return { a, s, p: paths[i] };
  });
  // cyclist: bike and rider in one geometry, legs pedal
  const B = new Builder(), tyre = hex('#1b1c1e'), fr = hex('#2a3b4a');
  const ring = (zc) => { let p = null; for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.2832, q = [0, 0.34 + Math.sin(a) * 0.34, zc + Math.cos(a) * 0.34]; if (p) B.tube(p, q, 0.024, 0.024, 3, tyre); p = q; } };
  ring(-0.53); ring(0.53);
  B.tube([0, 0.3, -0.05], [0, 0.9, -0.22], 0.02, 0.02, 4, fr).tube([0, 0.3, -0.05], [0, 0.95, 0.36], 0.022, 0.022, 4, fr).tube([0, 0.9, -0.22], [0, 0.95, 0.36], 0.02, 0.02, 4, fr).tube([0, 0.9, -0.22], [0, 0.34, -0.53], 0.014, 0.014, 3, fr).tube([0, 1.05, 0.34], [0, 0.34, 0.53], 0.016, 0.016, 3, fr);
  B.tube([-0.26, 1.07, 0.34], [0.26, 1.07, 0.34], 0.013, 0.013, 3, tyre);
  const shirt = hex('#1b1d21'), skin = hex('#d6a17d');
  B.tube([0, 1.0, -0.2], [0, 1.5, 0.12], 0.17, 0.18, 8, shirt); B.cyl(0, 1.55, 0.2, 1.7, 0.085, 0.1, 8, skin, 0); B.cyl(0, 1.66, 0.2, 1.8, 0.115, 0.07, 8, hex('#20242a'), 2);
  for (const sx of [-1, 1]) { B.tube([sx * 0.2, 1.45, 0.14], [sx * 0.25, 1.08, 0.34], 0.045, 0.04, 5, skin); }
  for (const [sx, part] of [[-1, 1], [1, 2]]) tag(B, part, 0.98, () => { B.tube([sx * 0.11, 0.98, -0.16], [sx * 0.11, 0.58, 0.12], 0.07, 0.055, 6, hex('#1c1d20')); B.tube([sx * 0.11, 0.58, 0.12], [sx * 0.11, 0.2, 0.02], 0.05, 0.04, 6, skin); });
  const cg = B.build(), cyc = { a: mk(cg, 1, {}), s: mk(cg, 1, { FLAT: 1 }, flat), p: { x: z => drain(z) - 2.25, z0: 200, z1: -60, sp: 4.6, t: 0.86 }, gait: 0.5 }; flatMat(cyc.s);
  const movers = [...people, cyc];
  // birds
  const bg = new T.BufferGeometry();
  bg.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0.12, -0.55, 0, -0.1, 0, 0, -0.12, 0, 0, 0.12, 0, 0, -0.12, 0.55, 0, -0.1]), 3));
  bg.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0]), 2));
  const NB = 7, birds = new T.InstancedMesh(bg, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uTime: { value: 0 } },
    vertexShader: `uniform float uTime;attribute vec4 iA;void main(){vec3 p=position;p.y+=uv.x*sin(uTime*iA.y+iA.x)*0.28;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader: `void main(){gl_FragColor=vec4(0.10,0.11,0.13,1.);}` }), NB);
  const bi = new Float32Array(NB * 4), rr = rng(5); for (let i = 0; i < NB; i++) { bi[i * 4] = rr() * 6.28; bi[i * 4 + 1] = 7 + rr() * 4; }
  bg.setAttribute('iA', new T.InstancedBufferAttribute(bi, 4)); birds.frustumCulled = false; birds.userData.noShadow = true; birds.userData.noEnv = true; group.add(birds);
  const birdU = birds.material.uniforms.uTime;

  const o = new T.Object3D();
  function update(dt, time) {
    for (const m of movers) {
      const p = m.p, len = Math.abs(p.z1 - p.z0), dir = Math.sign(p.z1 - p.z0);
      p.t = (p.t + dt * p.sp / len) % 1;
      const z = p.z0 + (p.z1 - p.z0) * p.t, x = p.x(z), x2 = p.x(z + dir);
      o.position.set(x, 0, z); o.rotation.set(0, Math.atan2(x2 - x, dir), 0); o.scale.setScalar(1); o.updateMatrix();
      for (const mesh of [m.a, m.s]) { mesh.setMatrixAt(0, o.matrix); mesh.instanceMatrix.needsUpdate = true; const ia = mesh.geometry.attributes.iA; ia.array[0] = 0; ia.array[1] = p.sp * (m.gait ? 2.2 : 3.6); ia.array[2] = m.gait || 1; }
    }
    birdU.value = time;
    for (let i = 0; i < NB; i++) {
      const a = time * (0.10 + i * 0.012) + i * 2.1, R = 34 + i * 7, cx = 96 + (i % 3) * 22, cz = 52 + (i % 2) * 40;
      o.position.set(cx + Math.cos(a) * R, 30 + i * 3.5 + Math.sin(a * 1.7) * 3, cz + Math.sin(a) * R); o.rotation.set(0, -a, 0.25); o.scale.setScalar(1.1); o.updateMatrix(); birds.setMatrixAt(i, o.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  return { group, update };
}
