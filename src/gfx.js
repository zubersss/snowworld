// Renderer, asset loading and device facts.
import * as THREE from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const url = p => new URL(p, document.baseURI).href;

export async function createGfx(canvas, { webgl = false } = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, trackTimestamp: !webgl, forceWebGL: webgl, powerPreference: 'high-performance' });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const gpu = renderer.backend.isWebGPUBackend === true;
  const ktx2 = new KTX2Loader().setTranscoderPath(url('lib/')).setWorkerLimit(3).detectSupport(renderer);
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const hdr = new HDRLoader();

  const files = new Map(); let got = 0, want = 0;
  const g = { renderer, gpu, onprogress: null };
  const track = p => { want++; return p.then(v => { got++; g.onprogress?.(got / want); return v; }); };
  g.tex = (name, { srgb = false, repeat = true, aniso = 4 } = {}) => {
    if (!files.has(name)) files.set(name, track(ktx2.loadAsync(url(`assets/tex/${name}.ktx2`)).then(t => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; t.name = name; return t;
    })));
    return files.get(name);
  };
  g.mesh = async name => {
    const s = (await track(gltf.loadAsync(url(`assets/mesh/${name}.glb`)))).scene; s.updateMatrixWorld(true); const out = {};
    s.traverse(o => { if (o.isMesh) { const k = o.name || o.parent.name; o.userData.world = o.matrixWorld.clone(); out[k] = o; } }); return out;
  };
  g.hdr = name => track(hdr.loadAsync(url(`assets/sky/${name}.hdr`)));
  g.bin = async name => (await track(fetch(url(name)).then(r => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); })));
  g.json = async name => JSON.parse(new TextDecoder().decode(await g.bin(name)));

  g.facts = async () => {
    const d = { api: gpu ? 'WebGPU' : 'WebGL2', ua: navigator.userAgent, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, screen: `${screen.width}x${screen.height}`, view: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, framed: self !== top };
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
