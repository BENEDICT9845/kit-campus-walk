// Loading helpers: streamed fetch with honest byte progress, base64 typed arrays, textures.
import * as T from 'three';

export function makeLoader(onProgress) {
  let loaded = 0, total = 0;
  const report = () => onProgress && onProgress(loaded, total);
  // a phone can lose its connection for a moment: try three times before giving up
  async function get(url, size) {
    total += size || 0; report();
    for (let n = 0; ; n++) {
      const before = loaded;
      try { return await once(url, size); }
      catch (e) { loaded = before; report(); if (n === 2 || e.status === 404) throw e; await new Promise((r) => setTimeout(r, 800 * (n * 2 + 1))); }
    }
  }
  async function once(url, size) {
    const r = await fetch(url);
    if (!r.ok) throw Object.assign(new Error(url + ' ' + r.status), { status: r.status });
    if (!r.body || !r.body.getReader) { const b = await r.blob(); loaded += size || b.size; report(); return b; }
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; loaded += value.length; report(); }
    if (size && got !== size) { loaded += size - got; report(); }      // compressed transfer: count the declared size
    return new Blob(parts);
  }
  return {
    get, bytes: () => loaded,
    json: async (url, size) => JSON.parse(await (await get(url, size)).text()),
    // binary bundle: uint32 header length, JSON header { arrays: { name: [dtype, offset, count] } }, then the raw arrays
    // `packed`: [url, size] of a gzip copy, a third of the size; most hosts do not compress binary files themselves
    bin: async (url, size, packed) => {
      let blob = null;
      if (packed && self.DecompressionStream) {
        blob = await get(...packed); const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
        if (h[0] === 0x1f && h[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();       // else the host already unpacked it
      }
      const buf = await (blob || await get(url, size)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
      const T_ = { '<i2': Int16Array, '<u2': Uint16Array, '|i1': Int8Array, '|u1': Uint8Array, '<u4': Uint32Array, '<f4': Float32Array };
      for (const k in h.arrays) { const [t, o, c] = h.arrays[k]; h[k] = new T_[t](buf, 4 + n + o, c); }
      return h;
    },
    texture: async (url, size, { aniso = 4, srgb = false } = {}) => {
      const blob = await get(url, size);
      let img;
      if (self.createImageBitmap) img = await createImageBitmap(blob);
      else img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(blob); });
      const t = new T.Texture(img); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
      t.anisotropy = aniso; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.needsUpdate = true;
      return t;
    },
  };
}

export function b64(s, Ctor) {
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Ctor(u.buffer);
}
