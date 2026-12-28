// Ground of the forecourt and the street: one pre-cut, non-overlapping mesh from data.json,
// split per surface type. Each surface has a small procedural shader variant (slab joints,
// asphalt wear, zigzag pavers, setts, markings, drains ...), lit and shadowed like everything else.
import * as T from 'three';
import { material, U } from '../../engine/shade.js';
import { b64 } from '../../engine/load.js';

const VS = /* glsl */`
varying vec3 vP;
#if MAT==18
attribute float aKind;varying float vK;
#endif
void main(){
#if MAT==18
  vK=aKind;
#endif
  vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

const FS = /* glsl */`
varying vec3 vP;
#if MAT==18
varying float vK;
#endif
uniform sampler2D uFar,uWide,uMask,uAround;uniform vec4 uBox,uAroundBox;
uniform vec2 uHole[8];
const vec2 E=vec2(0.9972,0.0747),N=vec2(0.0747,-0.9972);      // building axes: across rows, along rows
float aaline(float d,float w,float px){return clamp((w-d)/max(px,1e-4)+0.5,0.,1.)*min(1.,w*5./max(px,1e-4));}
void main(){
  vec2 w=vP.xz;vec3 a;float sh=shadowSoft(vP);float ao=1.;
  vec4 n1=texture2D(uNoise,w*0.83),n2=texture2D(uNoise,w*0.071+0.37);
  float dist=distance(vP,uCam);
#if MAT==1
  // large pale concrete slabs laid in lanes parallel to the building, staggered cross joints
  vec2 q=vec2(dot(w,E),dot(w,N));
  float per=2.2,rr=mod(q.x,per),r0,r1,row;
  if(rr<0.55){row=0.;r0=0.;r1=0.55;}else if(rr<0.95){row=1.;r0=0.55;r1=0.95;}else if(rr<1.65){row=2.;r0=0.95;r1=1.65;}else{row=3.;r0=1.65;r1=2.2;}
  float rid=floor(q.x/per)*4.+row;
  float L=0.6+floor(h1(vec2(rid,7.))*3.)*0.3,off=h1(vec2(rid,3.))*L;
  float s=(q.y+off)/L,si=floor(s),fs=fract(s)*L;
  float px=fwidth(q.x)+fwidth(q.y);
  float dj=min(min(rr-r0,r1-rr),min(fs,L-fs));
  float t=h1(vec2(rid,si)),t2=h1(vec2(si,rid+9.));
  a=mix(vec3(0.585,0.60,0.61),vec3(0.655,0.665,0.67),t);
  a*=mix(vec3(1.),vec3(0.96,0.94,0.91),step(0.9,t2));                // a few warmer, older slabs
  a*=0.90+0.16*n2.g+0.07*(n1.r-0.5);
  a*=1.-0.10*smoothstep(0.55,0.9,n2.a)*n2.g;                           // faint stains
  a*=1.-0.6*aaline(dj,0.0055,px);                                  // slightly darker slab edges
#elif MAT==2||MAT==11
  // asphalt: road (2) and the lighter, browner cycle path (11)
  float g=n1.r*0.6+texture2D(uNoise,w*3.7).r*0.4;
  #if MAT==2
  a=vec3(0.115,0.118,0.125)*(0.78+0.44*g);
  float tr=0.5+0.5*cos((w.x-120.6)*1.795);                             // wheel tracks, lane width 3.5 m
  a*=1.+0.16*tr*n2.g;
  a=mix(a,vec3(0.17,0.165,0.16),smoothstep(0.62,0.86,texture2D(uNoise,vec2(w.x*0.21,w.y*0.017)).a)*0.55);
  a*=1.-0.35*smoothstep(0.80,0.95,texture2D(uNoise,vec2(w.x*0.9,w.y*0.045)+0.2).a)*step(0.5,n2.g); // sealed cracks
  #else
  a=vec3(0.20,0.185,0.17)*(0.80+0.40*g)*(0.9+0.2*n2.g);
  #endif
  a+=n1.b*0.05*step(dist,25.);
#elif MAT==3
  // interlocking zigzag concrete pavers, 22.5 x 11.2 cm
  vec2 q=vec2(dot(w,E),dot(w,N));
  float ry=q.y/0.1125,ri=floor(ry);
  float zz=abs(fract(ry)-0.5)*2.;                                      // 0 at row centre
  float bx=(q.x+ (mod(ri,2.)*0.1125) + (zz-0.5)*0.034)/0.225;
  float bi=floor(bx);
  float px=fwidth(q.x)+fwidth(q.y);
  float dj=min(min(fract(bx),1.-fract(bx))*0.225,min(fract(ry),1.-fract(ry))*0.1125);
  float t=h1(vec2(bi,ri));
  a=mix(vec3(0.33,0.33,0.335),vec3(0.43,0.425,0.42),t)*(0.86+0.24*n2.g+0.10*(n1.r-0.5));
  a*=1.-0.5*aaline(dj,0.006,px);
#elif MAT==4
  // small granite setts
  vec2 q=vec2(dot(w,E),dot(w,N))/0.105;vec2 f=fract(q)-0.5;vec2 id=floor(q);
  float px=(fwidth(q.x)+fwidth(q.y));
  float t=h1(id);
  a=mix(vec3(0.27,0.255,0.25),vec3(0.38,0.36,0.345),t)*(0.9+0.2*n1.r);
  float e=max(abs(f.x),abs(f.y));
  a*=1.-0.45*smoothstep(0.36,0.5,e)*clamp(0.6/px,0.,1.)-0.12*clamp(1.-0.6/px,0.,1.);
#elif MAT==5
  // mown/unmown grass base (blade cards stand on top of it)
  a=mix(vec3(0.07,0.13,0.03),vec3(0.14,0.20,0.05),n2.g)*(0.7+0.6*n1.r);
  a=mix(a,vec3(0.22,0.19,0.10),smoothstep(0.6,0.9,n2.a)*0.4);
#elif MAT==6
  // road paint, worn
  float g=n1.r*0.6+texture2D(uNoise,w*3.7).r*0.4;
  a=mix(vec3(0.115,0.118,0.125)*(0.8+0.4*g),vec3(0.74,0.74,0.72),0.62+0.38*smoothstep(0.25,0.6,g+n2.g*0.6-0.3));
#elif MAT==7
  // slot drain: cast grating with bars across the channel
  float along=(abs(w.x-(138.5-0.0763*(w.y-45.)))<0.3)?w.y:dot(w,vec2(0.4865,0.8737));
  float px=fwidth(along)*50.;
  float bar=smoothstep(0.25,0.35,abs(fract(along*25.)-0.5)*2.*clamp(1./px,0.,1.)+0.3*clamp(1.-1./px,0.,1.));
  a=mix(vec3(0.03,0.03,0.035),vec3(0.23,0.235,0.25),bar)*(0.85+0.3*n1.r);
#elif MAT==8
  // tactile attention field: pale studs
  vec2 q=w/0.075;vec2 f=fract(q)-0.5;float px=fwidth(q.x)+fwidth(q.y);
  float stud=1.-smoothstep(0.26,0.34,length(f));
  a=vec3(0.50,0.50,0.50)*(0.9+0.2*n1.r);
  a=mix(a,a*mix(1.25,1.06,clamp(px,0.,1.)),stud);a*=1.-0.3*(1.-stud)*clamp(1.-px,0.,1.)*step(0.3,length(f));
#elif MAT==9
  // cast-iron manhole cover, rusty orange-brown
  float md=9.;vec2 mc=vec2(0.);for(int i=0;i<8;i++){float d=distance(w,uHole[i]);if(d<md){md=d;mc=uHole[i];}}
  vec2 r=w-mc;float an=atan(r.y,r.x);
  float px=fwidth(md)*40.;
  float ring=0.5+0.5*sin(md*118.);float rad=0.5+0.5*sin(an*28.);
  float rel=mix(ring*step(md,0.33)*0.6+rad*0.4*step(md,0.33),0.5,clamp(px,0.,1.));
  a=mix(vec3(0.20,0.085,0.045),vec3(0.36,0.16,0.075),rel)*(0.8+0.4*n1.r);
  a=mix(a,vec3(0.16,0.14,0.13),smoothstep(0.365,0.385,md));           // frame
#elif MAT==10
  // granite kerb
  a=vec3(0.55,0.54,0.52)*(0.85+0.3*n1.r)*(0.92+0.16*n2.g);
  a*=1.-0.4*aaline(abs(fract(w.y)-0.5),0.012,fwidth(w.y));
#elif MAT==12
  // dark ribbed guide strip
  float gc=dot(w,vec2(-0.3546,0.9350));                                  // across the strip towards the door
  float px=fwidth(gc)*20.;
  a=vec3(0.085,0.088,0.095)*(0.85+0.3*n1.r)*mix(0.75+0.5*smoothstep(0.3,0.7,abs(fract(gc*20.)-0.5)*2.),1.,clamp(px,0.,1.));
#elif MAT==14
  // pale ribbed guide strip running diagonally across the square
  float gc=dot(w,vec2(-0.8737,0.4865));float px=fwidth(gc)*28.;
  a=vec3(0.36,0.375,0.37)*(0.88+0.24*n1.r)*mix(0.80+0.34*smoothstep(0.25,0.75,abs(fract(gc*28.)-0.5)*2.),1.,clamp(px,0.,1.));
  a*=mix(vec3(1.),vec3(0.82,0.98,0.96),smoothstep(0.55,0.8,n2.g));
#elif MAT==15||MAT==16
  // campus paving: small rectangular concrete pavers in running bond (grey), or the sand-coloured ones of the Mensa forecourt
  vec2 q=vec2(dot(w,E),dot(w,N));
  float ry=q.y/0.105,ri=floor(ry);float bx=(q.x+mod(ri,2.)*0.105)/0.21,bi=floor(bx);
  float px=fwidth(q.x)+fwidth(q.y);
  float dj=min(min(fract(bx),1.-fract(bx))*0.21,min(fract(ry),1.-fract(ry))*0.105);
  float t=h1(vec2(bi,ri));
  #if MAT==15
  a=mix(vec3(0.30,0.305,0.31),vec3(0.42,0.42,0.415),t);
  a*=mix(vec3(1.),vec3(1.05,0.99,0.93),smoothstep(0.5,0.8,n2.a));               // patches of older, warmer stones
  #else
  a=mix(vec3(0.47,0.40,0.31),vec3(0.60,0.52,0.41),t);
  #endif
  a*=0.86+0.22*n2.g+0.10*(n1.r-0.5);
  a*=1.-0.12*smoothstep(0.6,0.9,texture2D(uNoise,w*0.023+0.61).g);              // large worn areas
  a*=1.-0.45*aaline(dj,0.005,px);
#elif MAT==18
  // laid on top by campus/centre.js: red brick forecourt (0), grey stones with a grid of white ones (1), red cycle strip (2),
  // dark stones (3) and brown-grey stones (4) of the library forecourt
  vec2 q=vec2(dot(w,E),dot(w,N));
  float ry=q.y/0.105,ri=floor(ry);float bx=(q.x+mod(ri,2.)*0.105)/0.21,bi=floor(bx);
  float px=fwidth(q.x)+fwidth(q.y),dj=min(min(fract(bx),1.-fract(bx))*0.21,min(fract(ry),1.-fract(ry))*0.105),t=h1(vec2(bi,ri));
  if(vK<0.5)a=mix(vec3(0.30,0.145,0.10),vec3(0.40,0.205,0.145),t);
  else if(vK<1.5){a=mix(vec3(0.215,0.215,0.225),vec3(0.29,0.29,0.295),t);
    vec2 g=abs(fract((q-vec2(-140.22,-103.74))/vec2(2.93,2.73)+0.5)-0.5)*vec2(2.93,2.73);a=mix(a,vec3(0.60,0.60,0.58),aaline(max(g.x,g.y),0.27,px));}
  else if(vK<2.5)a=mix(vec3(0.31,0.13,0.10),vec3(0.38,0.17,0.13),t);
  else if(vK<3.5)a=mix(vec3(0.145,0.14,0.135),vec3(0.20,0.19,0.185),t);
  else a=mix(vec3(0.34,0.30,0.265),vec3(0.43,0.385,0.345),t);
  a*=0.86+0.22*n2.g+0.10*(n1.r-0.5);a*=1.-0.4*aaline(dj,0.005,px);
#elif MAT==17
  // ground under shrubs and trees: dark soil with leaf litter
  a=mix(vec3(0.050,0.045,0.028),vec3(0.11,0.10,0.055),n2.g)*(0.7+0.6*n1.r);
  a=mix(a,vec3(0.06,0.10,0.03),smoothstep(0.5,0.8,n2.a)*0.6);
#elif MAT==13
  a=mix(vec3(0.42,0.40,0.36),vec3(0.56,0.54,0.49),n1.r)*(0.85+0.3*n2.g);
#else
  // everything further away: the aerial photograph, with a little grain close by
  vec2 uv=(w+300.)/600.,uw=(w-uBox.xy)*uBox.zw;
  float inW=step(0.003,uw.x)*step(uw.x,0.997)*step(0.003,uw.y)*step(uw.y,0.997);
  if(max(abs(w.x),abs(w.y))<297.)a=lin(texture2D(uFar,uv).rgb);else{vec2 ua=(w-uAroundBox.xy)*uAroundBox.zw;vec3 o=mix(vec3(0.10,0.14,0.07),lin(texture2D(uAround,ua).rgb),step(0.003,ua.x)*step(ua.x,0.997)*step(0.003,ua.y)*step(ua.y,0.997));a=mix(o,lin(texture2D(uWide,uw).rgb),inW);}
  float l=dot(a,vec3(0.3,0.5,0.2));
  a=mix(a,vec3(l)*vec3(1.03,1.,0.95),0.25)*1.05;
  a*=0.85+0.3*n1.r*clamp(30./dist,0.,1.);
  // mapped ground types of the wider campus: paving, green, asphalt (plain versions of the detailed surfaces)
  vec3 mk=texture2D(uMask,uw).rgb*inW;float cls=max(mk.r,max(mk.g,mk.b));
  vec2 pq=vec2(dot(w,E),dot(w,N));float ry=pq.y/0.105,bx=(pq.x+mod(floor(ry),2.)*0.105)/0.21;
  float jn=min(min(fract(bx),1.-fract(bx))*0.21,min(fract(ry),1.-fract(ry))*0.105),ppx=fwidth(pq.x)+fwidth(pq.y);
  vec3 pv=mix(vec3(0.31,0.315,0.32),vec3(0.42,0.42,0.415),h1(vec2(floor(bx),floor(ry))))*(0.86+0.22*n2.g+0.10*(n1.r-0.5))*(1.-0.45*aaline(jn,0.005,ppx));
  vec3 gr=mix(vec3(0.07,0.13,0.03),vec3(0.14,0.20,0.05),n2.g)*(0.7+0.6*n1.r);gr=mix(gr,vec3(0.22,0.19,0.10),smoothstep(0.6,0.9,n2.a)*0.4);
  vec3 as=vec3(0.185,0.18,0.172)*(0.80+0.40*(n1.r*0.6+texture2D(uNoise,w*3.7).r*0.4))*(0.9+0.2*n2.g);
  a=mix(a,(pv*mk.r+gr*mk.g+as*mk.b)/max(mk.r+mk.g+mk.b,0.001),smoothstep(0.25,0.6,cls));
  sh=mix(1.,sh,mix(0.72,1.,smoothstep(0.25,0.6,cls)));
#endif
  vec3 c=shade(a,vec3(0.,1.,0.),sh,ao);
  gl_FragColor=vec4(fin(c,vP),1.);
}`;

// m: surface type, see the shader
export const groundMaterial = (m, farTex = null, holes = Array.from({ length: 8 }, () => new T.Vector2(9999, 9999))) => material({ name: 'ground' + m, vs: VS, fs: FS, side: T.DoubleSide, defines: { MAT: m }, uniforms: { uFar: { value: farTex }, uHole: { value: holes } } });

export function buildGround(data, farTex, holes) {
  const g = data.ground, P = b64(g.p, Int16Array), Mt = b64(g.m, Uint8Array), I = b64(g.i, g.wide ? Uint32Array : Uint16Array);
  const group = new T.Group();
  const byMat = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const m = Mt[I[t]]; let arr = byMat.get(m); if (!arr) byMat.set(m, arr = []);
    for (let k = 0; k < 3; k++) { const i = I[t + k]; arr.push(P[i * 2] / (g.ps || 100), 0, P[i * 2 + 1] / (g.ps || 100)); }
  }
  // the world beyond the detailed rectangle: four big quads carrying the aerial photo
  const [x0, z0, x1, z1] = data.domain, R = 1500, far = byMat.get(0) || []; byMat.set(0, far);
  const quad = (ax, az, bx, bz) => far.push(ax, 0, az, ax, 0, bz, bx, 0, bz, ax, 0, az, bx, 0, bz, bx, 0, az);
  quad(-R, -R, R, z0); quad(-R, z1, R, R); quad(-R, z0, x0, z1); quad(x1, z0, R, z1);
  const hv = []; for (let i = 0; i < 8; i++) hv.push(new T.Vector2(...(holes[i] || [9999, 9999])));
  for (const [m, arr] of byMat) {
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(arr), 3));
    const mesh = new T.Mesh(geo, groundMaterial(m, farTex, hv)); mesh.frustumCulled = false; mesh.userData.noShadow = true; mesh.renderOrder = -5; mesh.name = 'ground' + m;
    group.add(mesh);
  }
  return group;
}

// Soft dark blobs under things that stand on the ground (ambient contact shadow).
// items: [x, z, radiusX, radiusZ, rotation, strength]
export function contactShadows(items) {
  const p = [], uv = [], st = [];
  for (const [x, z, rx, rz, rot = 0, k = 0.5] of items) {
    const c = Math.cos(rot), s = Math.sin(rot), y = 0.012;
    const P = (lx, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
    const a = P(-rx, -rz), b = P(-rx, rz), e = P(rx, rz), f = P(rx, -rz);
    p.push(...a, ...b, ...e, ...a, ...e, ...f); uv.push(-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1); for (let i = 0; i < 6; i++) st.push(k);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3));
  geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute('aK', new T.BufferAttribute(new Float32Array(st), 1));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendEquation: T.AddEquation,
    vertexShader: `attribute float aK;varying vec2 q;varying float k;void main(){q=uv;k=aK;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;varying float k;void main(){float d=length(q);float s=1.-k*pow(max(1.-d,0.),1.6);gl_FragColor=vec4(vec3(s),1.);}`,
  });
  const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.userData.noShadow = true; m.userData.noEnv = false; m.renderOrder = -4; m.name = 'contact';
  return m;
}
