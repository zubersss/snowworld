// Renderer, asset loading and device facts.
import * as THREE from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const url = p => new URL(p, document.baseURI).href;

export async function createGfx(canvas, { webgl = false, tiny = 0, context = null } = {}) {
  const g0 = {};
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, trackTimestamp: !webgl, forceWebGL: webgl, ...(context ? { context } : {}), powerPreference: 'high-performance' });
  await renderer.init(); g0.timed = v => { renderer.backend.trackTimestamp = v && can; }; const can = renderer.backend.trackTimestamp; g0.timed(false);      // timing the chip costs a little itself, so it is done in the speed test only
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const gpu = renderer.backend.isWebGPUBackend === true;
  // for the builder's tests: which orders the chip had to learn, and when. After the loading screen there should be none, each would be a hitch
  if (__TOOLS__ && gpu) { const U = renderer.backend.pipelineUtils, make = U.createRenderPipeline; g0.made = []; U.createRenderPipeline = function (o, ...a) { g0.made.push(`${g0.ready ? 'late' : 'load'} ${o.context.id}:${o.material.name || o.object.name || Object.keys(o.geometry.attributes).join('+')}:${o.geometry.index?.count}`); return make.call(this, o, ...a); }; }
  const ktx2 = new KTX2Loader().setTranscoderPath(url('lib/')).setWorkerLimit(3).detectSupport(renderer);
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

  // once a picture is with the chip, the page's own copy of it is of no more use: on a phone both come out of the same memory
  const none = new Uint8Array(0), spent = t => { for (const m of t.mipmaps) m.data = none; };
  /** Everything is loaded: the helpers that unpacked the pictures go home. */
  g0.loaded = () => { g0.ready = true; ktx2.dispose(); files.clear(); radiance = null; };
  /** Gives the chip and all its memory back at once. Nothing is drawn after this. */
  g0.end = () => { if (g0.over) return; g0.over = true; try { gpu ? renderer.backend.device.destroy() : renderer.backend.gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* it is gone already */ } };
  /** Waits until the chip has done what it was given. */
  g0.rest = () => gpu ? renderer.backend.device.queue.onSubmittedWorkDone().catch(() => {}) : Promise.resolve();

  /** What f draws goes to the chip in one hand-over, not one for each picture. Only for passes that share no changing values: those would all see the last ones. */
  g0.together = f => { if (!gpu) return f(); const q = renderer.backend.device.queue, L = []; q.submit = a => { for (const c of a) L.push(c); }; try { f(); } finally { delete q.submit; if (L.length) q.submit(L); } };

  // The unpacker comes through the same door as everything else (read, below). Three's own loader reads a file bit by bit, which the app's file server need not do.
  const unpacker = async () => { const [a, b] = await Promise.all([read('lib/basis_transcoder.js'), read('lib/basis_transcoder.wasm')]); THREE.Cache.enabled = true; THREE.Cache.add('file:' + url('lib/basis_transcoder.js'), new TextDecoder().decode(a)); THREE.Cache.add('file:' + url('lib/basis_transcoder.wasm'), b); try { await ktx2.init(); } finally { THREE.Cache.clear(); THREE.Cache.enabled = false; } };
  let unpack = null;
  const files = new Map(); let got = 0, want = 0;
  const g = Object.assign(g0, { renderer, gpu, onprogress: null });
  const open = g.open = new Set(), track = (p, name) => { want++; open.add(name); return p.then(v => { got++; open.delete(name); g.onprogress?.(got / want); return v; }); };
  // Some page hosts refuse .glb, .bin or .ktx2. The build leaves a text copy of each beside it for them.
  const read = async name => {
    const r = await fetch(url(name)).catch(() => null); if (r?.ok) return r.arrayBuffer();
    const t = await fetch(url(name + '.json')); if (!t.ok) throw new Error(`${name}: ${r?.status ?? 'no answer'}`); g.textCopies = true;
    const s = atob((await t.json()).base64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer;
  };
  g.tex = (name, { srgb = false, repeat = true, aniso = 4 } = {}) => {
    if (!files.has(name)) files.set(name, track(Promise.all([read(`assets/tex/${name}.ktx2`), unpack ??= unpacker()]).then(([b]) => new Promise((ok, no) => ktx2.parse(b, ok, no))).then(t => {
      if (__TOOLS__ && tiny) { while (t.mipmaps.length > 1 && t.mipmaps[0].width > tiny) t.mipmaps.shift(); t.image = { width: t.mipmaps[0].width, height: t.mipmaps[0].height }; }      // a build machine's pretended chip has no room for more
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; t.name = name; t.onUpdate = spent; return t;
    }), name));
    return files.get(name);
  };
  g.mesh = async name => {
    const s = (await track(read(`assets/mesh/${name}.glb`).then(b => gltf.parseAsync(b, '')), name)).scene; s.updateMatrixWorld(true); const out = {};
    s.traverse(o => { if (o.isMesh) { const k = o.name || o.parent.name; o.userData.world = o.matrixWorld.clone(); out[k] = o; } }); return out;
  };
  g.bin = name => track(read(name), name);
  // An RGBE channel and its exponent are both bytes. Convert the possible
  // pairs once, with exactly the same rounding as the texture upload.
  let radiance;
  g.hdr = async name => { // two 32-bit sizes, then one shared-exponent pixel (RGBE) per 4 bytes
    const buf = await g.bin(`assets/sky/${name}.bin`), [w, h] = new Uint32Array(buf, 0, 2), s = new Uint8Array(buf, 8), d = new Uint16Array(w * h * 4), one = THREE.DataUtils.toHalfFloat(1);
    if (!radiance) {
      radiance = new Uint16Array(256 * 256);
      for (let e = 0; e < 256; e++) {
        const k = 2 ** (e - 128) / 255;
        for (let c = 0; c < 256; c++) radiance[e * 256 + c] = THREE.DataUtils.toHalfFloat(Math.min(c * k, 65504));
      }
    }
    for (let i = 0; i < d.length; i += 4) { const e = s[i + 3] * 256; for (let c = 0; c < 3; c++) d[i + c] = radiance[e + s[i + c]]; d[i + 3] = one; }
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t;
  };
  g.stack = async (names, opt) => { // several same-sized textures as the layers of one
    const t = await Promise.all(names.map(n => g.tex(n, opt))), m = t[0].mipmaps.map((l, i) => { const k = l.data.byteLength, d = new Uint8Array(k * t.length); t.forEach((x, j) => { const s = x.mipmaps[i].data; d.set(new Uint8Array(s.buffer, s.byteOffset, s.byteLength), k * j); }); return { data: d, width: l.width, height: l.height }; });
    const a = new THREE.CompressedArrayTexture(m, t[0].image.width, t[0].image.height, t.length, t[0].format, t[0].type); for (const k of ['colorSpace', 'wrapS', 'wrapT', 'minFilter', 'magFilter', 'anisotropy']) a[k] = t[0][k]; a.needsUpdate = true; a.onUpdate = spent; names.forEach(n => files.delete(n)); return a;
  };
  g.json = async name => JSON.parse(new TextDecoder().decode(await g.bin(name)));

  g.facts = async () => {
    const d = { api: gpu ? 'WebGPU' : 'WebGL2', ua: navigator.userAgent, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, screen: `${screen.width}x${screen.height}`, view: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, framed: self !== top, textCopies: !!g.textCopies };
    if (gpu) {
      const dev = renderer.backend.device, i = dev.adapterInfo ?? (await navigator.gpu.requestAdapter())?.info ?? {};
      Object.assign(d, { gpu: [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' / '), timers: dev.features.has('timestamp-query'), astc: dev.features.has('texture-compression-astc'), features: [...dev.features].join(' ') });
      const l = dev.limits; d.limits = { tex: l.maxTextureDimension2D, sampled: l.maxSampledTexturesPerShaderStage, storage: l.maxStorageBuffersPerShaderStage, storageMB: l.maxStorageBufferBindingSize >> 20, invocations: l.maxComputeInvocationsPerWorkgroup };
    } else {
      const gl = renderer.backend.gl, e = gl.getExtension('WEBGL_debug_renderer_info');
      Object.assign(d, { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown', timers: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), astc: !!gl.getExtension('WEBGL_compressed_texture_astc') });
    }
    return d;
  };
  return g;
}
