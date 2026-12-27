// The way shown in the world: a quiet band on the ground with chevrons drifting towards the
// goal, and a soft light column with a ring at the door: teal for a known door, amber for a likely one,
// a wide ring without a column where only the building is known. When something blocks the visitor,
// amber chevrons show the open way for a few seconds. Two draw calls, three with the chevrons.
import * as T from 'three';

export function createGuide(U) {
  const group = new T.Group(); group.name = 'guide';
  const uni = { uTime: U.uTime, uDone: { value: 0 }, uCam: U.uCam, uLen: { value: 1 }, uTint: { value: new T.Vector3(0.35, 1, 0.9) }, uCol: { value: 1 } };
  const line = (uniforms) => { const m = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: T.DoubleSide,
    vertexShader: `attribute vec2 aS;varying vec2 vS;varying vec3 vP;void main(){vS=aS;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uDone,uLen,uShow;uniform vec3 uCam,uLow,uHigh;varying vec2 vS;varying vec3 vP;
void main(){float s=vS.x-uTime*1.1;float c=fract((s-abs(vS.y)*0.32)/1.7);
  float px=fwidth(vS.x)/1.7;float ch=smoothstep(0.,0.06+px,c)*(1.-smoothstep(0.42,0.50+px,c));ch*=1.-smoothstep(0.25,0.7,px);
  float d=distance(vP,uCam);
  float a=(0.20+0.42*ch)*(1.-pow(abs(vS.y),6.))*smoothstep(uDone-1.,uDone+2.5,vS.x)*smoothstep(1.5,6.,d)*(1.-smoothstep(150.,230.,d))*(1.-smoothstep(uLen-1.2,uLen,vS.x))*uShow;
  gl_FragColor=vec4(mix(uLow,uHigh,ch*0.85),a);}`,
  })); m.frustumCulled = false; m.renderOrder = -2; m.userData.noShadow = true; m.userData.noEnv = true; m.visible = false; group.add(m); return m; };
  Object.assign(uni, { uShow: { value: 1 }, uLow: { value: new T.Vector3(0.05, 0.55, 0.52) }, uHigh: { value: new T.Vector3(0.78, 1, 0.96) } });
  const hintU = { uTime: U.uTime, uCam: U.uCam, uDone: { value: -9 }, uLen: { value: 1 }, uShow: { value: 0 }, uLow: { value: new T.Vector3(0.85, 0.45, 0.05) }, uHigh: { value: new T.Vector3(1, 0.93, 0.6) } };
  const band = line(uni), way = line(hintU); let wayT = 0, wayR = null;
  // door marker
  const g = new T.CylinderGeometry(1.15, 1.15, 14, 28, 1, true); g.translate(0, 7, 0);
  const ring = new T.RingGeometry(0.95, 1.5, 36); ring.rotateX(-Math.PI / 2); ring.translate(0, 0.05, 0);
  const pos = [...g.attributes.position.array, ...ring.attributes.position.array], uv = [...g.attributes.uv.array, ...Array.from(ring.attributes.uv.array, (v, i) => (i % 2 ? -1 : v))];
  const gi = [...g.index.array, ...Array.from(ring.index.array, (i) => i + g.attributes.position.count)];
  const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); mg.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); mg.setIndex(gi);
  const mark = new T.Mesh(mg, new T.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vU;varying vec3 vP;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uCol;uniform vec3 uCam,uTint;varying vec2 vU;varying vec3 vP;
void main(){float d=distance(vP.xz,uCam.xz);float a=vU.y<-0.5?(0.55+0.25*sin(uTime*3.)):pow(1.-vU.y,2.2)*0.5*(0.8+0.2*sin(uTime*2.+vU.y*9.))*uCol;
  a*=smoothstep(1.2,3.5,d);gl_FragColor=vec4(uTint*a,a);}`,
  }));
  mark.frustumCulled = false; mark.renderOrder = 6; mark.userData.noShadow = true; mark.userData.noEnv = true; mark.visible = false; group.add(mark);

  function strip(route, W, Y) {
    const P = route.pts, n = P.length, pos = [], as = [], idx = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], c = P[i];
      let d0x = c[0] - a[0], d0z = c[1] - a[1], d1x = b[0] - c[0], d1z = b[1] - c[1];
      const l0 = Math.hypot(d0x, d0z) || 1, l1 = Math.hypot(d1x, d1z) || 1; d0x /= l0; d0z /= l0; d1x /= l1; d1z /= l1;
      if (i === 0) { d0x = d1x; d0z = d1z; } if (i === n - 1) { d1x = d0x; d1z = d0z; }
      let tx = d0x + d1x, tz = d0z + d1z; const tl = Math.hypot(tx, tz); if (tl < 0.2) { tx = d1x; tz = d1z; } else { tx /= tl; tz /= tl; }
      const k = Math.min(2.2, 1 / Math.max(0.35, tx * d1x + tz * d1z)), nx = -tz * W * k, nz = tx * W * k;
      pos.push(c[0] + nx, Y, c[1] + nz, c[0] - nx, Y, c[1] - nz); as.push(route.cum[i], 1, route.cum[i], -1);
      if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aS', new T.BufferAttribute(new Float32Array(as), 2)); geo.setIndex(idx); return geo;
  }
  function set(route, door, kind) {
    const P = route.pts, n = P.length; way.visible = false;
    band.geometry.dispose(); band.geometry = strip(route, 0.34, 0.04); band.visible = true; uni.uLen.value = route.len; uni.uDone.value = 0;
    const near = kind === 'near', e = near ? P[n - 1] : door || P[n - 1]; uni.uCol.value = near ? 0 : 1; kind === 'confirmed' ? uni.uTint.value.set(0.35, 1, 0.9) : uni.uTint.value.set(1, 0.72, 0.25); mark.scale.set(near ? 3 : 1, 1, near ? 3 : 1); mark.position.set(e[0], 0, e[1]); mark.updateMatrixWorld(true); mark.visible = true;
  }
  // the open way around something: route = { pts, cum, len }, shown for `secs` seconds
  function hint(route, secs = 14) { wayR = route; way.geometry.dispose(); way.geometry = strip(route, 0.42, 0.05); way.visible = true; hintU.uLen.value = route.len; wayT = secs; }
  function tick(dt) { if (!way.visible) return; wayT -= dt; hintU.uShow.value = Math.max(0, Math.min(1, wayT)); if (wayT <= 0) way.visible = false; }
  return { group, set, hint, tick, // the open way on show, if any
    get hinting() { return way.visible ? wayR : null; }, progress(s) { uni.uDone.value = s; }, clear() { band.visible = false; mark.visible = false; } };
}

// Where the campus map ends: a pale hatched line on the ground all along the outline (wider where a
// path crosses it) and, behind it, a bank of mist that hides what lies beyond. It fades in as one
// comes near, so the visitor sees at once that the world stops here and not somewhere before. One draw call.
// ring: flat outline in metres; exits: [x, z, dx, dz] where mapped paths leave it
export function edgeMarks(ring, exits, U) {
  const pos = [], as = [], idx = [], n = ring.length / 2; let b = 0, turn = 0;
  const R = (i) => { const k = ((i % n) + n) % n; return [ring[k * 2], ring[k * 2 + 1]]; };
  for (let i = 0; i < n; i++) { const p = R(i), q = R(i + 1); turn += p[0] * q[1] - q[0] * p[1]; }
  const side = turn > 0 ? 1 : -1, N = [], S = [0];                          // outward normals at the corners, length along the ring
  for (let i = 0; i < n; i++) {
    const p = R(i - 1), q = R(i), r = R(i + 1), l0 = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, l1 = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
    const ax = (q[1] - p[1]) / l0, az = -(q[0] - p[0]) / l0, bx = (r[1] - q[1]) / l1, bz = -(r[0] - q[0]) / l1; let x = ax + bx, z = az + bz; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    const k = side / Math.max(0.5, x * bx + z * bz); N.push([x * k, z * k]); S.push(S[i] + l1);
  }
  const quad = (p, u0, u1, kind) => { pos.push(...p); as.push(u0, 0, kind, u1, 0, kind, u1, 1, kind, u0, 1, kind); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); b += 4; };
  for (let i = 0; i < n; i++) {
    const p = R(i), q = R(i + 1), m = N[i], o = N[(i + 1) % n];
    quad([p[0], 0.04, p[1], q[0], 0.04, q[1], q[0] + o[0] * 0.45, 0.04, q[1] + o[1] * 0.45, p[0] + m[0] * 0.45, 0.04, p[1] + m[1] * 0.45], S[i], S[i + 1], 0);
    for (let k = 0; k < 2; k++) {                                          // a knee-high veil: says "the walk ends here" and leaves the streets and houses beyond in view
      const d = 1.2 + k * 1.6, H = 0.9 + k * 0.35;
      quad([p[0] + m[0] * d, 0, p[1] + m[1] * d, q[0] + o[0] * d, 0, q[1] + o[1] * d, q[0] + o[0] * d, H, q[1] + o[1] * d, p[0] + m[0] * d, H, p[1] + m[1] * d], S[i], S[i + 1], 1);
    }
  }
  for (const [x, z, dx, dz] of exits) {
    const px = -dz * 4, pz = dx * 4, ex = dx * 1.3, ez = dz * 1.3; quad([x - px, 0.05, z - pz, x + px, 0.05, z + pz, x + px + ex, 0.05, z + pz + ez, x - px + ex, 0.05, z - pz + ez], 0, 8, 0);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aS', new T.BufferAttribute(new Float32Array(as), 3)); geo.setIndex(idx);
  const m = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms: { uCam: U.uCam }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute vec3 aS;varying vec3 vS;varying vec3 vP;void main(){vS=aS;vP=position;vec4 p=projectionMatrix*viewMatrix*vec4(position,1.);if(aS.z<0.5)p.z-=0.0006*p.w;gl_Position=p;}`,
    fragmentShader: `uniform vec3 uCam;varying vec3 vS;varying vec3 vP;
void main(){float d=distance(vP.xz,uCam.xz);if(d>90.)discard;
  if(vS.z<0.5){float h=fract((vS.x+vS.y*0.35)/0.9);float px=fwidth(vS.x)*1.1;float st=smoothstep(0.,px,h)*(1.-smoothstep(0.5,0.5+px,h));
    float a=(0.18+0.45*mix(st,0.5,smoothstep(0.3,0.8,px)))*(1.-smoothstep(40.,65.,d));gl_FragColor=vec4(vec3(1.,0.98,0.94),a);}
  else{float a=smoothstep(0.,0.14,vS.y)*(1.-smoothstep(0.25,1.,vS.y))*0.34*smoothstep(0.8,4.,d)*(1.-smoothstep(35.,70.,d));gl_FragColor=vec4(vec3(0.86,0.90,0.95),a);}}`,
  }));
  m.frustumCulled = false; m.renderOrder = 7; m.userData.noShadow = true; m.userData.noEnv = true; m.name = 'edge-marks';
  return m;
}
