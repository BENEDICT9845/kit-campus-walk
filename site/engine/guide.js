// The way shown in the world: a quiet band on the ground with chevrons drifting towards the
// goal, and a soft light column with a ring at the door. Two draw calls.
import * as T from 'three';

export function createGuide(U) {
  const group = new T.Group(); group.name = 'guide';
  const uni = { uTime: U.uTime, uDone: { value: 0 }, uCam: U.uCam, uLen: { value: 1 } };
  const band = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: T.DoubleSide,
    vertexShader: `attribute vec2 aS;varying vec2 vS;varying vec3 vP;void main(){vS=aS;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uDone,uLen;uniform vec3 uCam;varying vec2 vS;varying vec3 vP;
void main(){float s=vS.x-uTime*1.1;float c=fract((s-abs(vS.y)*0.32)/1.7);
  float px=fwidth(vS.x)/1.7;float ch=smoothstep(0.,0.06+px,c)*(1.-smoothstep(0.42,0.50+px,c));ch*=1.-smoothstep(0.25,0.7,px);
  float d=distance(vP,uCam);
  float a=(0.20+0.42*ch)*(1.-pow(abs(vS.y),6.))*smoothstep(uDone-1.,uDone+2.5,vS.x)*smoothstep(1.5,6.,d)*(1.-smoothstep(150.,230.,d))*(1.-smoothstep(uLen-1.2,uLen,vS.x));
  gl_FragColor=vec4(mix(vec3(0.05,0.55,0.52),vec3(0.78,1.,0.96),ch*0.85),a);}`,
  }));
  band.frustumCulled = false; band.renderOrder = -2; band.userData.noShadow = true; band.userData.noEnv = true; band.visible = false; group.add(band);
  // door marker
  const g = new T.CylinderGeometry(1.15, 1.15, 14, 28, 1, true); g.translate(0, 7, 0);
  const ring = new T.RingGeometry(0.95, 1.5, 36); ring.rotateX(-Math.PI / 2); ring.translate(0, 0.05, 0);
  const pos = [...g.attributes.position.array, ...ring.attributes.position.array], uv = [...g.attributes.uv.array, ...Array.from(ring.attributes.uv.array, (v, i) => (i % 2 ? -1 : v))];
  const gi = [...g.index.array, ...Array.from(ring.index.array, (i) => i + g.attributes.position.count)];
  const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); mg.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); mg.setIndex(gi);
  const mark = new T.Mesh(mg, new T.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vU;varying vec3 vP;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime;uniform vec3 uCam;varying vec2 vU;varying vec3 vP;
void main(){float d=distance(vP.xz,uCam.xz);float a=vU.y<-0.5?(0.55+0.25*sin(uTime*3.)):pow(1.-vU.y,2.2)*0.5*(0.8+0.2*sin(uTime*2.+vU.y*9.));
  a*=smoothstep(1.2,3.5,d);gl_FragColor=vec4(vec3(0.35,1.,0.9)*a,a);}`,
  }));
  mark.frustumCulled = false; mark.renderOrder = 6; mark.userData.noShadow = true; mark.userData.noEnv = true; mark.visible = false; group.add(mark);

  function set(route, door) {
    const P = route.pts, n = P.length, pos = [], as = [], idx = [], W = 0.34, Y = 0.04;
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
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aS', new T.BufferAttribute(new Float32Array(as), 2)); geo.setIndex(idx);
    band.geometry.dispose(); band.geometry = geo; band.visible = true; uni.uLen.value = route.len; uni.uDone.value = 0;
    const e = door || P[n - 1]; mark.position.set(e[0], 0, e[1]); mark.updateMatrixWorld(true); mark.visible = true;
  }
  return { group, set, progress(s) { uni.uDone.value = s; }, clear() { band.visible = false; mark.visible = false; } };
}

// Where the mapped campus ends: a pale hatched bar across the way and, behind it, a bank of
// mist that hides what lies beyond. The visitor sees at once that the world stops here. One draw call.
export function edgeMarks(exits, U) {
  const pos = [], as = [], idx = []; let b = 0;
  const quad = (p, kind) => { pos.push(...p); as.push(-1, 0, kind, 1, 0, kind, 1, 1, kind, -1, 1, kind); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); b += 4; };
  for (const [x, z, dx, dz] of exits) {
    const px = -dz, pz = dx;
    { const cx = x + dx * 3.2, cz = z + dz * 3.2, W = 4.2, D = 0.7; quad([cx - px * W - dx * D, 0.04, cz - pz * W - dz * D, cx + px * W - dx * D, 0.04, cz + pz * W - dz * D, cx + px * W + dx * D, 0.04, cz + pz * W + dz * D, cx - px * W + dx * D, 0.04, cz - pz * W + dz * D], 0); }
    for (let k = 0; k < 4; k++) {                                   // mist: upright sheets, one behind the other
      const d = 6.5 + k * 3.2, cx = x + dx * d, cz = z + dz * d, W = 15 + k * 3, H = 5 + k * 1.3;   // kept low, so landmarks beyond stay visible above it
      quad([cx - px * W, 0, cz - pz * W, cx + px * W, 0, cz + pz * W, cx + px * W, H, cz + pz * W, cx - px * W, H, cz - pz * W], 1);
    }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aS', new T.BufferAttribute(new Float32Array(as), 3)); geo.setIndex(idx);
  const m = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms: { uCam: U.uCam }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute vec3 aS;varying vec3 vS;varying vec3 vP;void main(){vS=aS;vP=position;vec4 p=projectionMatrix*viewMatrix*vec4(position,1.);if(aS.z<0.5)p.z-=0.0006*p.w;gl_Position=p;}`,
    fragmentShader: `uniform vec3 uCam;varying vec3 vS;varying vec3 vP;
void main(){float d=distance(vP.xz,uCam.xz);
  if(vS.z<0.5){float h=fract((vS.x*4.2+vS.y*1.4)/0.9);float px=fwidth(vS.x)*4.6;float st=smoothstep(0.,px,h)*(1.-smoothstep(0.5,0.5+px,h));
    float a=(0.2+0.4*st)*(1.-pow(abs(vS.x),8.))*smoothstep(1.,3.,d)*(1.-smoothstep(45.,70.,d));gl_FragColor=vec4(vec3(1.,0.98,0.94),a);}
  else{float a=(1.-smoothstep(0.35,1.,abs(vS.x)))*(1.-smoothstep(0.25,1.,vS.y))*0.62*smoothstep(0.8,4.,d)*(1.-smoothstep(70.,130.,d));gl_FragColor=vec4(vec3(0.86,0.90,0.95),a);}}`,
  }));
  m.frustumCulled = false; m.renderOrder = 7; m.userData.noShadow = true; m.userData.noEnv = true; m.name = 'edge-marks';
  return m;
}
