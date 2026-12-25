// Real scans used as measured loads for the speed test: boulders, trees, grass, blown leaves, river, falling stones.
// Each one can be set to a size, or to 0 for off. Everything is placed once, inside the test view.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, uvec2, float, int, uint, uniform, instancedArray, instanceIndex, vertexIndex, positionLocal, positionView, texture, uv, mix, sin, cos, time, max, min, abs, smoothstep, normalize, cameraViewMatrix, hash, If, dot, varying, floor, fract, textureStore, clamp } from 'three/tsl';

const rngFrom = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export async function createLoads(g, scene, land, sky, eye, look) {
  const [boulder, tree, grass, bA, bN, barkA, frondA, bladeA, leafA] = await Promise.all([g.mesh('boulder'), g.mesh('tree'), g.mesh('grass'), g.tex('boulder_a', { srgb: true }), g.tex('boulder_n'), g.tex('bark_a', { srgb: true }), g.tex('frond_a', { srgb: true }), g.tex('blade_a', { srgb: true }), g.tex('leaves_a', { srgb: true })]);
  const G = {}; for (const set of [boulder, tree, grass]) for (const [k, o] of Object.entries(set)) G[k] = plain(o.geometry).applyMatrix4(o.userData.world);
  function plain(e) { // quantised attributes -> floats, so one matrix covers every copy
    const out = new THREE.BufferGeometry(); out.setIndex(e.index);
    for (const n of ['position', 'normal', 'uv']) { const a = e.attributes[n]; if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k); out.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize)); }
    return out;
  }
  const tris = e => e.index.count / 3;

  // places inside the view wedge, on dry open ground, nearest first
  const dir = look.clone().sub(eye).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
  const places = (count, near, wide, deep, seed, ok) => {
    const r = rngFrom(seed), out = [];
    for (let tries = 0; out.length < count && tries < count * 60; tries++) {
      const d = near + Math.pow(r(), .62) * deep, s = (r() * 2 - 1) * wide * (.25 + d / (near + deep)), x = eye.x + dir.x * d + side.x * s, z = eye.z + dir.z * d + side.z * s;
      if (Math.abs(x) > 172 || Math.abs(z) > 172) continue; const y = land.height(x, z); if (!ok(x, y, z)) continue; out.push([x, y, z, d, r(), r()]);
    } return out.sort((a, b) => a[3] - b[3]);
  };
  const flat = (x, y, z) => land.riverDist(x, z) > 2.5 && Math.abs(land.height(x + 1, z) - land.height(x - 1, z)) + Math.abs(land.height(x, z + 1) - land.height(x, z - 1)) < 1.1;

  // --- materials ----------------------------------------------------------------------------
  const stone = rich => {
    const m = rich ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial(); const a = texture(bA), n = texture(bN);
    m.colorNode = mix(a.rgb, vec3(dot(a.rgb, vec3(.3, .59, .11))), .55).mul(vec3(1.05, .98, 1.02)); m.roughnessNode = a.a; m.aoNode = n.b;
    if (rich) { m.clearcoatNode = float(.7); m.clearcoatRoughnessNode = float(.22); m.sheenNode = vec3(.3, .22, .36); m.sheenRoughnessNode = float(.5); }
    return m;
  };
  const mats = { stone: stone(false), rich: stone(true) };
  const wood = new THREE.MeshStandardNodeMaterial(); { const a = texture(barkA); wood.colorNode = mix(a.rgb, vec3(dot(a.rgb, vec3(.33))), .3).mul(vec3(.62, .5, .52)); wood.roughnessNode = a.a; }
  const autumn = (a, t) => { const l = dot(a, vec3(.3, .59, .11)); return mix(vec3(1.5, .62, .16), mix(vec3(1.75, 1.05, .25), vec3(.95, .3, .16), smoothstep(.55, 1, t)), smoothstep(0, .55, t)).mul(l.mul(1.5)); };
  const back = (albedo, k) => { const v = normalize(positionView), s = normalize(cameraViewMatrix.transformDirection(sky.u.sunDir)); return albedo.mul(vec3(1, .74, .43)).mul(max(dot(v, s), 0).pow(3).mul(k).add(k * .12)); }; // sun through the leaf
  const frond = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: .42, roughness: .72 }); { const a = texture(frondA), cv = varying(hash(instanceIndex.add(7)).mul(.6).add(hash(vertexIndex.div(uint(4))).mul(.4))); const cc = autumn(a.rgb, cv); frond.colorNode = vec4(cc, a.a); frond.emissiveNode = back(cc, 1.5); }

  const items = {}; const on = {};
  const copies = (e, m, list, scale, { cast = true, spin = true, sink = 0 } = {}) => {
    const mesh = new THREE.InstancedMesh(e, m, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
    list.forEach((p, i) => { const s = scale[0] + p[4] * (scale[1] - scale[0]); if (spin === 'all') Q.setFromEuler(E.set(p[4] * 6.3, p[5] * 6.3, 0)); else Q.setFromAxisAngle(up, p[5] * Math.PI * 2); mesh.setMatrixAt(i, M.compose(new THREE.Vector3(p[0], p[1] - sink * s, p[2]), Q, new THREE.Vector3(s, s, s))); });
    mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
  };
  const swap = (key, size, make) => { // builds a load once per size, then only shows and hides it
    if (on[key] === size) return; on[key] = size; for (const [k, o] of Object.entries(items)) if (k.startsWith(key + ':')) o.visible = false;
    if (!size) return; const id = key + ':' + size; if (!items[id]) { const o = new THREE.Group(); o.userData.tick = null; make(o); scene.add(o); items[id] = o; } items[id].visible = true;
  };

  // --- grass, moved by a compute shader ---------------------------------------------------------
  const wind = uniform(1), dt = uniform(1 / 60);
  const makeGrass = count => o => {
    const list = places(count, 3, 60, 105, 21, (x, y, z) => flat(x, y, z) && y < 9), n = list.length; const A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    list.forEach((p, i) => { A.set([p[0], p[1] - .03, p[2], p[5] * 6.283], i * 4); B.set([0, 0, 0, 2.6 + p[4] * 1.9], i * 4); });
    const a = instancedArray(A, 'vec4'), b = instancedArray(B, 'vec4');
    o.userData.tick = Fn(() => { // spring per clump, pushed by travelling gusts
      const p = a.element(instanceIndex), s = b.element(instanceIndex), t = time.mul(1.4);
      const gust = sin(p.x.mul(.11).add(p.z.mul(.07)).sub(t)).mul(.5).add(.5).pow(2).mul(.7).add(sin(p.x.mul(.47).sub(p.z.mul(.31)).sub(t.mul(2.3))).mul(.18)).add(.22).mul(wind);
      const want = vec2(.9, .35).mul(gust); const bend = s.xy.toVar(); bend.addAssign(want.sub(bend).mul(min(dt.mul(5.5), 1))); bend.addAssign(vec2(sin(t.mul(5).add(p.w)), cos(t.mul(4.3).add(p.w))).mul(.012)); s.xy.assign(bend);
    })().compute(n);
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: .4, roughness: .8 });
    const mk = (g0, from, cnt) => {
      const P = a.element(instanceIndex.add(uint(from))), S = b.element(instanceIndex.add(uint(from))); const mm = m.clone();
      mm.positionNode = Fn(() => { const c = cos(P.w), s = sin(P.w), l = positionLocal.mul(S.w), x = l.x.mul(c).sub(l.z.mul(s)), z = l.x.mul(s).add(l.z.mul(c)), h = l.y, w = h.mul(h).mul(.85); return vec3(x.add(S.x.mul(w)), h.sub(dot(S.xy, S.xy).mul(w).mul(.35)), z.add(S.y.mul(w))).add(P.xyz); })();
      mm.normalNode = cameraViewMatrix.transformDirection(normalize(vec3(sin(P.w).mul(.4), 1, cos(P.w).mul(.4))));
      const t = texture(bladeA), root = varying(smoothstep(-.02, .16, positionLocal.y)), tone = varying(hash(instanceIndex.add(uint(from)))), c = t.rgb.mul(mix(vec3(.72, .56, .5), vec3(1.35, 1.12, .82), tone)).mul(root.mul(.75).add(.25)); mm.colorNode = vec4(c, t.a); mm.emissiveNode = back(c, .8).mul(root);
      const q = new THREE.Mesh(g0, mm); q.count = cnt; q.frustumCulled = false; q.receiveShadow = true; o.add(q);
    };
    const near = Math.round(n * .06), mid = Math.round(n * .3); mk(G.grass_lod1, 0, near); mk(G.grass_lod2, near, mid - near); mk(G.grass_lod3, mid, n - mid);
  };

  // --- leaves in the wind, all on the graphics chip -------------------------------------------------
  const makeLeaves = count => o => {
    const pos = instancedArray(count, 'vec4'), vel = instancedArray(count, 'vec4'), c0 = eye.clone().addScaledVector(dir, 34), centre = vec3(c0.x, 0, c0.z);
    const spawn = i => vec3(hash(i).sub(.5).mul(90), hash(i.add(uint(71))).mul(26).add(1), hash(i.add(uint(913))).sub(.5).mul(90)).add(centre);
    const floorAt = p => texture(land.heightTex, land.mapUV(p)).level(0).r;
    o.userData.init = Fn(() => { pos.element(instanceIndex).assign(vec4(spawn(instanceIndex), hash(instanceIndex.add(uint(5))))); vel.element(instanceIndex).assign(vec4(0)); })().compute(count);
    o.userData.tick = Fn(() => {
      const p = pos.element(instanceIndex), v = vel.element(instanceIndex), q = p.xyz.toVar(), w = v.xyz.toVar(), t = time;
      const curl = vec3(sin(q.y.mul(.55).add(t)).add(cos(q.z.mul(.31).sub(t.mul(.7)))), sin(q.x.mul(.4).add(t.mul(1.3))).mul(.6), sin(q.x.mul(.37).add(t.mul(.6))).add(cos(q.y.mul(.6).add(t.mul(.4)))));
      const air = vec3(2.6, 0, .9).mul(wind).add(curl.mul(1.5)); w.addAssign(air.sub(w).mul(min(dt.mul(2.4), 1))); w.y.subAssign(dt.mul(1.7));
      q.addAssign(w.mul(dt)); const f = floorAt(q.xz).add(.03); If(q.y.lessThan(f), () => { q.y.assign(f); w.assign(w.mul(vec3(.82, 0, .82))); w.y.assign(max(curl.y.mul(1.6), 0)); });
      const off = q.sub(centre); If(abs(off.x).greaterThan(46).or(abs(off.z).greaterThan(46)), () => { q.assign(spawn(instanceIndex.add(uint(t.mul(61))))); q.x.subAssign(12); });
      p.xyz.assign(q); v.assign(vec4(w, 0));
    })().compute(count);
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .8, alphaTest: .4 }), P = pos.element(instanceIndex), id = hash(instanceIndex.add(uint(33)));
    m.positionNode = Fn(() => { const a = time.mul(P.w.mul(5).add(2)).add(P.w.mul(40)), l = positionLocal.mul(P.w.mul(.07).add(.075)), x = vec3(cos(a), sin(a.mul(.7)).mul(.6), sin(a)), z = normalize(vec3(sin(a).negate(), cos(a.mul(1.3)).mul(.7), cos(a))); return P.xyz.add(x.mul(l.x)).add(z.mul(l.y)); })();
    m.normalNode = cameraViewMatrix.transformDirection(vec3(0, 1, 0));
    const cell = varying(vec2(fract(id.mul(7.13)), fract(id.mul(13.7)))), e = uv().sub(.5).mul(2), shape = float(1).sub(e.x.mul(e.x).mul(e.y.mul(1.1).add(1.9))).sub(e.y.mul(e.y)), tx = texture(leafA, uv().mul(.035).add(cell)).rgb;
    const c = tx.mul(varying(mix(vec3(2.3, 1.1, .35), vec3(1.7, .65, .35), id))); m.colorNode = vec4(c, smoothstep(0, .12, shape)); m.emissiveNode = back(c, 1.1);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.count = count; q.frustumCulled = false; o.add(q);
  };

  // --- river ripples solved on a grid ---------------------------------------------------------------
  const simArea = uniform(new THREE.Vector4(0, 0, 100, 0)); let simOff = false;
  const makeWater = N => o => {
    const h = instancedArray(N * N, 'vec2'), h2 = instancedArray(N * N, 'float'), c0 = eye.clone().addScaledVector(dir, 62), size = 110; simArea.value.set(c0.x, c0.z, size, 0);
    const out = new THREE.StorageTexture(N, N); out.type = THREE.HalfFloatType; out.minFilter = out.magFilter = THREE.LinearFilter; out.generateMipmaps = false;
    const X = instanceIndex.mod(uint(N)), Y = instanceIndex.div(uint(N)), at = (x, y) => clamp(y, 0, N - 1).mul(N).add(clamp(x, 0, N - 1)), ix = int(X), iy = int(Y);
    const wet = Fn(() => { const p = vec2(float(X), float(Y)).add(.5).div(N).sub(.5).mul(size).add(vec2(c0.x, c0.z)); return smoothstep(0, -.25, texture(land.heightTex, land.mapUV(p)).level(0).r); });
    const s1 = Fn(() => { const c = h.element(instanceIndex), l = h.element(at(ix.sub(1), iy)).x.add(h.element(at(ix.add(1), iy)).x).add(h.element(at(ix, iy.sub(1))).x).add(h.element(at(ix, iy.add(1))).x).mul(.25);
      const p = vec2(float(X), float(Y)).div(N), t = floor(time.mul(5)), drop = vec2(hash(uint(t)), hash(uint(t.add(77)))), poke = smoothstep(.012, 0, p.sub(drop).length()).mul(.012);
      const v = c.y.add(l.sub(c.x).mul(1.1)).mul(.993); h2.element(instanceIndex).assign(c.x.add(v).add(poke).mul(wet())); })().compute(N * N);
    const s2 = Fn(() => { const c = h.element(instanceIndex), n = h2.element(instanceIndex).toVar(); c.assign(vec2(n, n.sub(c.x))); })().compute(N * N);
    const s3 = Fn(() => { const e = (x, y) => h2.element(at(x, y)); const k = N / size * .5; textureStore(out, uvec2(X, Y), vec4(e(ix.add(1), iy).sub(e(ix.sub(1), iy)).mul(k), e(ix, iy.add(1)).sub(e(ix, iy.sub(1))).mul(k), h2.element(instanceIndex), 1)).toWriteOnly(); })().compute(N * N);
    o.userData.tick = [s1, s2, s1, s2, s3]; o.userData.sim = p => { const q = p.sub(simArea.xy).div(simArea.z).add(.5), inside = smoothstep(.5, .46, max(abs(q.x.sub(.5)), abs(q.y.sub(.5)))); return texture(out, q).level(0).xy.mul(inside).mul(5); };
  };

  // --- falling stones: rigid bodies on the main processor ----------------------------------------------
  let R = null, world = null, bodies = [], bodyMesh = null, bodyClock = 0;
  const pit = eye.clone().addScaledVector(dir, 26); pit.y = land.height(pit.x, pit.z);
  const makeBodies = async count => {
    if (!R) { R = (await import('@dimforge/rapier3d-compat')).default ?? await import('@dimforge/rapier3d-compat'); await R.init(); }
    world?.free(); world = null; bodies = []; if (bodyMesh) { bodyMesh.visible = false; } if (!count) return;
    world = new R.World({ x: 0, y: -9.81, z: 0 }); world.timestep = 1 / 30; const n = 64, w = 64, hs = new Float32Array((n + 1) * (n + 1));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) hs[i * (n + 1) + j] = land.height(pit.x - w / 2 + i * w / n, pit.z - w / 2 + j * w / n);
    world.createCollider(R.ColliderDesc.heightfield(n, n, hs, { x: w, y: 1, z: w }).setTranslation(pit.x, 0, pit.z).setFriction(.8));
    const a = G.boulder_lod3.attributes.position.array, r = rngFrom(5);
    for (let i = 0; i < count; i++) { const s = .28 + r() * .4, b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pit.x + (r() - .5) * 9, pit.y + 4 + i * .09, pit.z + (r() - .5) * 9)); world.createCollider(R.ColliderDesc.convexHull(a.map(v => v * s)).setDensity(2.4).setFriction(.7), b); bodies.push([b, s]); }
    bodyMesh?.removeFromParent(); bodyMesh = new THREE.InstancedMesh(G.boulder_lod3, mats.stone, count); bodyMesh.castShadow = bodyMesh.receiveShadow = true; bodyMesh.frustumCulled = false; scene.add(bodyMesh);
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sx = new THREE.Vector3();
  const stepBodies = () => {
    if (!world) return; if (++bodyClock % 120 === 0) for (const [b] of bodies) { b.setLinvel({ x: (Math.random() - .5) * 7, y: 7 + Math.random() * 6, z: (Math.random() - .5) * 7 }, true); b.setAngvel({ x: Math.random() * 6, y: 2, z: Math.random() * 6 }, true); }
    world.step(); bodies.forEach(([b, s], i) => { const p = b.translation(), q = b.rotation(); if (p.y < pit.y - 30) b.setTranslation({ x: pit.x, y: pit.y + 8, z: pit.z }, true); bodyMesh.setMatrixAt(i, M.compose(V.set(p.x, p.y, p.z), Q.set(q.x, q.y, q.z, q.w), Sx.set(s, s, s))); }); bodyMesh.instanceMatrix.needsUpdate = true;
  };

  let cfg = {}, inited = new Set();
  const api = {
    wind, get cfg() { return cfg; },
    async set(c) {
      cfg = { tris: 0, rich: false, draws: 0, trees: 0, grass: 0, leaves: 0, water: 0, bodies: 0, ...c };
      swap('tris', cfg.tris, o => { const e = G.boulder_lod1, n = Math.round(cfg.tris / tris(e)); o.add(copies(e, mats.stone, places(n, 9, 50, 95, 3, flat), [.35, 1.15], { cast: false, sink: .12 })); });
      for (const [k, o] of Object.entries(items)) if (k.startsWith('tris:')) o.children[0].material = cfg.rich ? mats.rich : mats.stone;
      swap('draws', cfg.draws, o => { for (const p of places(cfg.draws, 8, 50, 95, 9, flat)) { const m = new THREE.Mesh(G.boulder_lod3, mats.stone), s = .3 + p[4] * .7; m.position.set(p[0], p[1], p[2]); m.rotation.y = p[5] * 6.3; m.scale.setScalar(s); m.frustumCulled = false; m.receiveShadow = true; o.add(m); } });
      swap('trees', cfg.trees, o => { const L = places(cfg.trees, 24, 58, 130, 14, (x, y, z) => flat(x, y, z) && land.riverDist(x, z) > 5), cut = [0, .1, .32, .66, 1].map(f => Math.round(f * L.length)); for (let i = 0; i < 4; i++) { const l = L.slice(cut[i], cut[i + 1]); if (l.length) o.add(copies(G['tree_wood_lod' + i], wood, l, [.55, .85]), copies(G['tree_leaf_lod' + i], frond, l, [.55, .85])); } });
      swap('grass', cfg.grass, makeGrass(cfg.grass)); swap('leaves', cfg.leaves, makeLeaves(cfg.leaves)); swap('water', cfg.water, makeWater(cfg.water));
      const w = cfg.water ? items['water:' + cfg.water].userData.sim : null; if (w || simOff) land.setSim(w); simOff = !!w;
      if (cfg.bodies !== bodies.length) await makeBodies(cfg.bodies);
    },
    /** One game step. Returns milliseconds spent on physics. */
    tick(step) {
      dt.value = Math.min(step, 1 / 20); const t0 = performance.now(); stepBodies(); const ms = performance.now() - t0;
      if (g.gpu) for (const [k, o] of Object.entries(items)) if (o.visible && o.userData.tick) { if (o.userData.init && !inited.has(k)) { inited.add(k); g.renderer.compute(o.userData.init); } g.renderer.compute(o.userData.tick); }
      return ms;
    },
  };
  return api;
}
