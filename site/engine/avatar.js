// Third-person view: a walking figure for the visitor and a camera that follows behind it.
// The camera is pulled in where a wall or a tree crown would come between it and the figure;
// pulled in all the way it is the first-person view again. Two draw calls (figure, shadow).
import * as T from 'three';
import { Builder, hex } from './geom.js';
import { material } from './shade.js';

const DIST = 4.2, LIFT = 0.45, TILT = 0.10, HEAD = 1.62, NEAR_HIDE = 1.0, NEAR_FULL = 1.9;

const VS = /* glsl */`
uniform float uGait,uAmp;uniform vec3 uSun;
attribute vec4 aC;varying vec3 vP,vN;varying vec4 vC;
void main(){
  vec3 p=position,n=normal;float part=uv.x;
  if(part>0.5){                                    // 1 left leg, 2 right leg, 3 right arm, 4 left arm; uv.y = height of the joint
    float sgn=(part<1.5||(part>2.5&&part<3.5))?1.:-1.;
    float a=sin(uGait)*sgn*(part<2.5?0.55:0.45)*uAmp,c=cos(a),s=sin(a),y=p.y-uv.y;
    p=vec3(p.x,uv.y+y*c-p.z*s,y*s+p.z*c);n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c);
  }
  p.y+=abs(cos(uGait))*0.03*uAmp;
  vec4 w=modelMatrix*vec4(p,1.);
#ifdef FLAT
  w.xyz-=uSun*(w.y/uSun.y);w.y=0.03;
#endif
  vP=w.xyz;vN=normalize(mat3(modelMatrix)*n);vC=aC;gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */`
uniform float uFade;uniform vec3 uPlane;uniform vec2 uRes;varying vec3 vP,vN;varying vec4 vC;
void main(){
  if(uFade<0.99&&h1(floor(gl_FragCoord.xy))>uFade)discard;
#ifdef FLAT
  gl_FragColor=vec4(vec3(mix(1.,0.36,shadow(vP,vec3(0.,1.,0.)))),1.);
  vec2 q=gl_FragCoord.xy/uRes*2.-1.;gl_FragDepth=dot(uPlane,vec3(q,1.))*0.5+0.5;    // the ground's own depth: overlapping limbs do not darken twice
#else
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  gl_FragColor=vec4(fin(shade(lin(vC.rgb),n,shadow(vP,n),vC.a),vP),1.);
#endif
}`;

function figure() {
  const B = new Builder(), coat = hex('#1f8f84'), coatD = hex('#17736a'), leg = hex('#2a3342'), skin = hex('#cf9b78'), hair = hex('#2b1f19'), bag = hex('#e2a63b'), bagD = hex('#b9832a'), shoe = hex('#efece4');
  const tag = (part, pivot, fn) => { const i0 = B.u.length; fn(); for (let i = i0; i < B.u.length; i += 2) { B.u[i] = part; B.u[i + 1] = pivot; } };
  const tag0 = (fn) => tag(0, 0, fn);
  tag0(() => {                                       // faces +z
    B.cyl(0, 0.84, 0, 1.12, 0.165, 0.17, 10, coatD, 1); B.cyl(0, 1.12, 0, 1.4, 0.17, 0.205, 10, coat, 0); B.cyl(0, 1.4, 0, 1.5, 0.205, 0.075, 10, coat, 0);
    B.cyl(0, 1.48, 0, 1.56, 0.052, 0.052, 6, skin, 0); B.cyl(0, 1.54, 0.01, 1.62, 0.07, 0.1, 10, skin, 1); B.cyl(0, 1.62, 0.01, 1.68, 0.1, 0.104, 10, skin, 0);
    B.cyl(0, 1.66, -0.012, 1.76, 0.114, 0.1, 10, hair, 0); B.cyl(0, 1.76, -0.012, 1.81, 0.1, 0.045, 10, hair, 2); B.box(0, 1.63, -0.07, 0.17, 0.12, 0.09, hair);
    B.box(0, 1.19, -0.235, 0.29, 0.42, 0.15, bag); B.box(0, 1.1, -0.325, 0.22, 0.17, 0.05, bagD);
  });
  for (const [sx, part] of [[-1, 1], [1, 2]]) tag(part, 0.9, () => { B.cyl(sx * 0.09, 0.07, 0, 0.9, 0.062, 0.092, 7, leg, 0); B.box(sx * 0.09, 0.045, 0.045, 0.1, 0.09, 0.27, shoe); });
  for (const [sx, part] of [[1, 3], [-1, 4]]) tag(part, 1.42, () => { B.cyl(sx * 0.24, 0.84, 0, 1.44, 0.045, 0.062, 7, coat, 2); B.cyl(sx * 0.24, 0.74, 0, 0.84, 0.04, 0.043, 6, skin, 1); });
  return B.build();
}

// walls(x, z) -> list of nearby segments [ax, az, bx, bz]; crowns: function (x, z) -> nearby [x, z, r, y0]
export function createAvatar({ scene, camera, walls, crowns }) {
  const uni = { uGait: { value: 0 }, uAmp: { value: 0 }, uFade: { value: 1 }, uPlane: { value: new T.Vector3() }, uRes: { value: new T.Vector2() } }, geo = figure();
  const mk = (defines) => { const m = new T.Mesh(geo, material({ name: 'avatar', vs: VS, fs: FS, uniforms: uni, defines, side: T.DoubleSide, transparent: !!defines.FLAT })); m.frustumCulled = false; m.userData.noShadow = m.userData.noEnv = true; return m; };
  const body = mk({}), flat = mk({ FLAT: 1 }), f = flat.material;
  f.blending = T.CustomBlending; f.blendSrc = T.ZeroFactor; f.blendDst = T.SrcColorFactor; f.depthFunc = T.LessDepth; flat.renderOrder = -1;
  const pl = new T.Vector4(), im = new T.Matrix4();
  flat.onBeforeRender = (r, sc, cam) => {              // the plane y = 0.03 in screen space: depth = ax + by + c
    pl.set(0, 1, 0, -0.03).applyMatrix4(im.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert().transpose());
    uni.uPlane.value.set(-pl.x / pl.z, -pl.y / pl.z, -pl.w / pl.z); r.getCurrentViewport(pl); uni.uRes.value.set(pl.z, pl.w);
  };
  const group = new T.Group(); group.name = 'avatar'; group.add(body, flat); group.visible = false; scene.add(group);
  const s = { on: false, close: false, dist: DIST, want: DIST, face: null, fade: 1 };

  // how far back the camera may go, as a share of the full distance
  function clear(x, z, dx, dz, len, y0, dy) {
    let t = 1;
    for (const off of [0, -0.28, 0.28]) {
      const ox = x - dz * off, oz = z + dx * off;
      for (const g of [0, 0.5, 1]) for (const w of walls(x + dx * len * g, z + dz * len * g)) {
        const ex = w[2] - w[0], ez = w[3] - w[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
        const a = ((w[0] - ox) * ez - (w[1] - oz) * ex) / den, b = ((w[0] - ox) * dz - (w[1] - oz) * dx) / den;
        if (a > 0 && a < len && b >= 0 && b <= 1) t = Math.min(t, Math.max(0, a - 0.3) / len);
      }
    }
    if (crowns) for (const c of crowns(x, z)) for (let i = 1; i <= 8; i++) {
      const q = i / 8 * t, px = x + dx * len * q, pz = z + dz * len * q, py = y0 + dy * q;
      if (py > c[3] && Math.hypot(px - c[0], pz - c[1]) < c[2] * 0.85) { t = Math.min(t, Math.max(0, (i - 1) / 8 * t)); break; }
    }
    return t;
  }

  // places the camera for the walker state st; dt = 0 snaps
  function rig(st, dt) {
    const v = Math.hypot(st.vx, st.vz);
    if (s.face === null || dt === 0) s.face = st.bearing;
    if (v > 0.15) { const w = Math.atan2(st.vx, -st.vz); let d = w - s.face; d = Math.atan2(Math.sin(d), Math.cos(d)); s.face += d * (dt ? Math.min(1, dt * 9) : 1); }
    const p = st.pitch - TILT, cp = Math.cos(p), fx = Math.sin(st.bearing), fz = -Math.cos(st.bearing), y0 = HEAD + LIFT;
    let len = DIST * cp, dy = -Math.sin(p) * DIST;
    if (y0 + dy < 0.35) { const k = (y0 - 0.35) / -dy; len *= k; dy *= k; }     // never below the ground
    const t = clear(st.x, st.z, -fx, -fz, len, y0, dy); s.want = s.close ? 0 : t * DIST;       // close: step into the visitor's own eyes
    s.dist = dt ? s.dist + (s.want - s.dist) * Math.min(1, dt * (s.want < s.dist ? (s.close ? 3 : 14) : 2.2)) : s.want;
    const q = s.dist / DIST;
    camera.position.set(st.x - fx * len * q, HEAD + LIFT * Math.min(1, q * 2) + dy * q, st.z - fz * len * q);
    camera.rotation.order = 'YXZ'; camera.rotation.set(p, -st.bearing, 0); camera.updateMatrixWorld();
    const d = Math.hypot(len, dy) * q; s.fade = Math.max(0, Math.min(1, (d - NEAR_HIDE) / (NEAR_FULL - NEAR_HIDE)));
    uni.uFade.value = s.fade; body.visible = flat.visible = s.fade > 0;
    uni.uGait.value = st.bob * (st.auto ? 1.9 : 3.3) * 0.62; uni.uAmp.value += (Math.min(1.15, v / 1.6) - uni.uAmp.value) * (dt ? Math.min(1, dt * 8) : 1);
    group.position.set(st.x, 0, st.z); group.rotation.set(0, Math.PI - s.face, 0); group.updateMatrixWorld(true);
  }
  return { s, rig, group, body, flat, uni, tris: geo.attributes.position.count / 3, set(on) { s.on = on; group.visible = on; s.face = null; } };
}
