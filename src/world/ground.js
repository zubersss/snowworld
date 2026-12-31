// The ground: lidar hills under the first heavy snow, a trodden path and six scanned surfaces.
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, texture, mix, max, min, positionGeometry, normalGeometry, cameraPosition, normalize, smoothstep, abs, clamp, sin, cos, dot, reflect, exp, Loop, If, Break, select, varying, step, dFdx, dFdy } from 'three/tsl';
import { uniform, uniformArray, time } from '../shared.js';

import { len } from '../len.js';
import { SPAN } from '../magus/marks.js';

export const WIND = Math.atan2(.78, .62);      // which way the wind has laid the snow
export const HALF = 176, LAYERS = ['snow', 'patchy', 'trodden', 'leaves', 'pebbles', 'rock'], LEVEL = .06;
const MEANS = [[0.8548, 0.8621, 0.9130], [0.6170, 0.5713, 0.6039], [0.8225, 0.8395, 0.9046], [0.2541, 0.1274, 0.0976], [0.4341, 0.4125, 0.4564], [0.3050, 0.2346, 0.2270]];
export async function createGround(g, scene, sky, light, marks, change) {
  const [tracks, meta, buf, meshes, kinds, slopes, macro, hills, far2, A, N] = await Promise.all([g.tex('land_tracks', { repeat: false }), g.json('assets/land/height.json'), g.bin('assets/land/height.bin'), g.mesh('land'), g.stack(['land_kinds', 'land_ways'], { repeat: false }), g.tex('land_normal', { repeat: false }), g.tex('land_colour', { srgb: true, repeat: false }), g.tex('hills', { srgb: true }), g.tex('hills_wide', { srgb: true, repeat: false }), g.stack(LAYERS.map(n => `g_${n}_a`), { srgb: true, aniso: 8 }), g.stack([...LAYERS, 'drift'].map(n => `g_${n}_n`), { aniso: 4 })]);
  const n = meta.size, q = new Uint16Array(buf), H = new Float32Array(n * n), R = new Float32Array(n * n), hf = new Uint16Array(n * n * 2);
  for (let i = 0; i < n * n; i++) { H[i] = q[i * 2] / 65535 * (meta.hi - meta.lo) + meta.lo; R[i] = (q[i * 2 + 1] - 16000) / 1000; hf[i * 2] = THREE.DataUtils.toHalfFloat(H[i]); hf[i * 2 + 1] = THREE.DataUtils.toHalfFloat(R[i]); }
  const heightTex = new THREE.DataTexture(hf, n, n, THREE.RGFormat, THREE.HalfFloatType); heightTex.minFilter = heightTex.magFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  const lerp2 = (M, x, z) => { x = Math.min(n - 1.001, Math.max(0, x + HALF)); z = Math.min(n - 1.001, Math.max(0, z + HALF)); const i = x | 0, j = z | 0, a = x - i, b = z - j, k = j * n + i; return (M[k] * (1 - a) + M[k + 1] * a) * (1 - b) + (M[k + n] * (1 - a) + M[k + n + 1] * a) * b; };
  const mapUV = p => p.add(HALF + .5).div(n), u = { detail: uniform(.72), reach: uniform(42), size: uniform(2.1), frost: light.u.frost, bump: uniform(1.15), far: uniform(.55), mid: uniform(1), close: uniform(.6), lilac: uniform(new THREE.Vector3(1.10, 1.12, 1.17)), turquoise: uniform(new THREE.Vector3(.98, 1.20, 1.24)), lean: uniform(.45) }, means = uniformArray(MEANS.map(m => new THREE.Vector3(...m)), 'vec3');
  const P = (fit, sinks) => { const p = positionGeometry.mul(fit.w).add(fit.xyz); return sinks ? p.sub(vec3(0, change.pit(p.xz), 0)) : p; }, hazed = (p, c, most = 1) => { const f = varying(sky.amount(p)).mul(most), k = varying(sky.colour(p)); return mix(c, k, f); };

  // frost: pale rime on whatever faces the sky, thickest on raised edges, thin where the sun has been
  const rime = (up, high, sun, n1) => smoothstep(.14, .66, n1.mul(.60).add(high.sub(.5).mul(1.1)).add(.23).add(up.sub(.85).mul(1.0))).mul(mix(float(1), float(.72), sun)).mul(u.frost);
  const RIME = vec3(.74, .775, .84);

  // slow, wandering light and dark, as wind lays snow
  const drifts = q => sin(q.x.add(sin(q.y.mul(.73).add(1.3)).mul(2.1))).mul(sin(q.y.mul(1.13).add(sin(q.x.mul(.61)).mul(1.7)))).mul(.5).add(.5);
  // far fields: broad soft strokes of blue and cream
  const strokes = p => { const a = vec2(p.x.mul(.020).add(p.z.mul(.012)), p.z.mul(.085).sub(p.x.mul(.050))); return mix(vec3(.60, .68, .87), vec3(1.0, .98, .95), smoothstep(.22, .70, drifts(a).mul(.6).add(drifts(a.yx.mul(vec2(2.3, 2.9)).add(5.1)).mul(.4)))); };

  const surface = (fit, fine) => {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }); const pos = P(fit, true); m.positionNode = pos; const p = varying(pos), gn = varying(normalGeometry), hole = varying(change.pit(positionGeometry.xz.mul(fit.w).add(fit.xz)));
    m.colorNode = Fn(() => {
      const uvM = mapUV(p.xz), eye = cameraPosition.sub(p), dist = eye.length().toVar(), v = eye.div(dist), base = (fine ? normalize(gn) : (() => { const t = texture(slopes, uvM); return normalize(vec3(t.x.mul(2).sub(1), t.z, t.y.mul(2).sub(1))); })()).toVar(); const dug = float(0).toVar(); If(hole.greaterThan(.01), () => { const j = vec2(drifts(p.xz.mul(1.9)).add(drifts(p.zx.mul(5.3)).mul(.5)), drifts(p.zx.mul(2.1).add(4)).add(drifts(p.xz.mul(5.9)).mul(.5))).sub(.75); dug.assign(smoothstep(.16, .36, change.pit(p.xz.add(j.mul(.62))))); const e = .7, s = d => change.pit(p.xz.add(d)); base.assign(normalize(base.add(vec3(s(vec2(e, 0)).sub(s(vec2(-e, 0))), 0, s(vec2(0, e)).sub(s(vec2(0, -e)))).div(2 * e)))); });
      const big = texture(macro, uvM).rgb.toVar(), col = big.toVar(), nn = base.toVar(), ao = float(1).toVar(), rough = float(.92).toVar(), high = float(.5).toVar(), n1 = drifts(p.xz.div(3.1)).toVar(), wet = fine ? float(0) : texture(slopes, uvM).a, kind = texture(kinds, uvM).depth(int(0)).toVar(), worn0 = kind.b, worn = smoothstep(.04, .52, worn0).toVar(), n2 = drifts(p.zx.div(1.13).add(3.7));
      const near = float(1).sub(smoothstep(u.reach.mul(.45), u.reach, dist)).toVar(), gx = dFdx(p).toVar(), gy = dFdy(p).toVar();
      const lamp = light.ground(p.xz, fine).toVar();
      If(near.greaterThan(0), () => {
        const k = kind, rock = smoothstep(.60, .44, base.y), rest = max(float(1).sub(k.x).sub(k.y).sub(k.z).sub(k.w).sub(rock), 0);
        const w = [rest, k.x, k.z, k.y, k.w, rock.mul(1.5)].map(x => x.toVar());
        const i1 = int(0).toVar(), w1 = w[0].toVar(), i2 = int(0).toVar(), w2 = float(-1).toVar();
        for (let i = 1; i < 6; i++) If(w[i].greaterThan(w1), () => { i2.assign(i1); w2.assign(w1); i1.assign(int(i)); w1.assign(w[i]); }).ElseIf(w[i].greaterThan(w2), () => { i2.assign(int(i)); w2.assign(w[i]); });
        const flat = p.xz.div(u.size), side = vec2(select(abs(base.x).greaterThan(abs(base.z)), p.z, p.x), p.y.negate()).div(5), steep = rock.greaterThan(.4), uv1 = select(steep, side, flat).toVar(), uv2 = flat.yx.mul(.87).add(.31).toVar();
        const g1 = [gx, gy].map(d => select(steep, vec2(select(abs(base.x).greaterThan(abs(base.z)), d.z, d.x), d.y.negate()).div(5), d.xz.div(u.size))), g2 = [gx, gy].map(d => d.zx.div(u.size).mul(.87)), at = (T, uv, i, d) => texture(T, uv).depth(i).grad(d[0].mul(light.u.fine), d[1].mul(light.u.fine));
        const a1 = at(A, uv1, i1, g1).toVar(), a2 = a1.toVar(), n2s = vec4(.5, .5, .5, 1).toVar(), t = float(0).toVar(), h1 = a1.a.mul(.55).add(w1.mul(1.3)).toVar(), soft = select(i1.equal(int(0)).or(i1.equal(int(2))).and(i2.equal(int(0)).or(i2.equal(int(2)))), float(.75), float(.11)).toVar();      // the second kind of ground is only looked up where it could show
        If(w2.mul(1.3).add(.55).sub(h1).greaterThan(soft.negate()), () => { a2.assign(at(A, uv2, i2, g2)); n2s.assign(at(N, uv2, i2, g2)); t.assign(smoothstep(soft.negate(), soft, a2.a.mul(.55).add(w2.mul(1.3)).sub(h1))); });        // snow into trodden snow has no edge
        const n1s = at(N, uv1, i1, g1).toVar(), s1 = n1s.xy.mul(2).sub(1), s2 = n2s.yx.mul(2).sub(1).mul(vec2(-1, -1)), s = mix(s1, s2, t).mul(near).mul(u.bump);
        const c = mix(a1.rgb.div(means.element(i1)), a2.rgb.div(means.element(i2)), t); col.assign(big.mul(mix(vec3(1), mix(c, max(c, vec3(.86)), smoothstep(.45, .70, big.b)), near.mul(u.detail)))); high.assign(mix(float(.5), mix(a1.a, a2.a, t), near)); ao.assign(mix(float(1), mix(n1s.a, n2s.a, t), near)); rough.assign(mix(float(.92), mix(n1s.b, n2s.b, t), near));
        nn.assign(normalize(base.add(select(steep, vec3(s.x.mul(.7), s.y.mul(.7), s.x.mul(.7)), vec3(s.x, 0, s.y.negate())))));
      });
      // what fire and gravity left: snow gone to wet black earth, earth burnt to coal, a glaze of ice
      const done = change.at(p.xz).toVar(), thaw = max(smoothstep(.22, .62, done.g.add(n1.mul(.22)).add(high.mul(.22)).sub(.24)), dug).mul(smoothstep(.02, .12, max(done.g, dug))).toVar(), burnt = smoothstep(.12, .80, done.r.add(n2.mul(.20)).add(high.sub(.5).mul(.3)).sub(.08)).toVar(), ice = smoothstep(.15, .6, done.b.add(n2.mul(.15))).toVar();
      If(max(max(thaw, burnt), ice).greaterThan(.003), () => { const grit = sin(p.x.mul(31).add(sin(p.z.mul(23)).mul(2))).mul(sin(p.z.mul(29).add(sin(p.x.mul(17)).mul(2)))).mul(.5).add(.5), soil = mix(vec3(.060, .044, .036), vec3(.155, .118, .092), high.mul(.7).add(grit.mul(.3))).mul(mix(float(1), float(.75), dug)); col.assign(mix(col, soil, thaw)); rough.assign(mix(rough, float(.55), thaw)); col.assign(mix(col, mix(vec3(.012, .011, .011), vec3(.10, .098, .096), smoothstep(.72, .98, grit.mul(.6).add(high.mul(.5)))), burnt)); rough.assign(mix(rough, float(.92), burnt)); ao.assign(mix(ao, high.mul(.7).add(.45).min(1), thaw)); col.assign(mix(col, vec3(.40, .56, .64), ice.mul(.75))); rough.assign(mix(rough, float(.16), ice)); });
      // what is not snow keeps a dusting on whatever stands up
      const bare = smoothstep(.62, .30, col.b).mul(thaw.oneMinus()).mul(burnt.oneMinus()).mul(ice.oneMinus()), f = bare.mul(smoothstep(.45, .95, high.add(n1.mul(.2).add(.15)).add(base.y.sub(.8).mul(.6)))).mul(.55).mul(u.frost).toVar(); col.assign(mix(col, RIME, f));
      const nl = max(dot(base, light.u.sunDir), 0).toVar(), lit = light.sunAt(p, nl, lamp.a).toVar(), cool = mix(u.lilac, u.turquoise, smoothstep(.3, .8, n1).mul(smoothstep(30, 8, dist)));      // cream in the sun, blue in the shade, a breath of turquoise close by
      const white = smoothstep(.45, .70, col.b).toVar(); rough.assign(mix(rough, float(.62), white)); const calm = white.mul(.62); nn.assign(normalize(mix(nn, base, calm))); ao.assign(mix(ao, float(1), calm.mul(.8)));
      const way = texture(kinds, uvM).depth(int(1)).toVar(), lies = float(.5).toVar(), rutted = float(0).toVar();
      If(white.greaterThan(.02), () => {      // the relief the wind has laid, at three sizes: long backs seen from far, ridges and noses, crust at his feet
        const wave = (size, a) => { const c = Math.cos(a), s = Math.sin(a), q = v => vec2(v.x.mul(c).add(v.z.mul(s)), v.z.mul(c).sub(v.x.mul(s))).div(size), t = texture(N, q(p)).depth(int(LAYERS.length)).grad(q(gx).mul(light.u.fine), q(gy).mul(light.u.fine)).toVar(), k = t.xy.sub(.5).mul(1.25); return { s: vec2(k.x.mul(c).sub(k.y.mul(s)), k.x.mul(s).add(k.y.mul(c))), h: t.b, f: t.a }; };
        const far = wave(47, WIND + .5), mid = wave(9.4, WIND), slope = far.s.mul(u.far).add(mid.s.mul(u.mid).mul(worn.mul(-.5).add(1))).toVar(); lies.assign(far.h.mul(.42).add(mid.h.mul(.58)));
        If(dist.lessThan(20), () => { const a = wave(2.6, WIND - .35); slope.addAssign(a.s.mul(u.close).mul(smoothstep(20, 7, dist))); }); slope.mulAssign(smoothstep(.72, .97, base.y).mul(.84).add(.16));
        If(way.a.greaterThan(.03), () => {      // two ruts with snow thrown up beside them, or the trough of a footpath
          const d = way.r.mul(4).add(mid.h.sub(.5).mul(.26)).toVar(), to = way.yz.mul(2).sub(1), cart = smoothstep(.55, .92, way.a), foot = smoothstep(.06, .40, way.a).mul(cart.oneMinus()), deep = far.h.add(.55), g = exp(d.sub(.74).div(.20).pow(2).negate()).mul(cart), b = exp(d.sub(1.52).div(.34).pow(2).negate()).mul(cart), t = exp(d.div(.38).pow(2).negate()).mul(foot), bed = smoothstep(1.5, 1.05, d).mul(cart).add(t.mul(.8));
          slope.addAssign(to.mul(g.mul(d.sub(.74)).mul(8).sub(b.mul(d.sub(1.52)).mul(3.0)).add(t.mul(d).mul(3.4))).mul(deep).mul(smoothstep(80, 22, dist))); rutted.assign(g.mul(deep).max(t.mul(.6)).min(1).mul(.72).add(bed.mul(.28))); });
        nn.assign(normalize(nn.sub(vec3(slope.x, 0, slope.y).mul(white)))); ao.mulAssign(mix(float(1), lies.mul(.42).add(.74).min(1), white)); col.mulAssign(mix(vec3(1), mix(vec3(.86, .95, 1.04), vec3(1.05, 1.02, .97), smoothstep(.28, .70, lies)).mul(mix(vec3(1), vec3(.58, .70, .90), rutted)), white)); });
      col.mulAssign(mix(vec3(1), mix(vec3(.93, .97, 1.03), vec3(1.02, 1.0, .985), n1.mul(.6).add(n2.mul(.4))).mul(mix(cool, vec3(1.08, 1.04, .95), smoothstep(.12, .7, lit))), white));
      // far fields: broad soft strokes of blue and cream, as the drifts lie across the slope
      col.mulAssign(mix(vec3(1), strokes(p), white.mul(smoothstep(45, 130, dist))));
      const warm = smoothstep(.03, .20, big.r.sub(big.b)).toVar(); col.assign(mix(col, mix(dot(col, vec3(.3, .59, .11)).mul(vec3(1.02, .90, .88)), col, .45), warm)); col.assign(mix(col, vec3(.80, .80, .86), warm.mul(smoothstep(45, 120, dist)).mul(.72)));      // earth is a quiet russet, and from afar, under thin snow, it hardly shows
      // and close by the same in small: the wind has laid the snow in long low waves, blue in their hollows, cream on their backs
      col.mulAssign(mix(vec3(1), mix(vec3(.64, .72, .92), vec3(1.05, 1.03, 1.0), smoothstep(.22, .70, lies)), white.mul(smoothstep(75, 30, dist)).mul(mix(float(.20), float(.42), lit))));
      const pressed = rutted.mul(.45).toVar(), box = p.xz.sub(vec2(-120, -2.5)).div(vec2(26, 13)).toVar();      // boot prints: too deep for the low sun, so they fill with blue
      if (fine) If(worn0.greaterThan(.02).and(box.x.greaterThan(0)).and(box.x.lessThan(1)).and(box.y.greaterThan(0)).and(box.y.lessThan(1)), () => { const t = texture(tracks, box).grad(gx.xz.div(vec2(26, 13)).mul(light.u.fine), gy.xz.div(vec2(26, 13)).mul(light.u.fine)).toVar(); pressed.assign(max(pressed, t.b)); nn.assign(normalize(nn.add(vec3(t.x.mul(2).sub(1), 0, t.y.mul(2).sub(1)).mul(1.25)))); col.mulAssign(vec3(1).sub(vec3(.54, .40, .17).mul(t.b))); ao.mulAssign(t.b.mul(-.34).add(1)); });
      const w = p.xz.sub(marks.u.centre), mine = smoothstep(SPAN * .49, SPAN * .43, max(abs(w.x), abs(w.y))).mul(marks.u.on).mul(white).toVar();                        // his own steps, pressed as he makes them
      If(mine.greaterThan(.01), () => { const t = texture(marks.texture, vec2(p.x, p.z.negate()).div(SPAN)).level(0).toVar(), k = t.b.mul(mine); pressed.assign(max(pressed, k)); nn.assign(normalize(nn.add(vec3(t.x.mul(2).sub(1), 0, t.y.mul(2).sub(1)).mul(mine).mul(1.35)))); col.mulAssign(vec3(1).sub(vec3(.62, .47, .20).mul(k))); ao.mulAssign(k.mul(-.42).add(1)); });
      col.mulAssign(mix(float(1), float(.45), wet)); rough.assign(mix(rough, float(.35), wet));
      const kept = light.others.at(p).toVar(), sun = lit.mul(pressed.mul(-.85).add(1)).mul(kept.x.oneMinus()); ao.mulAssign(kept.y.mul(-.62).add(1)); ao.mulAssign(exp(hole.max(0).mul(-.55))); const coals = done.a.mul(smoothstep(.56, .98, high.mul(.32).add(drifts(p.xz.mul(4.1).add(time.mul(.10))).mul(.34)).add(drifts(p.xz.mul(vec2(13.7, 16.1)).sub(time.mul(.22))).mul(.30)).add(drifts(p.zx.mul(41)).mul(.24)))).toVar();
      return light.shade({ p, albedo: col, n: nn, v, sun, soft: lamp.rgb.mul(float(.72).add(nn.y.mul(.28)).add(dot(nn.xz.sub(base.xz.mul(.5)), light.u.sunDir.xz).mul(u.lean)).max(.2)).mul(light.contact(p, base)), rough, ao }).add(vec3(4.6, .95, .12).mul(coals.mul(coals)));
    })();
    m.colorNode = hazed(pos, m.colorNode); return m;
  };
  // hills beyond the valley: painted woods and fields, sun and sky only
  const flatAir = light.u.flat;
  const distant = (fit, wide) => {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }), pos = P(fit), p = varying(pos), gn = varying(normalGeometry); m.positionNode = pos;
    m.colorNode = Fn(() => {
      const t = wide ? texture(far2, p.xz.div(16000).add(.5)) : texture(hills, p.xz.div(3200).add(.5)), b = normalize(gn), at = p.xz.mul(wide ? .22 : 1), open = smoothstep(.56, .72, drifts(vec2(at.x.mul(.0088).add(at.y.mul(.0019)), at.y.mul(.0044).sub(at.x.mul(.0009))).add(vec2(drifts(at.mul(.0193)).mul(1.3), 0)))).mul(smoothstep(520, 1000, p.xz.sub(cameraPosition.xz).length())),      // clearings under snow between the far woods: long pale strokes along the slopes, as in the paintings
        c = mix(t.rgb, vec3(.86, .88, .93), open.mul(.85)).toVar(), field = smoothstep(.55, .85, c.b), bump = texture(hills, p.xz.div(410)).g.sub(.5).mul(.45);
      const nl = max(dot(b, light.u.sunDir), 0); return light.shade({ albedo: c.mul(mix(float(1).add(bump), float(1), field)).mul(mix(vec3(1), strokes(p.mul(.55)), field)), n: b, v: vec3(0, 1, 0), sun: smoothstep(.02, .12, nl), soft: flatAir.mul(light.u.ambient), rough: float(1), spec: float(0) });
    })();
    m.colorNode = hazed(pos, m.colorNode, wide ? .80 : 1); return m;      // the last hills never drown altogether: a fifth of their light and dark comes through, layer behind layer
  };
  // Where the ground is dug it needs a finer net: the wide triangles there are taken out of the valley's own mesh and laid again in small ones, in a mesh of their own.
  const out = {}, refine = (() => {
    const SRC = meshes.core.geometry, I = SRC.index.array, P0 = SRC.attributes.position, N0 = SRC.attributes.normal, E = meshes.core.userData.world.elements, whole = I.slice(), MOSTV = 42000, MOSTI = 210000, geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(MOSTV * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(MOSTV * 3), 3), idx = new THREE.BufferAttribute(new Uint32Array(MOSTI), 1), cells = new Map(), done = new Set(); let v = 0, c = 0; geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setIndex(idx); geo.setDrawRange(0, 3);
    const X = i => P0.getX(i) * E[0] + E[12], Z = i => P0.getZ(i) * E[0] + E[14], key = (i, j) => i * 1000 + j;
    // Index each triangle by its footprint without allocating a pair of
    // temporary arrays per triangle. Keep insertion order for later digging.
    for (let t = 0; t < whole.length; t += 3) {
      const a = whole[t], b = whole[t + 1], c = whole[t + 2], ax = X(a), bx = X(b), cx = X(c), az = Z(a), bz = Z(b), cz = Z(c);
      const x0 = Math.floor((Math.min(ax, bx, cx) + HALF) / 8), x1 = (Math.max(ax, bx, cx) + HALF) / 8;
      const z0 = Math.floor((Math.min(az, bz, cz) + HALF) / 8), z1 = (Math.max(az, bz, cz) + HALF) / 8;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const k = key(i, j); (cells.get(k) ?? cells.set(k, []).get(k)).push(t);
      }
    }
    const mesh = new THREE.Mesh(geo); mesh.userData.world = meshes.core.userData.world; meshes.patch = mesh; const shown = () => { for (const k of ['patch', 'patchCast']) if (out[k]) out[k].visible = c > 0; };
    return Object.assign((x, z, r) => {
      let any = false; const v0 = v, c0 = c; for (let i = Math.floor((x - r + HALF) / 8); i <= (x + r + HALF) / 8; i++) for (let j = Math.floor((z - r + HALF) / 8); j <= (z + r + HALF) / 8; j++) for (const t of cells.get(key(i, j)) ?? []) {
        if (done.has(t)) continue; const q = [whole[t], whole[t + 1], whole[t + 2]], px = q.map(X), pz = q.map(Z), x0 = Math.min(...px), x1 = Math.max(...px), z0 = Math.min(...pz), z1 = Math.max(...pz); if (len(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) > r) continue;
        const long = Math.max(...[0, 1, 2].map(k => len(px[k] - px[(k + 1) % 3], pz[k] - pz[(k + 1) % 3]))), n = Math.max(1, Math.min(9, Math.ceil(long / .55))), nv = (n + 1) * (n + 2) / 2; if (v + nv > MOSTV || c + n * n * 3 > MOSTI) continue; done.add(t); any = true; const at = (a, b) => v + a * (n + 1) - a * (a - 1) / 2 + b;
        for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const w = [1 - (a + b) / n, b / n, a / n], o = at(a, b) * 3; for (const [A, B] of [[P0, pos], [N0, nor]]) { B.array[o] = w[0] * A.getX(q[0]) + w[1] * A.getX(q[1]) + w[2] * A.getX(q[2]); B.array[o + 1] = w[0] * A.getY(q[0]) + w[1] * A.getY(q[1]) + w[2] * A.getY(q[2]); B.array[o + 2] = w[0] * A.getZ(q[0]) + w[1] * A.getZ(q[1]) + w[2] * A.getZ(q[2]); } }
        for (let a = 0; a < n; a++) for (let b = 0; b < n - a; b++) { idx.array.set([at(a, b), at(a, b + 1), at(a + 1, b)], c); c += 3; if (b < n - a - 1) { idx.array.set([at(a, b + 1), at(a + 1, b + 1), at(a + 1, b)], c); c += 3; } } v += nv; I[t + 1] = I[t + 2] = I[t];
      } if (!any) return; for (const [a, s, e] of [[pos, v0 * 3, v * 3], [nor, v0 * 3, v * 3], [idx, c0, c]]) { a.addUpdateRange(s, e - s); a.needsUpdate = true; } SRC.index.needsUpdate = true; geo.setDrawRange(0, c); shown();
    }, { clear() { if (!done.size) return; done.clear(); v = c = 0; I.set(whole); SRC.index.needsUpdate = true; geo.setDrawRange(0, 3); shown(); }, used: () => [v, c / 3] });
  })();
  const order = { patch: 61, near: 60, core: 61, far: 70, wide: 71 };
  // Simpler shapes of the same land, never further from it than so many metres: for its shadow, for the river's mirror, and for the overlook seen from down in the valley
  await MeshoptSimplifier.ready; const lower = (k, off) => { const o = meshes[k].geometry, s = meshes[k].userData.world.elements[0], P = o.attributes.position, V = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { V[i * 3] = P.getX(i); V[i * 3 + 1] = P.getY(i); V[i * 3 + 2] = P.getZ(i); } const [index] = MeshoptSimplifier.simplify(Uint32Array.from(o.index.array), V, 3, 0, off / s, ['LockBorder', 'ErrorAbsolute']), e = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(o.attributes)) e.setAttribute(n, a); e.setIndex(new THREE.BufferAttribute(P.count > 65535 ? index : Uint16Array.from(index), 1)); return e; };
  const low = { near: lower('near', .05), nearShade: lower('near', .02), core: lower('core', .1), far: lower('far', .6), farShown: lower('far', .25) };
  // the furthest hills lie in a ring round the valley: their triangles are sorted by direction, twice round, and only those ahead are drawn
  const TURN = 64, ringAt = new Uint32Array(TURN * 2 + 1);
  {
    const e = meshes.wide.geometry, w = meshes.wide.userData.world.elements, P = e.attributes.position, I = e.index.array;
    // A stable counting sort leaves triangles in their original order
    // within each sector and needs only one byte of scratch per triangle.
    const sectors = new Uint8Array(I.length / 3);
    for (let t = 0; t < I.length; t += 3) {
      const x = (P.getX(I[t]) + P.getX(I[t + 1]) + P.getX(I[t + 2])) / 3 * w[0] + w[12], z = (P.getZ(I[t]) + P.getZ(I[t + 1]) + P.getZ(I[t + 2])) / 3 * w[0] + w[14];
      const k = Math.min(TURN - 1, (Math.atan2(x, z) / Math.PI / 2 + .5) * TURN | 0);
      sectors[t / 3] = k; ringAt[k + 1] += 3; ringAt[k + TURN + 1] += 3;
    }
    for (let k = 0; k < TURN * 2; k++) ringAt[k + 1] += ringAt[k];
    const next = ringAt.slice(0, TURN), out = P.count > 65535 ? new Uint32Array(I.length * 2) : new Uint16Array(I.length * 2);
    for (let i = 0; i < sectors.length; i++) {
      const k = sectors[i], j = next[k]; next[k] += 3;
      for (let c = 0; c < 3; c++) out[j + c] = I[i * 3 + c];
    }
    out.copyWithin(I.length, 0, I.length);
    e.setIndex(new THREE.BufferAttribute(out, 1));
  }
  const AIM = new THREE.Vector3(), choose = camera => {
    const p = camera.position, n = meshes.near.userData.world.elements, away = Math.max(Math.abs(p.x - n[12]), Math.abs(p.z - n[14])) - n[0]; out.near.geometry = away > 34 ? low.near : meshes.near.geometry;
    camera.getWorldDirection(AIM); const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect)) + .30 + Math.abs(AIM.y), e = out.wide.geometry; if (half > 2.4) { e.setDrawRange(0, ringAt[TURN]); return; } const a = Math.atan2(AIM.x, AIM.z) / Math.PI / 2 + .5, w = half / Math.PI / 2; let from = Math.floor((a - w) * TURN), to = Math.ceil((a + w) * TURN); if (from < 0) { from += TURN; to += TURN; } to = Math.min(to, TURN * 2); e.setDrawRange(ringAt[from], ringAt[to] - ringAt[from]);
  };
  for (const [k, o] of Object.entries(meshes)) { const e = o.userData.world.elements, fit = uniform(new THREE.Vector4(e[12], e[13], e[14], e[0])); const mesh = new THREE.Mesh(k === 'far' ? low.farShown : o.geometry, k === 'near' || k === 'core' || k === 'patch' ? surface(fit, k === 'near') : distant(fit, k === 'wide')); mesh.name = 'land_' + k; mesh.frustumCulled = false; mesh.renderOrder = order[k]; mesh.matrixAutoUpdate = false; scene.add(mesh); out[k] = mesh;
    if (k === 'patch') mesh.visible = false; if (k === 'near' || k === 'core' || k === 'patch') { const s = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide }); s.positionNode = P(fit, true); const c = new THREE.Mesh(k === 'near' ? low.nearShade : o.geometry, s); c.frustumCulled = false; c.matrixAutoUpdate = false; light.shadow.casters.add(c); if (k === 'patch') { c.visible = false; out.patchCast = c; } } }

  /** The banks as the river's mirror sees them: plain colour and baked light, nothing below the water line. */
  const mirrored = () => ['near', 'core', 'far', 'patch'].map(k => {
    const o = out[k], e = meshes[k].userData.world.elements, fit = uniform(new THREE.Vector4(e[12], e[13], e[14], e[0])), m = new THREE.MeshBasicNodeMaterial({ fog: false }), pos = P(fit), p = varying(pos), gn = varying(normalGeometry); m.positionNode = pos; m.alphaTestNode = float(.5);
    m.colorNode = Fn(() => { const c = k === 'far' ? texture(hills, p.xz.div(3200).add(.5)).rgb : texture(macro, mapUV(p.xz)).rgb, l = k === 'far' ? vec4(flatAir.mul(light.u.ambient), 1) : light.ground(p.xz, k === 'near'), b = normalize(gn); return vec4(mix(c.mul(l.rgb.add(light.u.sun.mul(l.a).mul(max(dot(b, light.u.sunDir), 0)))), varying(sky.colour(pos)), varying(sky.amount(pos))), step(LEVEL, p.y)); })();
    const q = new THREE.Mesh(low[k] ?? o.geometry, m); q.frustumCulled = false; q.matrixAutoUpdate = false; return q;
  });
  return { u, n, H, refine, choose, clouds: hills, heightTex, mapUV, meshes: out, mirrored, grains: N, rime, RIME, hazed, height: (x, z) => { const y = lerp2(H, x, z); return y < LEVEL + .03 && change?.frozen(x, z) > .5 ? LEVEL + .03 : y; }, bed: (x, z) => lerp2(H, x, z), riverDist: (x, z) => lerp2(R, x, z) };
}
