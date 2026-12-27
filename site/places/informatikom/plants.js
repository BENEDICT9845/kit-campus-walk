// Tall verge grasses as crossed alpha-tested cards (the planted strips along the cycle path
// and the traffic island). One draw call.
import * as T from 'three';
import { material } from '../../engine/shade.js';
import { rng } from '../../engine/geom.js';

const VS = /* glsl */`
uniform float uTime;
varying vec3 vP;varying vec2 vU;varying float vK;
void main(){vec3 p=position;float top=step(0.5,uv.y);
  p.x+=top*sin(uTime*1.6+p.x*1.3+p.z*0.9)*0.035;p.z+=top*cos(uTime*1.3+p.x*0.7)*0.03;
  vP=p;vU=uv;vK=normal.x;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const FS = /* glsl */`
varying vec3 vP;varying vec2 vU;varying float vK;uniform sampler2D uMap;
void main(){vec4 t=texture2D(uMap,vU,-0.7);if(t.a<0.3)discard;
  vec3 a=lin(t.rgb)*(0.5+0.6*vU.y)*vK;float sh=shadow(vP,vec3(0.,1.,0.));
  vec3 c=a*(uSunC*0.62*sh+ambient(vec3(0.,1.,0.)));gl_FragColor=vec4(fin(c,vP),1.);}`;

export function grassCards(tex) {
  const r = rng(31), p = [], uv = [], n = [];
  const patch = (poly, density, hmin, hmax) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of poly) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    const inside = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const count = Math.round((x1 - x0) * (z1 - z0) * density);
    for (let i = 0; i < count; i++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (!inside(x, z)) continue;
      const h = hmin + r() * (hmax - hmin), w = 0.35 + h * (0.5 + r() * 0.4), a = r() * 3.1416, cell = Math.floor(r() * 4), u0 = cell * 0.25, k = 0.8 + r() * 0.4;
      for (const da of [0, 1.5708]) {
        const c = Math.cos(a + da) * w / 2, s = Math.sin(a + da) * w / 2;
        const A = [x - c, 0, z - s], B = [x + c, 0, z + s], C = [x + c, h, z + s], D = [x - c, h, z - s];
        p.push(...A, ...B, ...C, ...A, ...C, ...D); uv.push(u0, 0, u0 + 0.25, 0, u0 + 0.25, 1, u0, 0, u0 + 0.25, 1, u0, 1); for (let q = 0; q < 6; q++) n.push(k, 0, 0);
      }
    }
  };
  patch([[130.5, 88.05], [129.8, 104.4], [128.4, 104.4], [128.4, 88.1]], 18, 0.2, 0.45);
  patch([[119.1, 103.7], [121.1, 103.8], [121.0, 91.4], [120.6, 90.7], [119.95, 91.0], [119.7, 93.6]], 10, 0.22, 0.5);
  patch([[131.7, 69.6], [131.3, 73.1], [129.9, 73.0], [130.2, 69.4]], 3, 0.12, 0.3);
  patch([[145.5, 121.4], [152.2, 121.4], [152.5, 127.9], [145.4, 127.9]], 2.2, 0.1, 0.28);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3));
  const m = new T.Mesh(g, material({ name: 'grass', vs: VS, fs: FS, side: T.DoubleSide, uniforms: { uMap: { value: tex } } }));
  m.frustumCulled = false; m.userData.noShadow = true; m.name = 'grass';
  return m;
}
