// How the dead look: grey frozen skin, torn cloth stiff with ice, dull pale eyes. All of them solid. Every body is drawn from one small picture of bones.
import { sendInstances } from '../instances.js';
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, int, ivec2, attribute, texture, textureLoad, mix, max, min, uv, cameraPosition, normalize, smoothstep, abs, sin, dot, cross, select, varyingProperty, fract, dFdx, dFdy, step, length, positionGeometry, Discard } from 'three/tsl';
import { uniform, time, before, moved, trail, speck } from '../shared.js';

const KIND = { float32: Float32Array, int16: Int16Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array };
export const ROWS = 14;                                     // at most this many bodies at once
export async function createSkins(g, scene, sky, light, ground, gusts, weather, weave, kinds) {
  const AROUND = light.others.around, files = await Promise.all(kinds.map(k => Promise.all([g.json(`assets/dead/${k}.json`), g.bin(`assets/dead/${k}.bin`)]))), bones = files[0][0].skeleton.bones.length, wide = bones * 3 + 2, HALF = wide * ROWS * 4, data = new Float32Array(HALF * 2), shown = new Float32Array(HALF), tex = new THREE.DataTexture(data, wide, ROWS * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const u = { eyes: uniform(1), dark: uniform(1), wisp: uniform(1), centre: light.others.u.centre };
  const row = attribute('row', 'float'), at = (x, ago = 0) => textureLoad(tex, ivec2(x, int(row.add(.5 + ago)))), V = Object.fromEntries([['p', 'vec3'], ['n', 'vec3'], ['uvkl', 'vec4'], ['col', 'vec4'], ['up', 'vec4'], ['down', 'vec4'], ['slant', 'vec2'], ['haze', 'vec4'], ['way', 'vec4'], ['more', 'vec4'], ['halo', 'float']].map(([k, t]) => [k, varyingProperty(t, 'dd_' + k)]));
  // --- bones, then the wind in whatever hangs loose -----------------------------------------------------------
  const body = full => Fn(() => {
    const k = attribute('bones', 'vec4'), w0 = attribute('weights', 'vec4'), w = w0.div(dot(w0, vec4(1))).toVar(), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar();
    for (const x of ['x', 'y', 'z', 'w']) { const i = int(k[x].add(.5)).mul(3).toVar(), add = () => { a.addAssign(at(i).mul(w[x])); b.addAssign(at(i.add(1)).mul(w[x])); c.addAssign(at(i.add(2)).mul(w[x])); }; if (x === 'x') add(); else If(w[x].greaterThan(.002), add); }
    const q = vec4(positionGeometry, 1), p = vec3(dot(a, q), dot(b, q), dot(c, q)).toVar(), p1 = p.toVar(), way = at(bones * 3).toVar(), more = at(bones * 3 + 1).toVar(), uvkl = attribute('uvkl', 'vec4'), loose = uvkl.w.toVar(), m = attribute('nor', 'vec4'), n = normalize(vec3(dot(a.xyz, m.xyz), dot(b.xyz, m.xyz), dot(c.xyz, m.xyz))).toVar();
    { const A = weather.air(p.xz).xy.mul(.11).add(gusts.felt(p).mul(.07)).sub(way.xz.mul(.42)).toVar(), l = length(A).toVar(), hold = l.div(l.mul(.9).add(1)), t = time.mul(3.4), f = sin(t.mul(l.mul(1.5).add(1)).sub(p.y.mul(6.5)).add(p.x.mul(5)).add(p.z.mul(4)).add(way.w.mul(20))), f2 = sin(t.mul(2.3).add(p.y.mul(13)).add(p.x.mul(9)).add(way.w.mul(50))), r = loose.mul(loose.mul(.5).add(.5)); p.xz.addAssign(A.div(max(l, .001)).mul(hold).mul(r).mul(.34).mul(f.mul(.25).add(1))); p.y.addAssign(hold.mul(r).mul(.10).mul(f.mul(.5).add(.8))); p.addAssign(n.mul(f2.mul(.018).add(f.mul(.022))).mul(r).mul(hold.add(.35))); }
    if (full) { const g = vec3(0).toVar(); for (const x of ['x', 'y', 'z', 'w']) { const i = int(k[x].add(.5)).mul(3).toVar(), add = () => { const R = o => dot(at(i.add(o), ROWS), q); g.addAssign(vec3(R(0), R(1), R(2)).mul(w[x])); }; if (x === 'x') add(); else If(w[x].greaterThan(.002), add); } moved.assign(trail(p1, g)); }      // the same point of the same body a picture ago: the second half of the rows
    if (full) { V.p.assign(p); V.n.assign(n); V.uvkl.assign(uvkl); V.col.assign(vec4(attribute('col', 'vec4').rgb.mul(attribute('col', 'vec4').rgb), m.w)); V.halo.assign(attribute('col', 'vec4').w); V.way.assign(way); V.more.assign(more); const h = max(p.y.sub(way.y), 0), E = light.airAt(p, h); V.up.assign(vec4(E.up, light.sunBaked(p, h))); V.down.assign(vec4(E.down, 0)); V.slant.assign(E.slant); V.haze.assign(vec4(sky.colour(p), sky.amount(p))); return p; }
    const h = p.y.sub(way.y).toVar(), L = light.u.sunDir, run = min(h.max(0).div(max(L.y, .10)), 9); return vec3(p.x.sub(L.x.mul(run)).sub(u.centre.x).div(AROUND), p.z.sub(L.z.mul(run)).sub(u.centre.y).div(AROUND), smoothstep(-.1, 2, h).mul(.62)); // laid out on the snow, away from the light
  })();
  // --- surfaces ------------------------------------------------------------------------------------------------------
  const skin = near => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); m.positionNode = body(true); m.colorNode = Fn(() => {
    const p = V.p, v0 = cameraPosition.sub(p), far = length(v0).toVar(), v = v0.div(far).toVar(), kind = V.uvkl.z, n0 = normalize(V.n).toVar(), under = step(dot(n0, v), 0).toVar(), gone = V.more.x; n0.assign(n0.mul(under.mul(-2).add(1)));
    const isSkin = step(1.5, kind).mul(step(kind, 2.5)), eye = step(2.5, kind).mul(step(kind, 3.5)), hair = step(3.5, kind).mul(step(kind, 4.5)), cloth = step(kind, 1.5), q = V.uvkl.xy, s = texture(weave, q.div(mix(float(.24), float(.20), isSkin))).depth(select(kind.lessThan(.5), int(0), select(kind.lessThan(1.5), int(2), int(3)))).bias(light.u.fine.log2().mul(.8)).toVar(), old = texture(weave, q.div(1.3).add(V.way.w.mul(7))).depth(int(0)).level(near ? 2 : 3).b.toVar();
    const above = p.y.sub(V.way.y), ragged = texture(weave, q.div(.35).add(V.way.w)).depth(int(1)).b, loose = V.uvkl.w;
    // a broken one goes to ash
    const keep = (smoothstep(gone.mul(1.3).sub(.3), gone.mul(1.3), ragged.mul(.7).add(fract(old.mul(5)).mul(.3)).oneMinus())); Discard(keep.lessThan(speck(p, .012).mul(.98).add(.01)));
    const n = n0.toVar(); if (near) { const a = dFdx(p), b = dFdy(p), c = dFdx(q), d = dFdy(q), T = normalize(a.mul(d.y).sub(b.mul(c.y)).mul(c.x.mul(d.y).sub(d.x.mul(c.y)).sign())), B = normalize(cross(n0, T)), w = s.xy.mul(2).sub(1).mul(mix(float(1), float(.28), isSkin)); n.assign(normalize(n0.add(T.mul(w.x)).add(B.mul(w.y)).mul(1))); }
    const al = V.col.rgb.mul(mix(s.b.mul(1.5).add(.3), float(1), max(hair, isSkin.mul(.62)))).mul(mix(old.mul(1.1).add(.45), float(1), isSkin.mul(.55))).mul(1.35).toVar(), frost = V.more.w.sub(1).clamp(0, 1), wet = max(V.more.w.min(1), smoothstep(.42, .02, above).mul(.55)).mul(frost.oneMinus()), ao = V.col.w.max(.12).mul(mix(float(1), float(.45), under)).toVar(), rough = float(.92).sub(wet.mul(.40)).sub(isSkin.mul(.25)).toVar(); al.mulAssign(float(1).sub(wet.mul(.45)));
    // frost in the folds, snow on whatever faces up
    const grain = texture(weave, q.div(.47)).depth(int(0)).b, lies = smoothstep(.60, 1.0, n0.y.add(grain.mul(.6)).add(old.mul(.4)).sub(.48)).mul(under.oneMinus()).mul(cloth.mul(.78).add(.22)), cake = smoothstep(.62, .05, above).mul(smoothstep(.45, .75, grain.add(old.mul(.3)))).mul(.75), snow = max(lies.mul(V.more.y.max(0)), cake.mul(V.more.y.max(0).mul(.5).add(.5)).mul(step(0, V.more.y))).mul(eye.oneMinus()).mul(.85).toVar(); al.assign(mix(al, vec3(.70, .74, .80), snow)); al.mulAssign(V.more.y.min(0).mul(.88).add(1)); al.addAssign(vec3(.012, .013, .015).mul(smoothstep(.5, .8, grain)).mul(cloth)); rough.assign(mix(rough, float(.75), snow)); { const rime = frost.mul(smoothstep(.15, .75, grain.mul(.6).add(old.mul(.5)).add(frost.mul(.5)).sub(.25))).toVar(); al.assign(mix(al, vec3(.50, .64, .74), rime.mul(eye.mul(.5).oneMinus()).mul(.85))); rough.assign(mix(rough, float(.22), frost.mul(.8))); }
    const nl = dot(n, light.u.sunDir), wrapd = max(mix(nl, nl.mul(.6).add(.4), hair), 0), sun = near ? light.sunFrom(p, wrapd, V.up.w).toVar() : V.up.w, soft = light.ambient({ up: V.up.xyz, down: V.down.xyz, slant: V.slant }, n);
    const c = light.shade({ p, albedo: al.mul(u.dark), n, v, sun: sun.mul(smoothstep(0, .3, ao)), soft, rough, spec: float(.035), gloss: snow.mul(.35).add(wet.mul(.5)).add(isSkin.mul(.25)), thin: hair.mul(.4).add(loose.mul(.35)), ao }).toVar(); c.addAssign(soft.mul(float(1).sub(max(dot(n, v), 0)).pow(3)).mul(ao).mul(.16));
    const edge = float(1).sub(max(dot(n0.add(n).mul(.5), v), 0)).pow(2.4).mul(under.oneMinus()).toVar(); c.addAssign(vec3(.105, .112, .122).mul(edge).mul(V.up.xyz.mul(.55).add(light.u.sun.mul(sun).mul(smoothstep(-.5, .35, nl)).mul(1.1))));           // light creeping round their outline is most of what one sees of them
    const pupil = smoothstep(.62, .93, V.uvkl.x), glow = max(eye.mul(pupil.mul(.9).add(.10)), V.halo.pow(1.6).mul(.60)).mul(V.more.z).mul(smoothstep(34, 9, far)).mul(u.eyes); c.assign(mix(c, vec3(.88, .98, 1.0).mul(light.u.level.mul(.9).add(.30)), glow));
    return mix(c, V.haze.xyz, V.haze.w);
  })(); return m; };
  const flat = () => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), p = body(false); m.vertexNode = vec4(p.x.mul(2), p.y.mul(-2), .5, 1); m.colorNode = vec4(p.z.oneMinus().toVarying('dd_dark'), 0, 0, 1); return m; };

  // --- drawing: a list of bodies for each level of detail ----------------------------------------------------------------
  const spots = []; { // soft dark where they touch the ground
    const e = new THREE.InstancedBufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); e.setIndex([0, 1, 2, 0, 2, 3]); const a = new THREE.InstancedBufferAttribute(new Float32Array(ROWS * 3 * 4), 4); e.setAttribute('spot', a); e.instanceCount = 0; spots.push(e, a); }
  const wall = light.others.wall, dark = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), was = new THREE.Color();
  { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), s = attribute('spot', 'vec4'), c = positionGeometry.xy.toVarying('dd_spot'), k = s.w.toVarying('dd_much'); m.vertexNode = vec4(s.x.sub(u.centre.x).add(positionGeometry.x.mul(s.z)).div(AROUND).mul(2), s.y.sub(u.centre.y).add(positionGeometry.y.mul(s.z)).div(AROUND).mul(-2), .5, 1); m.colorNode = vec4(0, smoothstep(1, 0, length(c)).mul(k), 0, 1); const o = new THREE.Mesh(spots[0], m); o.frustumCulled = false; dark.add(o); }
  const one = { near: skin(true), far: skin(false), flat: flat() }, mats = kinds.map(() => one);
  const levels = files.map(([info, buf], i) => [0, 1, 2, 3].map(l => {
    const read = k => { const [a, n, t] = info.parts[`${l}_${k}`]; return new KIND[t](buf, a, n); }, base = { position: new THREE.BufferAttribute(read('pos'), 3), nor: new THREE.BufferAttribute(read('nor'), 4, true), uvkl: new THREE.BufferAttribute(read('uvkl'), 4), col: new THREE.BufferAttribute(read('col'), 4, true), bones: new THREE.BufferAttribute(Float32Array.from(read('bones')), 4), weights: new THREE.BufferAttribute(read('weights'), 4, true) }, index = new THREE.BufferAttribute(read('tri'), 1);
    const make = (mat, to, order) => { const e = new THREE.InstancedBufferGeometry(), r = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); for (const k in base) e.setAttribute(k, base[k]); e.setIndex(index); e.setAttribute('row', r); e.instanceCount = 0; const o = new THREE.Mesh(e, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; to.add(o); return { o, e, r, n: 0 }; };
    return { show: make(l < 2 ? mats[i].near : mats[i].far, scene, -1), cast: l === 2 ? make(mats[i].flat, dark, 0) : null, tris: index.count / 3 };
  }));
  const all = levels.flat().flatMap(l => [l.show, l.cast]).filter(Boolean); let on = false;
  const S = {
    dark, extra: 0, more: 0, trunks: 0, alive: 0,
    /** The same soft shadow for anything else that moves: pos where it is, floor the ground under it. */
    flatOf(pos, floor) { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), h = pos.y.sub(floor), L = light.u.sunDir, run = min(h.max(0).div(max(L.y, .10)), 9); m.vertexNode = vec4(pos.x.sub(L.x.mul(run)).sub(u.centre.x).div(AROUND).mul(2), pos.z.sub(L.z.mul(run)).sub(u.centre.y).div(AROUND).mul(-2), .5, 1); m.colorNode = vec4(smoothstep(-.1, 2, h).mul(.62).oneMinus().toVarying(), 0, 0, 1); return m; },
    u, data, tex, wide, bones, levels, mats, wall, info: files.map(f => f[0]),
    /** list: bodies to draw, each with row, kind, near (distance), P and touch */
    draw(list, x, z) {
      data.set(shown, HALF); shown.set(data.subarray(0, HALF));
      for (const a of all) a.n = 0; let s = 0; const spot = spots[1].array, put = (a, r) => {
        // Body slots persist across frames even while the pose changes.
        const i = a.n++;
        if (a.r.array[i] !== r) { a.r.array[i] = r; sendInstances(a.r, 1, i); }
      };
      for (const b of list) { const L = levels[b.kind], d = b.eye ?? b.near, l = b.level = d < 6.5 ? 0 : d < 15 ? 1 : d < 36 ? 2 : 3; put(L[l].show, b.row); if (d < 30 && b.gone < .5) { put(L[2].cast, b.row); for (const [i, r, k] of b.touch) { const P = b.fig.P, y = P[i * 3 + 1] - b.floor; spot.set([P[i * 3], P[i * 3 + 2], r, k * Math.max(0, 1 - y / .9)], s++ * 4); } } }
      for (const a of all) { a.o.visible = a.n > 0; a.e.instanceCount = a.n; } spots[0].instanceCount = s; sendInstances(spots[1], s); if (list.length) tex.needsUpdate = true;
      const any = s > 0 || S.extra > 0 || S.more > 0 || S.trunks > 0 || S.alive > 0 || levels.some(L => L[2].cast.n); if (any || on) { const R = g.renderer, rt = R.getRenderTarget(), al = R.getClearAlpha(); R.getClearColor(was); u.centre.value.set(x, z); R.setClearColor(0, 1); R.setRenderTarget(wall); R.render(dark, cam); R.setRenderTarget(rt); R.setClearColor(was, al); } on = any; light.others.u.on.value = any ? 1 : 0;
    },
  };
  return S;
}
