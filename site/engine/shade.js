// Shared light, shadow and colour pipeline. Every material in the engine is a small
// ShaderMaterial built from these chunks, so the whole scene is lit the same way and
// nothing depends on three.js light objects, per-frame shadow maps or post-processing.
import * as T from 'three';

// One set of uniform objects shared by reference between all materials.
export const U = {
  uSun: { value: new T.Vector3(0.53, 0.6, 0.6).normalize() },   // direction towards the sun
  uSunC: { value: new T.Color(3.1, 2.9, 2.55) },                 // linear, already includes intensity
  uSkyC: { value: new T.Color(0.095, 0.185, 0.315) },               // ambient from above
  uGndC: { value: new T.Color(0.27, 0.285, 0.29) },               // ambient bounce from below
  uFogC: { value: new T.Color(0.34, 0.52, 0.82) },
  uFogK: { value: 1 / (520 * 520) },
  uZen: { value: new T.Color(0.105, 0.43, 0.80) },   // sky colours are display values (the sky skips the tone curve)
  uHor: { value: new T.Color(0.47, 0.76, 0.99) },
  uCam: { value: new T.Vector3() },
  uVis: { value: new T.Vector2() },                             // where the visitor stands (x, z)
  uTime: { value: 0 },
  uShown: { value: 1 },                                           // below 1: still coming out of the haze (parts that load later bring their own)
  uSh0: { value: null }, uSh1: { value: null },
  uShM0: { value: new T.Matrix4() }, uShM1: { value: new T.Matrix4() },
  uShP: { value: null }, uShPM: { value: new T.Matrix4() }, uShF: { value: new T.Vector2(0, 1) },              // the map that was just replaced, while it fades out
  uEnv: { value: null }, uEnvP: { value: new T.Vector3() },
  uNoise: { value: null },
  uAround: { value: null }, uAroundBox: { value: new T.Vector4(-1e5, -1e5, 0, 0) },              // coarser photo of the surroundings, same kind of rectangle
  uWide: { value: null }, uMask: { value: null }, uBox: { value: new T.Vector4(-1e5, -1e5, 0, 0) },   // wide aerial photo, ground-type mask, their world rectangle (x0, z0, 1/w, 1/h)
};

// ---- GLSL chunks -------------------------------------------------------------------
export const GL_COMMON = /* glsl */`
uniform vec3 uSun,uSunC,uSkyC,uGndC,uFogC,uZen,uHor,uCam;
uniform float uFogK,uTime,uShown;
uniform highp sampler2DShadow uSh0,uSh1,uShP;
uniform mat4 uShM0,uShM1,uShPM;uniform vec2 uShF;
uniform sampler2D uNoise;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 lin(vec3 c){return c*c*(c*0.305+0.695);}                 // cheap sRGB -> linear
// baked sun shadow: a near and a far static depth map, hardware 2x2 comparison. When one of them is replaced, the old
// one (uShP) stays for a moment and the two are blended: uShF.x says which, uShF.y runs from 0 to 1.
float tap(highp sampler2DShadow s,vec3 a){return texture(s,a);}
// softer 4-tap version for the ground, where shadow edges are seen close up
float tap4(highp sampler2DShadow s,vec3 a,float o){
  return 0.25*(texture(s,vec3(a.xy+vec2(-o,-o*0.4),a.z))+texture(s,vec3(a.xy+vec2(o*0.4,-o),a.z))+texture(s,vec3(a.xy+vec2(o,o*0.4),a.z))+texture(s,vec3(a.xy+vec2(-o*0.4,o),a.z)));
}
bool inNear(vec3 a){return a.x>0.004&&a.x<0.996&&a.y>0.004&&a.y<0.996&&a.z<1.;}
bool inFar(vec3 a){return a.x>0.&&a.x<1.&&a.y>0.&&a.y<1.&&a.z<1.;}
const vec3 BN=vec3(0.,0.,0.00028),BF=vec3(0.,0.,0.0011);
float farShadow(vec3 q,bool soft){
  vec4 w=vec4(q,1.);vec3 a=(uShM1*w).xyz;float s=!inFar(a)?1.:soft?tap4(uSh1,a-BF,0.00035):tap(uSh1,a-BF);
  if(uShF.y<1.&&uShF.x>0.5){a=(uShPM*w).xyz;s=mix(!inFar(a)?1.:soft?tap4(uShP,a-BF,0.00035):tap(uShP,a-BF),s,uShF.y);}
  return s;
}
float sunlight(vec3 q,vec3 qf,bool soft){
  vec4 w=vec4(q,1.);vec3 a=(uShM0*w).xyz;bool near=inNear(a);float s=near?(soft?tap4(uSh0,a-BN,0.00042):tap(uSh0,a-BN)):farShadow(qf,soft);
  if(uShF.y<1.&&uShF.x<0.5){a=(uShPM*w).xyz;bool was=inNear(a);if(near||was)s=mix(was?(soft?tap4(uShP,a-BN,0.00042):tap(uShP,a-BN)):farShadow(qf,soft),s,uShF.y);}
  return s;
}
float shadow(vec3 p,vec3 n){vec3 q=p+n*0.05+uSun*0.03;return sunlight(q,q+n*0.25,false);}
float shadowSoft(vec3 p){vec3 q=p+vec3(0.,0.05,0.)+uSun*0.03;return sunlight(q,q+vec3(0.,0.25,0.),true);}
vec3 skyCol(vec3 v){                                        // display colour of the clear sky
  float h=clamp(v.y,0.,1.);
  vec3 c=mix(uHor,uZen,pow(h,0.5));
  c=mix(c,vec3(0.14,0.52,0.93),0.5*smoothstep(0.12,0.5,h)*(1.-smoothstep(0.5,0.95,h)));
  c=mix(c,vec3(0.66,0.86,1.0),exp(-h*7.)*0.6);            // pale band at the horizon
  float s=max(dot(v,uSun),0.);
  c=mix(c,vec3(0.72,0.90,1.0),pow(s,2.5)*0.62);           // the whole quarter of the sky around the sun is paler
  c+=vec3(1.0,0.97,0.9)*(pow(s,24.)*0.30+pow(s,400.)*3.);
  return c;
}
vec3 ambient(vec3 n){return mix(uGndC,uSkyC,n.y*0.5+0.5)+(1.-n.y*n.y)*vec3(0.060,0.066,0.072);}   // sky above, bounce below, sunlit surroundings sideways
vec3 shade(vec3 alb,vec3 n,float sh,float ao){
  float dn=max(-n.y,0.);dn*=dn;                                  // undersides catch the light bounced off sunlit paving
  return alb*(uSunC*max(dot(n,uSun),0.)*sh+ambient(n)*ao*(1.+1.25*dn*dn*vec3(1.04,1.,.95)));
}
// filmic shoulder, display encoding and the punchy contrast of a sunny photo
vec3 tone(vec3 c){
  c=c*(1.+c*0.11)/(1.+c);
  c=pow(c,vec3(0.4545));
  return mix(c,c*c*(3.-2.*c),0.75);
}
// distance haze + tone; every fragment shader ends with this
vec3 haze(vec3 t,vec3 p){float d=distance(p,uCam);return mix(uFogC+vec3(0.10,0.12,0.10),t,uShown*exp(-d*d*uFogK));}
vec3 fin(vec3 c,vec3 p){return haze(tone(c),p);}
`;

// world position with optional instancing; returns vec4 w
export const GL_VERT = /* glsl */`
#ifdef USE_INSTANCING
#define WMAT (modelMatrix*instanceMatrix)
#else
#define WMAT modelMatrix
#endif
`;

export function material({ vs, fs, uniforms = {}, defines = {}, side = T.FrontSide, transparent = false, depthWrite = true, name = '' }) {
  const m = new T.ShaderMaterial({
    uniforms: { ...U, ...uniforms }, defines, side, transparent, depthWrite, name,
    vertexShader: GL_VERT + vs, fragmentShader: GL_COMMON + fs,
  });
  // share the uniform objects themselves (three clones nothing here, but be explicit)
  for (const k in U) m.uniforms[k] = U[k];
  return m;
}

// Vertex-coloured, lit, shadowed solid. colour.rgb = albedo (sRGB bytes), colour.a = baked occlusion.
// uv.x carries an optional emissive/unlit amount, uv.y a grain amount.
export function solidMaterial(opts = {}) {
  return material({
    name: 'solid', side: opts.side ?? T.FrontSide, defines: opts.defines || {},
    vs: /* glsl */`
attribute vec4 aC;
varying vec3 vP,vN;varying vec4 vC;
void main(){vec4 w=WMAT*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(WMAT)*normal);vC=aC;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fs: /* glsl */`
varying vec3 vP,vN;varying vec4 vC;
void main(){
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  vec3 a=lin(vC.rgb);
  float g=texture2D(uNoise,vP.xz*0.31+vP.y*0.17).r;
  a*=0.94+0.12*g;
  float sh=shadow(vP,n);
  vec3 c=shade(a,n,sh,vC.a);
  gl_FragColor=vec4(fin(c,vP),1.);
}`,
  });
}

// Textured, alpha-tested, lit quads (signs, posters, clock faces, lettering). uv = atlas coordinates.
export function decalMaterial(tex) {
  return material({
    name: 'decal', side: T.DoubleSide, uniforms: { uMap: { value: tex } },
    vs: /* glsl */`
attribute vec4 aC;varying vec3 vP,vN;varying vec4 vC;varying vec2 vU;
void main(){vec4 w=WMAT*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(WMAT)*normal);vC=aC;vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fs: /* glsl */`
varying vec3 vP,vN;varying vec4 vC;varying vec2 vU;uniform sampler2D uMap;
void main(){vec4 t=texture2D(uMap,vU);if(t.a<0.5)discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  vec3 c=shade(lin(t.rgb*vC.rgb),n,shadow(vP,n),vC.a);gl_FragColor=vec4(fin(c,vP),1.);}`,
  });
}

// Thin see-through panes (bus shelter): tinted, with a sky reflection that grows at grazing angles.
export function paneMaterial() {
  return material({
    name: 'pane', side: T.DoubleSide, transparent: true, depthWrite: false,
    vs: /* glsl */`
varying vec3 vP,vN;
void main(){vec4 w=WMAT*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(WMAT)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fs: /* glsl */`
varying vec3 vP,vN;
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vP-uCam);float f=pow(1.-max(dot(-v,n),0.),3.);
  vec3 r=reflect(v,n);vec3 c=skyCol(vec3(r.x,abs(r.y),r.z))*0.8;
  gl_FragColor=vec4(mix(vec3(0.08,0.11,0.12),c,0.35+0.65*f),0.22+0.6*f);}`,
  });
}

// depth-only material used once while baking the shadow maps
export function depthMaterial() {
  return new T.ShaderMaterial({
    name: 'depth', side: T.DoubleSide,
    vertexShader: GL_VERT + `void main(){gl_Position=projectionMatrix*viewMatrix*WMAT*vec4(position,1.);}`,
    fragmentShader: `void main(){gl_FragColor=vec4(1.);}`,
  });
}

// ---- shadow maps -------------------------------------------------------------------
// Two orthographic depth maps seen from the sun (near detail, far coverage) that follow the visitor.
// A new map is drawn a slice at a time into a spare target and swapped in when it is complete, so no
// single frame pays for all of it. The old map then fades into the new one, because tree shadows change a
// little with the detail of the trees. Centres are snapped to whole texels, so shadow edges do not shift.
// Meshes with userData.noShadow are skipped; userData.depthMat replaces the default depth material
// (alpha-tested leaves), userData.farOnly keeps a mesh out of the near map, userData.keepCull lets a
// mesh with correct bounds keep its own culling.
export function createShadows(gl, scene, areas) {
  const dm = depthMaterial(), LAYER = 5, slot = [[U.uSh0, U.uShM0], [U.uSh1, U.uShM1]]; let spare = null, job = null, fading = false; const none = U.uShP.value;
  const settle = () => { fading = false; U.uShF.value.y = 1; U.uShP.value = none; };
  const make = (size) => {
    const dt = new T.DepthTexture(size, size, T.UnsignedShortType);
    dt.compareFunction = T.LessEqualCompare; dt.minFilter = dt.magFilter = T.LinearFilter;
    return new T.WebGLRenderTarget(size, size, { depthTexture: dt, depthBuffer: true, format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false });
  };
  const count = (m) => { const g = m.geometry, p = g.attributes.position; return (g.index ? g.index.count : p ? p.count : 0) / 3 * (m.isInstancedMesh ? m.count : 1); };
  const right = new T.Vector3(), up = new T.Vector3(), ctr = new T.Vector3();
  // which: 0 near, 1 far; x, z: the new centre
  function start(which, x, z) {
    if (fading) settle();                                    // the spare target is needed again
    const c = areas[which], cam = new T.OrthographicCamera(-c.half, c.half, c.half, -c.half, 10, 10 + c.depth), sun = U.uSun.value, px = 2 * c.half / c.size;
    c.x = x; c.z = z;
    right.set(0, 1, 0).cross(sun).normalize(); up.copy(sun).cross(right); ctr.set(x, 0, z);
    const a = ctr.dot(right), b = ctr.dot(up); ctr.addScaledVector(right, Math.round(a / px) * px - a).addScaledVector(up, Math.round(b / px) * px - b);
    cam.position.copy(ctr).addScaledVector(sun, c.depth * 0.5 + 10); cam.up.set(0, 1, 0); cam.lookAt(ctr); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); cam.layers.set(LAYER);
    const q = []; scene.traverseVisible((o) => { if (o.isMesh && !o.userData.noShadow && !(which === 0 && o.userData.farOnly)) q.push(o); });
    q.sort((m, n) => (n.userData.tree ? 1 : 0) - (m.userData.tree ? 1 : 0));          // trees first: their detail levels wait until they are in
    job = { which, cam, q, fresh: true };
  }
  // draws about `budget` triangles of the map in progress
  function step(budget) {
    if (!job) return;
    const part = []; let n = 0; while (job.q.length && (!part.length || n + count(job.q[0]) < budget)) { const m = job.q.shift(); n += count(m); part.push([m, m.material, m.frustumCulled]); m.material = m.userData.depthMat || dm; if (!m.userData.keepCull) m.frustumCulled = false; m.layers.enable(LAYER); }
    const rt = spare || (spare = make(areas[job.which].size)), prev = gl.getRenderTarget(), auto = gl.autoClear; gl.autoClear = false;
    gl.setRenderTarget(rt); if (job.fresh) { gl.clear(); job.fresh = false; }
    gl.render(scene, job.cam); gl.setRenderTarget(prev); gl.autoClear = auto;
    for (const [m, mat, f] of part) { m.material = mat; m.frustumCulled = f; m.layers.disable(LAYER); }
    if (job.q.length) return;
    const [u, M] = slot[job.which]; spare = u.rt || null; if (u.tmp) { u.tmp.dispose(); u.tmp = null; }
    if (u.rt) { U.uShP.value = u.rt.depthTexture; U.uShPM.value.copy(M.value); U.uShF.value.set(job.which, 0); fading = true; }
    M.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(job.cam.projectionMatrix).multiply(job.cam.matrixWorldInverse);
    u.value = rt.depthTexture; u.rt = rt; job = null;
  }
  const finish = () => { while (job) step(1e9); };
  return {
    areas, start, step, finish, now() { job = null; for (const i of [0, 1]) { start(i, areas[i].x, areas[i].z); finish(); } settle(); },
    // goes on blending from the old map to the new one
    fade(dt) { if (fading && (U.uShF.value.y += dt / 0.5) >= 1) settle(); return fading; },
    get busy() { return !!job; }, get holdTrees() { return !!job && !!job.q.length && !!job.q[0].userData.tree; },
  };
}

// Uploads a mesh to the graphics chip and readies its shader before it is first seen, by drawing it into one pixel.
export function createWarmer(gl, scene, camera) {
  const rt = new T.WebGLRenderTarget(1, 1), cam = camera.clone(), LAYER = 6; cam.layers.set(LAYER);
  return (mesh) => {
    const v = mesh.visible, f = mesh.frustumCulled, prev = gl.getRenderTarget(); mesh.visible = true; mesh.frustumCulled = false; mesh.layers.enable(LAYER);
    gl.setRenderTarget(rt); gl.render(scene, cam); gl.setRenderTarget(prev); mesh.visible = v; mesh.frustumCulled = f; mesh.layers.disable(LAYER);
  };
}

// tiny stand-ins so materials can compile and draw before the bakes have run
export function placeholders(gl) {
  if (!U.uSh0.value) {
    for (const u of [U.uSh0, U.uSh1, U.uShP]) {
      const d = new T.DepthTexture(2, 2, T.UnsignedShortType); d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter;
      const rt = new T.WebGLRenderTarget(2, 2, { depthTexture: d });
      const prev = gl.getRenderTarget(); gl.setRenderTarget(rt); gl.clear(); gl.setRenderTarget(prev);
      u.value = d; u.tmp = rt;
    }
    U.uShM0.value.makeScale(0, 0, 0); U.uShM1.value.makeScale(0, 0, 0);     // maps everything outside -> lit
  }
  if (!U.uEnv.value) {
    const px = new T.DataTexture(new Uint8Array([120, 160, 220, 255]), 1, 1); px.needsUpdate = true;
    const ct = new T.CubeTexture([px, px, px, px, px, px]); ct.needsUpdate = true; U.uEnv.value = ct;
  }
  if (!U.uNoise.value) { const px = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); px.needsUpdate = true; U.uNoise.value = px; }
  if (!U.uWide.value) { const px = new T.DataTexture(new Uint8Array([70, 92, 60, 255]), 1, 1); px.needsUpdate = true; U.uWide.value = px; U.uAround.value = px; const m = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); m.needsUpdate = true; U.uMask.value = m; }
}

// ---- static reflection cube ---------------------------------------------------------
// One cube map rendered at load from a chosen point; glass uses it with a simple
// parallax correction. Meshes with userData.noEnv are hidden while capturing.
export function bakeEnv(gl, scene, pos, size = 256) {
  const rt = U.uEnv.rt || new T.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
  const cc = new T.CubeCamera(0.5, 1200, rt); cc.position.copy(pos);
  const hid = [];
  scene.traverse(o => { if (o.isMesh && o.userData.noEnv && o.visible) { o.visible = false; hid.push(o); } });
  const cam0 = U.uCam.value.clone(); U.uCam.value.copy(pos);
  cc.update(gl, scene);
  U.uCam.value.copy(cam0);
  for (const o of hid) o.visible = true;
  U.uEnv.value = rt.texture; U.uEnv.rt = rt; U.uEnvP.value.copy(pos);
  return rt;
}

// ---- sky ---------------------------------------------------------------------------
export function skyMesh() {
  const m = new T.Mesh(new T.SphereGeometry(1300, 24, 12), material({
    name: 'sky', side: T.BackSide, depthWrite: false,
    vs: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position=p.xyww;}`,
    fs: `varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=skyCol(vec3(v.x,max(v.y,0.),v.z));gl_FragColor=vec4(c,1.);}`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; m.userData.noShadow = true;
  return m;
}
