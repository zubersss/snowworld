// How the animals look. Every animal is drawn from one small picture of bones: bodies of one kind at one level of detail go in one draw, all open wings in another.
// Plumage and hide are photographs on sheets; an open wing shows its top or its underside, whichever is seen, and the sun comes through it.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, int, ivec2, attribute, texture, textureLoad, mix, max, min, cameraPosition, normalize, smoothstep, dot, cross, select, varyingProperty, dFdx, dFdy, step, length, positionGeometry, Discard, log2 } from 'three/tsl';
import { uniform, moved, trail } from '../shared.js';

const KIND = { float32: Float32Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array }, WIDE = 256, EXTRA = 3;
/** sets: files of animals sharing one list of bones ({ json, bin }); room: how many animals of each set at once */
export async function createHides(g, scene, sky, light, sets, room, sheets) {
  const AROUND = light.others.around, files = await Promise.all(sets.map(k => Promise.all([g.json(`assets/beasts/${k}.json`), g.bin(`assets/beasts/${k}.bin`)]))), [skin, relief] = await Promise.all([g.stack(sheets.map(i => `beast${i}_a`), { srgb: true, aniso: 4 }), g.stack(sheets.map(i => `beast${i}_n`), { aniso: 2 })]);
  const long = files.map(([m]) => m.bones.length * 3 + EXTRA), first = long.map((_, i) => long.slice(0, i).reduce((s, l, j) => s + l * room[j], 0)), total = long.reduce((s, l, j) => s + l * room[j], 0), high = Math.ceil(total / WIDE), HALF = WIDE * high * 4, data = new Float32Array(HALF * 2), shown = new Float32Array(HALF), tex = new THREE.DataTexture(data, WIDE, high * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const u = { centre: light.others.u.centre, eyes: uniform(0) }, V = Object.fromEntries([['p', 'vec3'], ['n', 'vec4'], ['uvl', 'vec4'], ['up', 'vec4'], ['down', 'vec4'], ['slant', 'vec3'], ['haze', 'vec4'], ['tone', 'vec4'], ['more', 'vec4']].map(([k, t]) => [k, varyingProperty(t, 'bb_' + k)]));
  const row = attribute('row', 'float'), at = (x, ago = 0) => { const i = int(row.add(.5)).add(x).toVar(); return textureLoad(tex, ivec2(i.mod(WIDE), i.div(WIDE).add(ago))); };
  const body = (set, full) => { const bones = files[set][0].bones.length; return Fn(() => {
    const k = attribute('bones', 'vec4'), w0 = attribute('weights', 'vec4'), w = w0.div(dot(w0, vec4(1))).toVar(), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar();
    for (const x of ['x', 'y', 'z', 'w']) { const add = () => { const i = int(k[x].add(.5)).mul(3).toVar(); a.addAssign(at(i).mul(w[x])); b.addAssign(at(i.add(1)).mul(w[x])); c.addAssign(at(i.add(2)).mul(w[x])); }; if (x === 'x') add(); else If(w[x].greaterThan(.002), add); }
    const q = vec4(positionGeometry, 1), p = vec3(dot(a, q), dot(b, q), dot(c, q)).toVar(), way = at(int(bones * 3)).toVar();
    if (full) {
      const g0 = vec3(0).toVar(); for (const x of ['x', 'y', 'z', 'w']) { const add = () => { const i = int(k[x].add(.5)).mul(3).toVar(), R = o => dot(at(i.add(o), high), q); g0.addAssign(vec3(R(0), R(1), R(2)).mul(w[x])); }; if (x === 'x') add(); else If(w[x].greaterThan(.002), add); } moved.assign(trail(p, g0));
      const m = attribute('nor', 'vec4'), h = max(p.y.sub(way.y), 0), E = light.airAt(p, h); V.p.assign(p); V.n.assign(vec4(normalize(vec3(dot(a.xyz, m.xyz), dot(b.xyz, m.xyz), dot(c.xyz, m.xyz))), m.w)); V.uvl.assign(attribute('uvl', 'vec4')); V.up.assign(vec4(E.up, light.sunBaked(p, h))); { const jaw = float(0).toVar(); if (set === 0) for (const x of ['x', 'y', 'z', 'w']) jaw.addAssign(w[x].mul(step(k[x].sub(3).abs(), .1))); V.down.assign(vec4(E.down, jaw.mul(jaw.oneMinus()).mul(at(int(bones * 3 + 2)).w).mul(9))); } V.slant.assign(vec3(E.slant, h)); V.haze.assign(vec4(sky.colour(p), sky.amount(p))); V.tone.assign(at(int(bones * 3 + 1))); V.more.assign(at(int(bones * 3 + 2))); return p;
    }
    const h = p.y.sub(way.y).toVar(), L = light.u.sunDir, run = min(h.max(0).div(max(L.y, .10)), 9); return vec3(p.x.sub(L.x.mul(run)).sub(u.centre.x).div(AROUND), p.z.sub(L.z.mul(run)).sub(u.centre.y).div(AROUND), smoothstep(-.1, 3.4, h).mul(.8));
  })(); };
  // tone: colour of its open wings and how glossy it is all over; more: which sheet its open wings are on, dark tail or not, how much of the scan's own brightness its body keeps, light in its eyes
  const hide = (set, near) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); m.positionNode = body(set, true); m.colorNode = Fn(() => {
    const p = V.p, v0 = cameraPosition.sub(p), far = length(v0).toVar(), v = v0.div(far).toVar(), n0 = normalize(V.n.xyz).toVar(), under = step(dot(n0, v), 0).toVar(), layer = V.uvl.z.add(.5).floor().toVar(), wing = layer.equal(3), tail = layer.equal(5), open = select(wing.or(tail), float(1), float(0)).toVar(), q = V.uvl.xy.toVar(); n0.assign(n0.mul(under.mul(-2).add(1)));
    If(wing, () => { q.y.assign(mix(q.y, q.y.oneMinus(), under)); layer.assign(V.more.x); }).ElseIf(tail, () => { q.assign(mix(q, vec2(q.x.add(.5), float(.5).sub(q.y)), under)); q.y.addAssign(V.more.y.mul(.5)); });
    const c = dFdx(q).toVar(), d = dFdy(q).toVar(), fine = max(log2(max(length(c), length(d)).mul(1024).max(1e-4)), 0).toVar(), s = texture(skin, q).depth(int(layer.add(.5))).bias(light.u.fine.log2().mul(.8)).toVar(); Discard(s.a.mul(fine.mul(.22).add(1)).lessThan(.46));
    const n = n0.toVar(), wool = float(0); if (near) { const a = dFdx(p), b = dFdy(p), det = c.x.mul(d.y).sub(d.x.mul(c.y)).sign(), T = normalize(a.mul(d.y).sub(b.mul(c.y)).mul(det)), B = normalize(b.mul(c.x).sub(a.mul(d.x)).mul(det)), w = texture(relief, q).depth(int(layer.add(.5))).xy.mul(2).sub(1).mul(.9); n.assign(normalize(n0.add(T.mul(w.x)).sub(B.mul(w.y)))); }
    const al = s.rgb.mul(mix(vec3(1), mix(V.tone.rgb, vec3(max(V.tone.r, max(V.tone.g, V.tone.b))).mul(.92), under.mul(.6)), open)).mul(select(V.uvl.z.equal(4), V.uvl.w.abs(), mix(V.more.z, float(1), open))).toVar(), ao = max(V.n.w, .16).toVar(), ball = step(V.uvl.w, -.5), gloss = mix(V.tone.w.mul(open.mul(-.75).add(1)), 1, ball); If(ball.greaterThan(.5), () => { al.assign(vec3(.012, .008, .006)); n.assign(n0); }); 
    if (near && set === 0) al.assign(mix(al, vec3(.05, .012, .014), V.down.w.clamp(0, 1).mul(.94))); const nl = dot(n, light.u.sunDir), wrapd = max(nl.mul(.82).add(.18), 0), sun = near ? light.sunFrom(p, wrapd, V.up.w).toVar() : V.up.w, soft = light.ambient({ up: V.up.xyz, down: V.down.xyz, slant: V.slant.xy }, n), low = smoothstep(.0, .5, V.slant.z).mul(.35).add(.65);
    const o = light.shade({ p, albedo: al, n, v, sun: sun.mul(smoothstep(0, .3, ao)), soft, rough: mix(mix(float(.85), float(.42), gloss), float(.10), ball), spec: mix(float(.035), float(.06), ball), gloss, thin: open.mul(.55), ao: ao.mul(low) }).toVar();
    // the light that comes through a spread wing or tail from behind, and the pale rim of down round every outline
    o.addAssign(al.mul(light.u.sun).mul(sun).mul(open).mul(max(nl.negate(), 0)).mul(1.6)); const edge = float(1).sub(max(dot(n0, v), 0)).pow(3).mul(open.oneMinus()); o.addAssign(V.up.xyz.mul(.05).add(light.u.sun.mul(sun).mul(.05)).mul(edge).mul(al.mul(7).add(.04)));
    const eye = V.uvl.w.negate().max(0).mul(V.more.w); o.assign(mix(o, vec3(.80, .98, .72).mul(light.u.level.mul(.9).add(.25)), eye));
    return mix(o, V.haze.xyz, V.haze.w);
  })(); return m; };
  const flat = set => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), p = body(set, false); m.vertexNode = vec4(p.x.mul(2), p.y.mul(-2), .5, 1); m.colorNode = vec4(p.z.oneMinus().toVarying('bb_dark'), 0, 0, 1); return m; };

  const all = [], shapes = files.map(([info, buf], set) => {
    const mats = { near: hide(set, true), far: hide(set, false), flat: flat(set) }, read = k => { const [a, n, t] = info.parts[k]; return new KIND[t](buf, a, n); }, make = (key, l, most, near) => {
      const base = { position: new THREE.BufferAttribute(read(`${key}_${l}_pos`), 3), nor: new THREE.BufferAttribute(read(`${key}_${l}_nor`), 4, true), uvl: new THREE.BufferAttribute(read(`${key}_${l}_uvl`), 4), bones: new THREE.BufferAttribute(Float32Array.from(read(`${key}_${l}_bones`)), 4), weights: new THREE.BufferAttribute(read(`${key}_${l}_weights`), 4, true) }, index = new THREE.BufferAttribute(read(`${key}_${l}_tri`), 1);
      const one = (mat, to) => { const e = new THREE.InstancedBufferGeometry(), r = new THREE.InstancedBufferAttribute(new Float32Array(most), 1); for (const k in base) e.setAttribute(k, base[k]); e.setIndex(index); e.setAttribute('row', r); e.instanceCount = 0; const o = new THREE.Mesh(e, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = -1; o.visible = false; const L = { o, e, r, n: 0, most, tris: index.count / 3 }; all.push(L); if (to) to.add(o); return L; };
      return { show: one(near ? mats.near : mats.far, scene), cast: near !== null ? one(mats.flat, null) : null };
    };
    const kinds = Object.fromEntries(Object.keys(info.kinds).map(k => [k, [0, 1, 2, 3].map(l => make(k, l, room[set], l < 2))]));
    return { info, kinds, wings: info.wings ? [0, 1].map(l => make('wings', l, room[set], !l)) : null };
  });
  const S = {
    u, shapes, info: files.map(f => f[0]), tris: 0, casts: [],
    /** Where animal i of a set keeps its bones: a view of three rows of four numbers for each bone, then its three rows about itself. */
    place: (set, i) => { const a = (first[set] + i * long[set]) * 4; return { row: first[set] + i * long[set], m: data.subarray(a, a + long[set] * 4) }; },
    /** an animal not drawn in the last picture has not moved since */
    same: (set, i) => { const a = (first[set] + i * long[set]) * 4; data.copyWithin(HALF + a, a, a + long[set] * 4); },
    begin() { data.set(shown, HALF); for (const L of all) L.n = 0; S.tris = 0; },
    add(set, kind, l, row, cast, wings, seen = true) { const s = shapes[set], put = L => { if (L.n < L.most) { L.r.array[L.n++] = row; S.tris += L.tris; } }; if (seen) put(s.kinds[kind][l].show); if (cast) put(s.kinds[kind][Math.max(2, l)].cast); if (wings) { const k = s.wings[l < 2 ? 0 : 1]; if (seen) put(k.show); if (cast) put(s.wings[1].cast); } },
    end() { shown.set(data.subarray(0, HALF)); let any = false; for (const L of all) { const v = L.n > 0; L.o.visible = v; L.e.instanceCount = L.n; if (v) { L.r.needsUpdate = true; any = true; } } if (any) tex.needsUpdate = true; return any; },
    /** the soft shadows join those of the dead */
    join(dark) { for (const s of shapes) for (const l of [...Object.values(s.kinds).flat(), ...(s.wings ?? [])]) if (l.cast) dark.add(l.cast.o); }, get casting() { return shapes.some(s => [...Object.values(s.kinds).flat(), ...(s.wings ?? [])].some(l => l.cast?.n)); },
  };
  return S;
}
