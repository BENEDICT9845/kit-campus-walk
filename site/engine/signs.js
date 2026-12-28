// Building signs: a plate with the building number and name at each entrance. The plates always
// turn towards the visitor and grow a little with distance, so they can be read while walking.
// All signs are one mesh with one texture that is drawn in the browser (nothing to download).
// list: [{ id, num, name, x, z }]   x, z: where the sign stands (metres)
import * as T from 'three';

const COLS = 10, CW = 192, CH = 96;

function atlas(list, aniso) {
  const rows = Math.ceil(list.length / COLS), W = 2048, H = 2 ** Math.ceil(Math.log2(rows * CH));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = (px, w) => `${w} ${px}px system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif`;
  const fit = (text, px, w, max) => { for (; px > 11; px--) { g.font = font(px, w); if (g.measureText(text).width <= max) break; } return px; };
  g.save();
  list.forEach((L, i) => {
    const x = (i % COLS) * CW + CW / 2, y = Math.floor(i / COLS) * CH, max = CW - 22;
    g.restore(); g.save(); g.beginPath(); g.rect(x - CW / 2, y, CW, CH); g.clip();      // nothing may reach into the next sign
    if (!L.name) { fit(L.num, 58, 700, max); g.fillText(L.num, x, y + CH / 2 + 2); return; }
    if (!L.num) { let a = L.name, b = ''; const w = L.name.split(' '); if (w.length > 1) { const m = Math.ceil(w.length / 2); a = w.slice(0, m).join(' '); b = w.slice(m).join(' '); }
      const px = Math.min(fit(a, 30, 700, max), fit(b || a, 30, 700, max)); g.font = font(px, 700); if (b) { g.fillText(a, x, y + CH / 2 - px * 0.56); g.fillText(b, x, y + CH / 2 + px * 0.6); } else g.fillText(a, x, y + CH / 2); return; }
    fit(L.num, 46, 700, max); g.fillText(L.num, x, y + 31);
    let a = L.name, b = ''; g.font = font(19, 600);
    const w = a.match(/[^ -]+[ -]*/g) || [a];            // parts that end with a space or a hyphen
    if (g.measureText(a).width > max && w.length > 1) {  // two lines, split where the longer one is shortest
      const two = (k) => [w.slice(0, k).join('').trim(), w.slice(k).join('').trim()], wide = (k) => Math.max(...two(k).map((t) => g.measureText(t).width));
      let k = 1; for (let n = 2; n < w.length; n++) if (wide(n) < wide(k)) k = n; [a, b] = two(k);
    }
    if (b) { const px = Math.min(fit(a, 17, 600, max), fit(b, 17, 600, max)); g.font = font(px, 600); g.fillText(a, x, y + 62); g.fillText(b, x, y + 62 + px + 1); }
    else { fit(a, 27, 600, max); g.fillText(a, x, y + 72); }
  });
  g.restore();
  const rgba = g.getImageData(0, 0, W, H).data, one = new Uint8Array(W * H);
  for (let i = 0; i < one.length; i++) one[i] = rgba[i * 4];
  const t = new T.DataTexture(one, W, H, T.RedFormat, T.UnsignedByteType);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = aniso || 1; t.unpackAlignment = 1; t.needsUpdate = true;
  return { t, W, H };
}

export function createSigns(list, U, aniso) {
  const { t, W, H } = atlas(list, aniso);
  const pos = [], cor = [], cell = [], idx = []; let b = 0;
  list.forEach((L, i) => {
    const u = (i % COLS) * CW / W, v = Math.floor(i / COLS) * CH / H;
    for (let kind = 0; kind < 2; kind++) {            // 0 plate, 1 post
      for (const [cx, cy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(L.x, 0, L.z); cor.push(cx, cy, kind, i); cell.push(u, v); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3); b += 4;
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aC', new T.BufferAttribute(new Float32Array(cor), 4)); geo.setAttribute('aCell', new T.BufferAttribute(new Float32Array(cell), 2)); geo.setIndex(idx);
  const uni = { uCam: U.uCam, uMap: { value: t }, uCellSize: { value: new T.Vector2(CW / W, CH / H) }, uSel: { value: -1 } };
  const mesh = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute vec4 aC;attribute vec2 aCell;uniform vec3 uCam;uniform vec2 uCellSize;uniform float uSel;varying vec2 vUv;varying vec2 vQ;varying vec3 vK;
void main(){vec2 to=uCam.xz-position.xz;float d=length(to);to/=max(d,0.001);
  float sel=step(abs(aC.w-uSel),0.5);
  float s=clamp(d/15.,1.,mix(3.2,5.5,sel));vec3 right=vec3(to.y,0.,-to.x);
  float base=2.35+0.5*(s-1.),hw=1.2*s,hh=1.2*s;
  vec3 p=vec3(position.x,0.,position.z);
  if(aC.z<0.5){p+=right*aC.x*hw;p.y=base+aC.y*hh;}else{p+=right*aC.x*0.035*s;p.y=aC.y*base;}
  vQ=aC.xy;vUv=aCell+vec2(aC.x*0.5+0.5,1.-aC.y)*uCellSize;
  float far=mix(150.,420.,sel);
  vK=vec3(aC.z,sel,smoothstep(2.2,4.5,d)*(1.-smoothstep(far*0.8,far,d)));
  vec4 v=viewMatrix*vec4(p,1.);vec4 c=projectionMatrix*v;
  // drawn at its place, but tested for depth a little closer, so the wall behind the sign does not cut into it
  vec4 c2=projectionMatrix*(v+vec4(0.,0.,min(hw+0.4,-v.z*0.5),0.));c.z=c2.z/c2.w*c.w;gl_Position=c;}`,
    fragmentShader: `uniform sampler2D uMap;varying vec2 vUv;varying vec2 vQ;varying vec3 vK;
void main(){
  if(vK.x>0.5){gl_FragColor=vec4(vec3(0.16,0.18,0.2),vK.z*0.9);return;}
  vec2 q=vec2(abs(vQ.x)*2.,abs(vQ.y*2.-1.));                       // plate 2 wide, 1 high
  vec2 e=max(q-vec2(2.,1.)+0.24,0.);float sd=length(e)-0.24;float aa=fwidth(sd)+0.0001;
  float plate=1.-smoothstep(-aa,aa,sd),edge=smoothstep(-0.085-aa,-0.085,sd);
  float tx=texture2D(uMap,vUv).r;
  vec3 bg=mix(vec3(0.07,0.11,0.16),vec3(0.02,0.42,0.40),vK.y);
  vec3 col=mix(bg,vec3(1.),max(tx,edge*0.9));
  gl_FragColor=vec4(col,plate*vK.z*0.96);}`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.userData.noShadow = true; mesh.userData.noEnv = true; mesh.name = 'signs';
  const byId = new Map(list.map((L, i) => [L.id, i]));
  return { mesh, select(id) { uni.uSel.value = byId.has(id) ? byId.get(id) : -1; }, count: list.length };
}
