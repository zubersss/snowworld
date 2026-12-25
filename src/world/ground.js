// The ground: lidar hills under the first heavy snow, a trodden path, six scanned surfaces, and a calm river.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, uniform, uniformArray, texture, mix, max, min, positionGeometry, normalGeometry, cameraPosition, normalize, smoothstep, abs, clamp, sin, cos, dot, reflect, exp, time, Loop, If, Break, select, varying, step, dFdx, dFdy } from 'three/tsl';

import { SPAN } from '../magus/marks.js';

export const HALF = 176, LAYERS = ['snow', 'patchy', 'trodden', 'leaves', 'pebbles', 'rock'], LEVEL = .06;
const MEANS = [[0.8548, 0.8621, 0.9130], [0.6170, 0.5713, 0.6039], [0.8225, 0.8395, 0.9046], [0.2541, 0.1274, 0.0976], [0.4341, 0.4125, 0.4564], [0.3050, 0.2346, 0.2270]];
export async function createGround(g, scene, sky, light, marks) {
  const [tracks, meta, buf, meshes, kinds, slopes, macro, hills, far2, A, N] = await Promise.all([g.tex('land_tracks', { repeat: false }), g.json('assets/land/height.json'), g.bin('assets/land/height.bin'), g.mesh('land'), g.tex('land_kinds', { repeat: false }), g.tex('land_normal', { repeat: false }), g.tex('land_colour', { srgb: true, repeat: false }), g.tex('hills', { srgb: true }), g.tex('hills_wide', { srgb: true, repeat: false }), g.stack(LAYERS.map(n => `g_${n}_a`), { srgb: true, aniso: 8 }), g.stack(LAYERS.map(n => `g_${n}_n`), { aniso: 4 })]);
  const n = meta.size, q = new Uint16Array(buf), H = new Float32Array(n * n), R = new Float32Array(n * n), hf = new Uint16Array(n * n * 2);
  for (let i = 0; i < n * n; i++) { H[i] = q[i * 2] / 65535 * (meta.hi - meta.lo) + meta.lo; R[i] = (q[i * 2 + 1] - 16000) / 1000; hf[i * 2] = THREE.DataUtils.toHalfFloat(H[i]); hf[i * 2 + 1] = THREE.DataUtils.toHalfFloat(R[i]); }
  const heightTex = new THREE.DataTexture(hf, n, n, THREE.RGFormat, THREE.HalfFloatType); heightTex.minFilter = heightTex.magFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  const lerp2 = (M, x, z) => { x = Math.min(n - 1.001, Math.max(0, x + HALF)); z = Math.min(n - 1.001, Math.max(0, z + HALF)); const i = x | 0, j = z | 0, a = x - i, b = z - j, k = j * n + i; return (M[k] * (1 - a) + M[k + 1] * a) * (1 - b) + (M[k + n] * (1 - a) + M[k + n + 1] * a) * b; };
  const mapUV = p => p.add(HALF + .5).div(n), u = { detail: uniform(.72), reach: uniform(42), size: uniform(2.1), frost: light.u.frost, bump: uniform(1.15) }, means = uniformArray(MEANS.map(m => new THREE.Vector3(...m)), 'vec3');
  const P = fit => positionGeometry.mul(fit.w).add(fit.xyz), hazed = (p, c) => { const f = varying(sky.amount(p)), k = varying(sky.colour(p)); return mix(c, k, f); };

  // frost: pale rime on whatever faces the sky, thickest on raised edges, thin where the sun has been
  const rime = (up, high, sun, n1) => smoothstep(.14, .66, n1.mul(.60).add(high.sub(.5).mul(1.1)).add(.23).add(up.sub(.85).mul(1.0))).mul(mix(float(1), float(.72), sun)).mul(u.frost);
  const RIME = vec3(.74, .775, .84);

  // slow, wandering light and dark, as wind lays snow
  const drifts = q => sin(q.x.add(sin(q.y.mul(.73).add(1.3)).mul(2.1))).mul(sin(q.y.mul(1.13).add(sin(q.x.mul(.61)).mul(1.7)))).mul(.5).add(.5);
  // far fields: broad soft strokes of blue and cream
  const strokes = p => { const a = vec2(p.x.mul(.020).add(p.z.mul(.012)), p.z.mul(.085).sub(p.x.mul(.050))); return mix(vec3(.60, .68, .87), vec3(1.0, .98, .95), smoothstep(.22, .70, drifts(a).mul(.6).add(drifts(a.yx.mul(vec2(2.3, 2.9)).add(5.1)).mul(.4)))); };

  const surface = (fit, fine) => {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }); const pos = P(fit); m.positionNode = pos; const p = varying(pos), gn = varying(normalGeometry);
    m.colorNode = Fn(() => {
      const uvM = mapUV(p.xz), eye = cameraPosition.sub(p), dist = eye.length().toVar(), v = eye.div(dist), base = (fine ? normalize(gn) : (() => { const t = texture(slopes, uvM); return normalize(vec3(t.x.mul(2).sub(1), t.z, t.y.mul(2).sub(1))); })()).toVar();
      const big = texture(macro, uvM).rgb.toVar(), col = big.toVar(), nn = base.toVar(), ao = float(1).toVar(), rough = float(.92).toVar(), high = float(.5).toVar(), n1 = drifts(p.xz.div(3.1)).toVar(), wet = fine ? float(0) : texture(slopes, uvM).a, worn0 = texture(kinds, uvM).b, worn = smoothstep(.04, .52, worn0).toVar(), n2 = drifts(p.zx.div(1.13).add(3.7));
      const near = float(1).sub(smoothstep(u.reach.mul(.45), u.reach, dist)).toVar(), gx = dFdx(p).toVar(), gy = dFdy(p).toVar();
      const lamp = light.ground(p.xz, fine).toVar();
      If(near.greaterThan(0), () => {
        const k = texture(kinds, uvM).toVar(), rock = smoothstep(.72, .56, base.y), rest = max(float(1).sub(k.x).sub(k.y).sub(k.z).sub(k.w).sub(rock), 0);
        const w = [rest, k.x, k.z, k.y, k.w, rock.mul(1.5)].map(x => x.toVar());
        const i1 = int(0).toVar(), w1 = w[0].toVar(), i2 = int(0).toVar(), w2 = float(-1).toVar();
        for (let i = 1; i < 6; i++) If(w[i].greaterThan(w1), () => { i2.assign(i1); w2.assign(w1); i1.assign(int(i)); w1.assign(w[i]); }).ElseIf(w[i].greaterThan(w2), () => { i2.assign(int(i)); w2.assign(w[i]); });
        const flat = p.xz.div(u.size), side = vec2(select(abs(base.x).greaterThan(abs(base.z)), p.z, p.x), p.y.negate()).div(5), steep = rock.greaterThan(.4), uv1 = select(steep, side, flat).toVar(), uv2 = flat.yx.mul(.87).add(.31).toVar();
        const g1 = [gx, gy].map(d => select(steep, vec2(select(abs(base.x).greaterThan(abs(base.z)), d.z, d.x), d.y.negate()).div(5), d.xz.div(u.size))), g2 = [gx, gy].map(d => d.zx.div(u.size).mul(.87)), at = (T, uv, i, d) => texture(T, uv).depth(i).grad(d[0].mul(light.u.fine), d[1].mul(light.u.fine));
        const a1 = at(A, uv1, i1, g1).toVar(), a2 = at(A, uv2, i2, g2).toVar(), h1 = a1.a.mul(.55).add(w1.mul(1.3)), h2 = a2.a.mul(.55).add(w2.mul(1.3)), soft = select(i1.equal(int(0)).or(i1.equal(int(2))).and(i2.equal(int(0)).or(i2.equal(int(2)))), float(.75), float(.11)), t = smoothstep(soft.negate(), soft, h2.sub(h1)).toVar();        // snow into trodden snow has no edge
        const n1s = at(N, uv1, i1, g1).toVar(), n2s = at(N, uv2, i2, g2).toVar(), s1 = n1s.xy.mul(2).sub(1), s2 = n2s.yx.mul(2).sub(1).mul(vec2(-1, -1)), s = mix(s1, s2, t).mul(near).mul(u.bump);
        const c = mix(a1.rgb.div(means.element(i1)), a2.rgb.div(means.element(i2)), t); col.assign(big.mul(mix(vec3(1), c, near.mul(u.detail)))); high.assign(mix(float(.5), mix(a1.a, a2.a, t), near)); ao.assign(mix(float(1), mix(n1s.a, n2s.a, t), near)); rough.assign(mix(float(.92), mix(n1s.b, n2s.b, t), near));
        nn.assign(normalize(base.add(select(steep, vec3(s.x.mul(.7), s.y.mul(.7), s.x.mul(.7)), vec3(s.x, 0, s.y.negate())))));
      });
      // what is not snow keeps a dusting on whatever stands up
      const bare = smoothstep(.62, .30, col.b), f = bare.mul(smoothstep(.45, .95, high.add(n1.mul(.2).add(.15)).add(base.y.sub(.8).mul(.6)))).mul(.55).mul(u.frost).toVar(); col.assign(mix(col, RIME, f));
      const nl = max(dot(base, light.u.sunDir), 0).toVar(), lit = light.sunAt(p, nl, float(1), lamp.a).toVar(), cool = mix(vec3(.90, .995, 1.10), vec3(.84, 1.02, 1.10), smoothstep(.3, .8, n1).mul(smoothstep(26, 8, dist)));      // cream in the sun, blue in the shade, a breath of turquoise close by
      const white = smoothstep(.45, .70, col.b).toVar(); rough.assign(mix(rough, float(.62), white)); nn.assign(normalize(mix(nn, base, white.mul(.35)))); col.mulAssign(mix(vec3(1), mix(vec3(.93, .97, 1.03), vec3(1.02, 1.0, .985), n1.mul(.6).add(n2.mul(.4))).mul(mix(cool, vec3(1.10, 1.055, .96), smoothstep(.15, .75, lit))), white));
      // far fields: broad soft strokes of blue and cream, as the drifts lie across the slope
      col.mulAssign(mix(vec3(1), strokes(p), white.mul(smoothstep(45, 130, dist))));
      const pressed = float(0).toVar(), box = p.xz.sub(vec2(-120, -2.5)).div(vec2(26, 13)).toVar();      // boot prints: too deep for the low sun, so they fill with blue
      if (fine) If(worn0.greaterThan(.02).and(box.x.greaterThan(0)).and(box.x.lessThan(1)).and(box.y.greaterThan(0)).and(box.y.lessThan(1)), () => { const t = texture(tracks, box).grad(gx.xz.div(vec2(26, 13)).mul(light.u.fine), gy.xz.div(vec2(26, 13)).mul(light.u.fine)).toVar(); pressed.assign(t.b); nn.assign(normalize(nn.add(vec3(t.x.mul(2).sub(1), 0, t.y.mul(2).sub(1)).mul(1.25)))); col.mulAssign(vec3(1).sub(vec3(.54, .40, .17).mul(t.b))); ao.mulAssign(t.b.mul(-.34).add(1)); });
      const w = p.xz.sub(marks.u.centre), mine = smoothstep(SPAN * .49, SPAN * .43, max(abs(w.x), abs(w.y))).mul(marks.u.on).mul(white).toVar();                        // his own steps, pressed as he makes them
      If(mine.greaterThan(.01), () => { const t = texture(marks.texture, vec2(p.x, p.z.negate()).div(SPAN)).level(0).toVar(), k = t.b.mul(mine); pressed.assign(max(pressed, k)); nn.assign(normalize(nn.add(vec3(t.x.mul(2).sub(1), 0, t.y.mul(2).sub(1)).mul(mine).mul(1.35)))); col.mulAssign(vec3(1).sub(vec3(.62, .47, .20).mul(k))); ao.mulAssign(k.mul(-.42).add(1)); });
      col.mulAssign(mix(float(1), float(.45), wet)); rough.assign(mix(rough, float(.35), wet));
      const sun = lit.mul(pressed.mul(-.85).add(1));
      return light.shade({ albedo: col, n: nn, v, sun, soft: lamp.rgb.mul(float(.72).add(nn.y.mul(.28))).mul(light.contact(p, base)), rough, ao });
    })();
    m.colorNode = hazed(pos, m.colorNode); return m;
  };
  // hills beyond the valley: painted woods and fields, sun and sky only
  const flatAir = vec3(...light.info.sky).div(Math.PI);
  const distant = (fit, wide) => {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }), pos = P(fit), p = varying(pos), gn = varying(normalGeometry); m.positionNode = pos;
    m.colorNode = Fn(() => {
      const t = wide ? texture(far2, p.xz.div(16000).add(.5)) : texture(hills, p.xz.div(3200).add(.5)), b = normalize(gn), c = t.rgb, field = smoothstep(.55, .85, c.b), bump = texture(hills, p.xz.div(410)).g.sub(.5).mul(.45);
      const nl = max(dot(b, light.u.sunDir), 0); return light.shade({ albedo: c.mul(mix(float(1).add(bump), float(1), field)).mul(mix(vec3(1), strokes(p.mul(.55)), field)), n: b, v: vec3(0, 1, 0), sun: smoothstep(.02, .12, nl), soft: flatAir.mul(light.u.ambient), rough: float(1), spec: float(0) });
    })();
    m.colorNode = hazed(pos, m.colorNode); return m;
  };
  const order = { near: 60, core: 61, far: 70, wide: 71 }, out = {};
  for (const [k, o] of Object.entries(meshes)) { const e = o.userData.world.elements, fit = uniform(new THREE.Vector4(e[12], e[13], e[14], e[0])); const mesh = new THREE.Mesh(o.geometry, k === 'near' || k === 'core' ? surface(fit, k === 'near') : distant(fit, k === 'wide')); mesh.name = 'land_' + k; mesh.frustumCulled = false; mesh.renderOrder = order[k]; mesh.matrixAutoUpdate = false; scene.add(mesh); out[k] = mesh;
    if (k === 'near' || k === 'core') { const s = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide }); s.positionNode = P(fit); const c = new THREE.Mesh(o.geometry, s); c.frustumCulled = false; c.matrixAutoUpdate = false; light.shadow.casters.add(c); } }

  // --- river ----------------------------------------------------------------------------------
  const ground = p => texture(heightTex, mapUV(p)).level(0).r;
  const wave = Fn(([p]) => { // slope of a few drifting ripples; stage 4 replaces this with the real river
    const s = vec2(0).toVar();
    for (const [dx, dz, k, sp, a] of [[.8, .6, 1.7, 1.3, .010], [-.5, .87, 2.9, 1.9, .010], [.95, -.3, 5.3, 2.6, .009], [.2, .98, 9.1, 3.7, .008], [-.8, -.6, 14.7, 4.9, .006]]) { const d = vec2(dx, dz), w = cos(dot(p, d).mul(k).add(sin(p.yx.dot(d).mul(k * .37)).mul(1.4)).add(time.mul(sp))); s.addAssign(d.mul(w.mul(a * 2.4))); }
    return s;
  });
  const wm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), wp = varying(positionGeometry.add(vec3(0, LEVEL, 0))); wm.positionNode = positionGeometry.add(vec3(0, LEVEL, 0));
  wm.colorNode = Fn(() => {
    const p = wp, deepness = max(float(LEVEL).sub(ground(p.xz)), 0), eye = p.sub(cameraPosition), far = eye.length(), d = eye.div(far), s = wave(p.xz).mul(float(1).sub(smoothstep(25, 130, far)).mul(.92).add(.08)), nn = normalize(vec3(s.x.negate(), 1, s.y.negate())), r = reflect(d, nn).toVar(); r.y.assign(max(r.y, .02));
    const deep = float(-1).toVar(), at = float(60).toVar();             // banks and trees in the mirror: a short march over the height map
    Loop(12, ({ i }) => { const t = float(i).add(.6).pow(1.8).mul(1.2), q = p.add(r.mul(t)), over = ground(q.xz).add(5).sub(q.y).div(t.mul(.05).add(2)); If(over.greaterThan(deep), () => { deep.assign(over); at.assign(t); }); If(over.greaterThan(1), () => { Break(); }); });
    const hit = smoothstep(-.2, 1, deep), lands = mix(vec3(.10, .07, .075), sky.colour(p.add(r.mul(400))), float(1).sub(exp(at.add(far).mul(-.004)))), refl = mix(sky.at(r).mul(vec3(.44, .54, .72)), lands, hit.mul(.85)), fres = float(.04).add(float(.96).mul(float(1).sub(max(dot(d.negate(), nn), 0)).pow(5)));
    const body = mix(vec3(.10, .085, .07), vec3(.03, .045, .06), smoothstep(0, 1.3, deepness)).mul(.8), c = mix(body, refl, max(fres, .12)); return vec4(mix(c, sky.colour(p), sky.amount(p)), max(smoothstep(0, .5, deepness).mul(.94), fres).mul(smoothstep(0, .05, deepness)));
  })();
  const river = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2, 24, 24).rotateX(-Math.PI / 2), wm); river.frustumCulled = false; river.renderOrder = 80; river.matrixAutoUpdate = false; scene.add(river);
  return { u, n, H, clouds: hills, heightTex, mapUV, meshes: out, river, grains: N, rime, RIME, hazed, height: (x, z) => lerp2(H, x, z), riverDist: (x, z) => lerp2(R, x, z) };
}
