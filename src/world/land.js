// The valley: real lidar ground, four scanned surfaces blended by height, and a calm river.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uniform, texture, mix, max, min, positionWorld, normalWorld, cameraPosition, cameraViewMatrix, normalize, smoothstep, abs, clamp, sin, cos, dot, reflect, exp, time, Loop, If, Break, step, varying } from 'three/tsl';

export const HALF = 176;
export async function createLand(g, scene, sky) {
  const [meta, buf, meshes, masks, normals, ...tex] = await Promise.all([
    g.json('assets/land/height.json'), g.bin('assets/land/height.bin'), g.mesh('land'),
    g.tex('land_masks', { repeat: false }), g.tex('land_normal', { repeat: false }),
    ...['leaves', 'grass', 'pebbles', 'cliff'].flatMap(n => [g.tex(n + '_a', { srgb: true }), g.tex(n + '_n')]),
  ]);
  const n = meta.size, q = new Uint16Array(buf), H = new Float32Array(n * n), R = new Float32Array(n * n), hf = new Uint16Array(n * n * 2);
  for (let i = 0; i < n * n; i++) { H[i] = q[i * 2] / 65535 * (meta.hi - meta.lo) + meta.lo; R[i] = (q[i * 2 + 1] - 16000) / 1000; hf[i * 2] = THREE.DataUtils.toHalfFloat(H[i]); hf[i * 2 + 1] = THREE.DataUtils.toHalfFloat(R[i]); }
  const heightTex = new THREE.DataTexture(hf, n, n, THREE.RGFormat, THREE.HalfFloatType);
  heightTex.minFilter = heightTex.magFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  const lerp2 = (A, x, z) => { x = Math.min(n - 1.001, Math.max(0, x + HALF)); z = Math.min(n - 1.001, Math.max(0, z + HALF)); const i = x | 0, j = z | 0, a = x - i, b = z - j, k = j * n + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b; };
  const mapUV = p => p.add(HALF + .5).div(n);

  const u = { shine: uniform(1.3), detail: uniform(1) };
  const [leafA, leafN, grassA, grassN, pebA, pebN, cliffA, cliffN] = tex;

  const surface = far => {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    const p = positionWorld, uvM = mapUV(p.xz), dist = varying(p.sub(cameraPosition).length());
    const base = far ? normalWorld : (() => { const t = texture(normals, uvM); return normalize(vec3(t.x.mul(2).sub(1), t.z, t.y.mul(2).sub(1))); })();
    const k = far ? null : texture(masks, uvM), wetMap = far ? float(0) : texture(normals, uvM).a;
    const rock = far ? smoothstep(.72, .55, base.y) : k.b, stone = far ? float(0) : k.g, vis = far ? float(1) : k.a;
    // two sizes of the same scan, swapped slowly, hide the repeat
    const big = texture(grassN, p.xz.div(47)).a, patch = smoothstep(.38, .62, texture(leafN, p.xz.div(19)).a.mul(.5).add(big.mul(.5)));
    const near2 = smoothstep(16, 55, dist);
    const two = (t, s) => mix(texture(t, p.xz.div(s)), texture(t, p.xz.yx.div(s * 4.7)), near2.mul(.65).add(.1));
    const lA = two(leafA, 2.3), lN = texture(leafN, p.xz.div(2.3)), gA = two(grassA, 2.6), gN = texture(grassN, p.xz.div(2.6)), sA = two(pebA, 2.4), sN = texture(pebN, p.xz.div(2.4));
    const side = abs(base.x).greaterThan(abs(base.z)), uvC = vec2(side.select(p.z, p.x), p.y.negate()).div(7), cA = texture(cliffA, uvC), cN = texture(cliffN, uvC);
    // height blend: stones poke through leaves, leaves settle between grass
    const drift = smoothstep(.34, .6, texture(leafN, p.xz.div(31)).a.mul(.45).add(texture(grassN, p.zx.div(11)).a.mul(.55)));
    const meadow = (far ? float(.35) : k.r).mul(float(1).sub(drift.mul(.85)));
    const wl = lN.a.mul(.6).add(.35), wg = gN.a.mul(.6).add(meadow.mul(1.5)).mul(step(.02, meadow)), ws = sN.a.mul(.7).add(stone.mul(2)).mul(step(.02, stone)), wc = cN.a.mul(.5).add(rock.mul(2.4)).mul(step(.02, rock));
    const top = max(max(wl, wg), max(ws, wc)).sub(.22), raw = max(vec4(wl, wg, ws, wc).sub(top), 0), W = raw.div(raw.x.add(raw.y).add(raw.z).add(raw.w));
    const lum = c => dot(c, vec3(.3, .59, .11));
    // painting palette: russet leaves, straw grass, mauve-grey stone, warm sandstone
    const cl = mix(lA.rgb, vec3(lum(lA.rgb)), .1).mul(mix(vec3(1.02, .72, .66), vec3(1.5, 1.0, .62), patch)), cg = mix(gA.rgb, vec3(lum(gA.rgb)), .25).mul(mix(vec3(.82, .72, .62), vec3(1.12, .92, .66), patch)), cs = mix(sA.rgb, vec3(lum(sA.rgb)), .35).mul(vec3(1.02, .98, 1.08)), cc = mix(cA.rgb, vec3(lum(cA.rgb)), .45).mul(vec3(1.12, 1.0, 1.0));
    const col = cl.mul(W.x).add(cg.mul(W.y)).add(cs.mul(W.z)).add(cc.mul(W.w));
    const rgh = lA.a.mul(W.x).add(gA.a.mul(W.y)).add(sA.a.mul(W.z)).add(cA.a.mul(W.w)), ao = lN.b.mul(W.x).add(gN.b.mul(W.y)).add(sN.b.mul(W.z)).add(cN.b.mul(W.w));
    const wet = clamp(wetMap.mul(.95), 0, 1);
    m.colorNode = col.mul(mix(float(1), float(.42), wet));
    m.roughnessNode = max(mix(rgh, float(.5), wet), smoothstep(8, 60, dist).mul(.78));   // far stones are too small to see: their glints average out
    m.aoNode = ao.mul(vis.pow(1.6));
    const flat = t => t.xy.mul(2).sub(1), fade = float(1).sub(smoothstep(30, 120, dist)).mul(u.detail);
    const f = flat(lN).mul(W.x).add(flat(gN).mul(W.y)).add(flat(sN).mul(W.z)).mul(fade), fc = flat(cN).mul(W.w).mul(fade.mul(1.2).add(.25));
    const wn = normalize(base.add(vec3(f.x, 0, f.y.negate()).mul(.9)).add(vec3(side.select(float(0), fc.x), fc.y, side.select(fc.x, float(0)))));
    m.normalNode = cameraViewMatrix.transformDirection(wn);
    return m;
  };
  const core = meshes.core ?? Object.values(meshes)[0], far = meshes.far ?? Object.values(meshes)[1];
  for (const [o, f] of [[core, false], [far, true]]) { o.material = surface(f); o.receiveShadow = !f; o.castShadow = !f; o.frustumCulled = false; scene.add(o); }

  // --- river ----------------------------------------------------------------------------------
  const LEVEL = .06;
  const ground = p => texture(heightTex, mapUV(p)).level(0).r;
  const ripple = uniform(1), simTex = { node: null };
  const wave = Fn(([p]) => { // slope of a few drifting ripples; stage 4 replaces this with the real river
    const s = vec2(0).toVar(), t = time;
    for (const [dx, dz, k, sp, a] of [[.8, .6, 1.7, 1.3, .010], [-.5, .87, 2.9, 1.9, .010], [.95, -.3, 5.3, 2.6, .009], [.2, .98, 9.1, 3.7, .008], [-.8, -.6, 14.7, 4.9, .006]]) {
      const d = vec2(dx, dz), w = cos(dot(p, d).mul(k).add(sin(p.yx.dot(d).mul(k * .37)).mul(1.4)).add(t.mul(sp))); s.addAssign(d.mul(w.mul(a * 2.4)));
    } return s;
  });
  const water = Fn(() => {
    const p = positionWorld, depth = max(float(LEVEL).sub(ground(p.xz)), 0), eye = p.sub(cameraPosition), d = normalize(eye), far = eye.length();
    const s = wave(p.xz).mul(float(1).sub(smoothstep(25, 130, far)).mul(.94).add(.06)).mul(ripple).toVar();
    if (simTex.node) s.addAssign(simTex.node(p.xz));
    const nn = normalize(vec3(s.x.negate(), 1, s.y.negate())), r = reflect(d, nn).toVar(); r.y.assign(max(r.y, .02));
    // reflections of the banks and bluff: a short march over the height map
    const deep = float(-1).toVar(), at = float(60).toVar();
    Loop(16, ({ i }) => { const t = float(i).add(.6).pow(1.7).mul(1.05), q = p.add(r.mul(t)), over = ground(q.xz).sub(q.y).div(t.mul(.035).add(.12)); If(over.greaterThan(deep), () => { deep.assign(over); at.assign(t); }); If(over.greaterThan(1), () => { Break(); }); });
    const hit = smoothstep(-1, 1, deep);
    const land = mix(vec3(.115, .078, .062), sky.skyColor(normalize(vec3(r.x, .06, r.z))), float(1).sub(exp(at.add(far).mul(-.0062))));
    const refl = mix(sky.skyColor(r), land, hit.mul(.92)), fres = float(.03).add(float(.97).mul(float(1).sub(max(dot(d.negate(), nn), 0)).pow(5)));
    const body = mix(vec3(.13, .098, .062), vec3(.02, .036, .042), smoothstep(0, 1.3, depth));
    return vec4(mix(body, refl.mul(u.shine), fres), max(smoothstep(0, .5, depth).mul(.92), fres).mul(smoothstep(0, .05, depth)));
  });
  const wb = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const build = () => { wb.colorNode = water(); wb.needsUpdate = true; };
  build();
  const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), wb); riverMesh.position.y = LEVEL; riverMesh.frustumCulled = false; riverMesh.renderOrder = 2; scene.add(riverMesh);

  return { u, n, H, heightTex, mapUV, core, far, river: riverMesh, LEVEL, height: (x, z) => lerp2(H, x, z), riverDist: (x, z) => lerp2(R, x, z),
    setSim(node) { simTex.node = node; build(); } };
}
