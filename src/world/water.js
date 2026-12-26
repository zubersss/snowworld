// The river: it runs as the bed makes it run (tools/river.py), breaks white on the stones, freezes at its banks,
// and shows the world above it.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { createFlood } from './flood.js';
import { Fn, vec2, vec3, vec4, float, texture, mix, max, min, positionGeometry, cameraPosition, normalize, smoothstep, abs, clamp, sin, cos, dot, reflect, exp, Loop, If, Break, select, varying, length, fract, sqrt, positionLocal } from 'three/tsl';
import { uniform, time } from '../shared.js';

const HALF = 176;
/** A square of small waves that repeats: slope x, slope z, height, and a finer grain for foam and frost. Worked out once, at the start. */
function ripples(n = 256) {
  let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647, W = [], F = [], H = new Float32Array(n * n), X = new Float32Array(n * n), Z = new Float32Array(n * n), G = new Float32Array(n * n);
  for (let i = 0; i < 46; i++) { const k = 2 + Math.floor(20 * r() ** 1.6), a = (r() - .5) * 2.5, x = Math.round(Math.cos(a) * k), z = Math.round(Math.sin(a) * k), l = len(x, z) || 1; W.push([x, z, r() * 6.283, 1 / l ** 1.25]); }
  for (let i = 0; i < 40; i++) { const k = 5 + 40 * r(), a = r() * 6.283; F.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.283, 1 / (4 + k)]); }
  const T = 6.283185 / n, lut = new Float32Array(4096); for (let i = 0; i < 4096; i++) lut[i] = Math.sin(i / 4096 * 6.283185); const sn = v => lut[(v / 6.283185 * 4096 & 4095)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let h = 0, x = 0, z = 0, g = 0; for (const [a, b, p, w] of W) { const v = (a * i + b * j) * T + p + 62.83185, c = sn(v + 1.570796); h += w * sn(v); x += w * a * c; z += w * b * c; } for (const [a, b, p, w] of F) g += w * sn((a * i + b * j) * T + p + 628.3185); const o = j * n + i; H[o] = h; X[o] = x; Z[o] = z; G[o] = g; }
  const std = A => Math.sqrt(A.reduce((t, v) => t + v * v, 0) / A.length), d = new Uint8Array(n * n * 4), k = [X, Z, H, G].map(A => 40 / std(A)); for (let i = 0; i < n * n; i++) { d[i * 4] = 128 + X[i] * k[0]; d[i * 4 + 1] = 128 + Z[i] * k[1]; d[i * 4 + 2] = 128 + H[i] * k[2]; d[i * 4 + 3] = 128 + G[i] * k[3]; } for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, d[i]));
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export async function createWater(g, scene, sky, light, ground, LEVEL, weather) {
  const M = 706, raw = new Uint8Array(await g.bin('assets/land/flow.bin')), flowTex = new THREE.DataTexture(raw, M, M, THREE.RGBAFormat); flowTex.minFilter = flowTex.magFilter = THREE.LinearFilter; flowTex.needsUpdate = true;
  const wave = ripples(), u = { rough: uniform(1), ice: uniform(1), dark: uniform(new THREE.Vector3(.0022, .0068, .0098)), body: uniform(new THREE.Vector3(.010, .024, .029)), glint: uniform(1) };
  const flowUV = p => p.add(HALF + .5).div(353), flood = createFlood(g, ground, LEVEL), out = { u, flowTex, wave, flood };
  out.flowAt = (x, z) => { const i = Math.round((x + HALF + .25) * 2), j = Math.round((z + HALF + .25) * 2); if (i < 0 || j < 0 || i >= M || j >= M) return [0, 0]; const o = (j * M + i) * 4; return [(raw[o] / 255 - .5) * 4, (raw[o + 1] / 255 - .5) * 4]; };

  /** Slope of the surface at p: the wave picture carried along by the stream in two overlapping beats, so it never slides apart.
      The beats start at different times in different places, but only over tens of metres: any finer and the stream tears the waves into swirls.
      Returns slope x, z, height, and a finer grain; `lost` keeps how much slope is too small to be drawn from here, which the light needs to know. */
  const lost = float(0).toVar();
  const surface = (p, vel, far, chop) => {
    const T = 2.2, k = texture(wave, p.div(260)).level(3).b.mul(1.7), a = fract(time.div(T).add(k)).toVar(), b = fract(a.add(.5)).toVar(), wa = float(1).sub(abs(a.mul(2).sub(1))).toVar(), wb = float(1).sub(wa).toVar(), even = float(1).div(sqrt(wa.mul(wa).add(wb.mul(wb)))), lod = far.div(9).max(.02).log2().max(0).toVar();      // even: two half-seen pictures are flatter than one, which would make the water breathe
    const at = (uvp, l) => texture(wave, uvp).level(l), go = (s, l, o1, o2, share = 1) => { const x = at(p.sub(vel.mul(share).mul(a.sub(.5)).mul(T)).div(s).add(o1), l), y = at(p.yx.mul(vec2(1, -1)).sub(vel.yx.mul(vec2(1, -1)).mul(share).mul(b.sub(.5)).mul(T)).div(s).add(o2), l).sub(.5); return x.sub(.5).mul(wa).add(vec4(y.y.negate(), y.x, y.z, y.w).mul(wb)).mul(even); };      // the second beat is turned a quarter, so the two never look alike
    const fine = smoothstep(30, 9, far).toVar(), sp = length(vel).toVar(), big = go(6.1, lod, 0, .37).toVar(), small = vec4(0).toVar(), least = vec4(0).toVar(); If(fine.greaterThan(.01), () => { small.assign(go(1.9, lod.add(.9), .21, .64)); least.assign(go(.62, lod.add(2.2), .47, .13, .8)); });
    const drift = at(p.sub(weather.u.blow.xz.mul(.5)).div(2.7), lod.add(.6)).xy.sub(.5), f1 = sp.mul(.26).add(.045), f2 = sp.mul(.26).add(.05).mul(fine), f3 = sp.mul(.16).add(.045).mul(fine);      // and the wind's own small waves, which run with the wind
    lost.assign(float(1).sub(fine).mul(sp.mul(.09).add(.02)).add(chop.mul(.03)).add(smoothstep(6, 60, far).mul(.02)));
    return vec4(big.xy.mul(f1).add(small.xy.mul(f2)).add(least.xy.mul(f3)).add(drift.mul(chop)).mul(u.rough), big.z.mul(.55).add(small.z.mul(.45)).add(.5), mix(big.w, small.w.mul(.6).add(least.w.mul(.6)), .7).add(.5));
  };

  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), pos = positionGeometry.add(vec3(0, LEVEL, 0)), p = varying(pos); m.positionNode = pos;
  const mirror = out.mirror = { map: texture(new THREE.Texture()), mat: uniform(new THREE.Matrix4()), on: uniform(0) };
  m.colorNode = Fn(() => {
    const eye = p.sub(cameraPosition), far = eye.length().toVar(), d = eye.div(far), f = texture(flowTex, flowUV(p.xz)).level(0).toVar(), vel = f.xy.sub(.5).mul(4).toVar(), bank = f.w.sub(.5).mul(-16).toVar(), deep = max(float(LEVEL).sub(texture(ground.heightTex, ground.mapUV(p.xz)).level(0).r), 0).toVar();   // bank: metres in from the shore
    const W = weather.air(p.xz), slick = smoothstep(.36, .62, texture(wave, p.xz.sub(weather.u.blow.xz.mul(.2)).div(61)).level(0).b), w = surface(p.xz, vel, far, W.xy.length().mul(.13).mul(slick.mul(.8).add(.2)).add(.006)).toVar(), sp = length(vel), s = w.xy.toVar(), broken = f.z.mul(1.15).toVar(); s.mulAssign(broken.mul(2.2).add(1)).mulAssign(smoothstep(0, .35, deep)); s.mulAssign(mix(float(1), float(.22), smoothstep(16, 120, far)));
    If(flood.u.on.greaterThan(.01), () => { const q = flood.uvOf(p.xz), e = max(abs(q.x.sub(.5)), abs(q.y.sub(.5))); If(e.lessThan(.49), () => { const k = 1 / flood.cells, at = (x, y) => flood.out.sample(q.add(vec2(x * k, y * k))).level(0).x, c = flood.out.sample(q).level(0), m = smoothstep(.49, .42, e).mul(flood.u.on).mul(smoothstep(.05, .22, deep)); s.addAssign(vec2(at(1, 0).sub(at(-1, 0)), at(0, 1).sub(at(0, -1))).div(2 * flood.spread / flood.cells).mul(m).clamp(-.9, .9)); broken.addAssign(c.z.mul(m)); }); });
    const nn = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(), cosv = max(dot(d.negate(), nn), 0), r = reflect(d, nn).toVar(); r.y.assign(max(r.y, .012));
    // --- what the surface shows ---------------------------------------------------------------
    const skyward = sky.at(r).mul(mix(vec3(.40, .57, .82), vec3(.64, .80, .97), smoothstep(.0, .5, r.y))).toVar(), refl = skyward.toVar();
    If(mirror.on.lessThan(.99), () => {      // from far away: a short march over the height map is enough
      const over = float(-1).toVar(), at = float(60).toVar(); Loop(10, ({ i }) => { const t = float(i).add(.6).pow(1.8).mul(1.5), q = p.add(r.mul(t)), o = texture(ground.heightTex, ground.mapUV(q.xz)).level(0).r.add(5).sub(q.y).div(t.mul(.05).add(2)); If(o.greaterThan(over), () => { over.assign(o); at.assign(t); }); If(o.greaterThan(1), () => { Break(); }); });
      const lands = mix(vec3(.10, .07, .075), sky.colour(p.add(r.mul(400))), float(1).sub(exp(at.add(far).mul(-.004)))); refl.assign(mix(skyward, lands, smoothstep(-.2, 1, over).mul(.85)));
    });
    If(mirror.on.greaterThan(.01), () => { const q = p.add(vec3(s.x, 0, s.y).mul(min(far.mul(.15).add(.35), 4))), c = mirror.mat.mul(vec4(q.x, LEVEL, q.z, 1)), n = c.xy.div(c.w), e = vec2(n.x.mul(.5).add(.5), n.y.mul(-.5).add(.5)), t = mirror.map.sample(clamp(e, vec2(.002), vec2(.998))).level(0); refl.assign(mix(refl, mix(skyward, t.rgb.div(max(t.a, .001)).mul(vec3(.56, .76, .98)), smoothstep(.05, .9, t.a)), mirror.on)); });
    const fres = float(.022).add(float(.978).mul(float(1).sub(cosv).pow(5))).toVar();
    // --- light on it --------------------------------------------------------------------------
    const E = light.airAt(p, float(.5)), base = light.sunBaked(p, float(.4)), sun = light.sunAt(p, float(1), float(1.5), base).toVar(), soft = E.up.toVar(), h = normalize(light.u.sunDir.sub(d)), nh = dot(nn, h).max(0), lobe = a2 => { const k = nh.mul(nh).mul(a2.sub(1)).add(1); return a2.div(k.mul(k)).mul(.022); }, a2 = lost.mul(.55).add(.010).add(broken.mul(.05)), spark = lobe(a2.mul(.35)).mul(smoothstep(.52, .66, w.w)).mul(1.5), glint = lobe(a2).mul(.42).add(spark).min(3.2).mul(sun).mul(u.glint);
    const seen = float(1).sub(exp(deep.mul(-3.4).div(max(cosv, .25)))), body = mix(u.body, u.dark, smoothstep(.15, 1.3, deep)).mul(soft.add(light.u.sun.mul(sun).mul(.35)));
    const col = mix(body, refl, fres).add(light.u.sun.mul(glint)).toVar(), alpha = max(max(seen, fres), glint.min(1)).mul(smoothstep(0, .045, deep)).toVar();
    // --- white water --------------------------------------------------------------------------
    const lace = smoothstep(.50, .20, abs(w.z.sub(.5)).mul(2.0).add(abs(w.w.sub(.5)).mul(1.1)).add(float(1).sub(broken).mul(.52))), froth = lace.mul(smoothstep(.10, .55, broken)).mul(smoothstep(60, 20, far).mul(.5).add(.5)).toVar();
    const white = vec3(.80, .83, .86).mul(soft.mul(1.05).add(light.u.sun.mul(sun).mul(.62))); col.assign(mix(col, white, froth)); alpha.assign(max(alpha, froth));
    // --- ice at the banks: wide where the stream is slack, cut away where it is fast --------------
    const big = texture(wave, p.xz.div(23)).level(0).toVar(), fin = texture(wave, p.xz.div(4.1)).level(far.div(12).max(1).log2()).toVar(), shelf = big.z.sub(.5).mul(3.2).add(.95).add(fin.z.sub(.5).mul(.55)).mul(smoothstep(1.0, .30, sp)).mul(u.ice), e = shelf.sub(bank).toVar(), cold = ground.change.at(p.xz).b.mul(2.3).add(fin.z.sub(.5).mul(.5)).sub(1.05).toVar(); e.assign(max(e, min(cold, fin.w.mul(.22).add(.12))));      // metres from the ice's edge, inward
    const icy = smoothstep(-.02, .03, e).mul(smoothstep(-.4, .1, bank.add(.4))).toVar();
    If(icy.greaterThan(.002), () => {
      const cover = smoothstep(.16, .62, e.add(fin.w.sub(.5).mul(.9))), crack = smoothstep(.035, .0, abs(fin.z.sub(.52))).mul(float(1).sub(cover)), rim = smoothstep(.14, .0, e), n2 = normalize(vec3(fin.x.sub(.5).mul(-.35), 1, fin.y.sub(.5).mul(-.35))), nl = max(dot(n2, light.u.sunDir), 0);
      const clear = mix(vec3(.10, .15, .18), vec3(.42, .50, .56), smoothstep(.0, .5, e).mul(.55).add(crack.mul(.5)).add(rim.mul(.6))), al = mix(clear, vec3(.80, .83, .89), cover), lit = al.mul(soft.mul(.95).add(light.u.sun.mul(sun).mul(nl))).add(refl.mul(fres.mul(1.6).add(.03)).mul(float(1).sub(cover)));
      col.assign(mix(col, lit, icy)); alpha.assign(max(alpha, icy.mul(mix(float(.80), float(1), max(cover, rim)))));
    }).Else(() => { col.mulAssign(mix(float(1), float(.42), smoothstep(-.34, -.01, e).mul(smoothstep(0, .3, bank)))); });      // the dark slot under the edge of the ice
    return vec4(mix(col, sky.colour(p), sky.amount(p)), alpha);
  })();
  const river = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2, 24, 24).rotateX(-Math.PI / 2), m); river.frustumCulled = false; river.renderOrder = 80; river.matrixAutoUpdate = false; scene.add(river); out.river = river; out.surface = surface; out.flowUV = flowUV;

  // --- water where it does not belong: waves that stand above the river, floods, puddles, and the dark slush they leave ---------
  { const K = 128, e = new THREE.PlaneGeometry(1, 1, K, K).rotateX(-Math.PI / 2).translate(.5, 0, .5), sheet = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), a = positionGeometry.xz, xz = flood.u.corner.add(a.mul(flood.spread)), st = flood.out.sample(a).level(0), land = texture(ground.heightTex, ground.mapUV(xz)).level(0).r, pos = vec3(xz.x, max(land, LEVEL).add(st.x).add(.035), xz.y), q = varying(pos), t = varying(a);
    sheet.positionNode = pos; sheet.colorNode = Fn(() => {
      const c0 = flood.out.sample(t).level(0).toVar(), k = 1 / flood.cells, cell = flood.spread / flood.cells, at = (x, y) => flood.out.sample(t.add(vec2(x * k, y * k))).level(0).x.add(max(texture(ground.heightTex, ground.mapUV(q.xz.add(vec2(x, y).mul(cell)))).level(0).r, LEVEL)), bed = texture(ground.heightTex, ground.mapUV(q.xz)).level(0).r, high = max(bed, LEVEL).add(c0.x).sub(LEVEL), c = vec4(c0.x.add(max(float(LEVEL).sub(bed), 0)), c0.yzw).toVar(), river = smoothstep(0, .05, float(LEVEL).sub(bed)), eye = q.sub(cameraPosition), far = eye.length(), d = eye.div(far), rim = smoothstep(.497, .47, max(abs(t.x.sub(.5)), abs(t.y.sub(.5))));
      const w = surface(q.xz, vec2(.5, .3), far, c.w.mul(.10).add(.03)), slope = vec2(at(1, 0).sub(at(-1, 0)), at(0, 1).sub(at(0, -1))).div(2 * cell).clamp(-1.4, 1.4).add(w.xy.mul(c.w.mul(.5).add(.5))), n = normalize(vec3(slope.x.negate(), 1, slope.y.negate())), cosv = max(dot(d.negate(), n), 0), r = reflect(d, n).toVar(); r.y.assign(max(r.y, .012));
      const fres = float(.022).add(float(.978).mul(float(1).sub(cosv).pow(5))), E = light.airAt(q, float(.4)), sun = light.sunAt(q, float(1), float(1.5), light.sunBaked(q, float(.4))).toVar(), refl = sky.at(r).mul(vec3(.62, .76, .92)), h = normalize(light.u.sunDir.sub(d)), nh = max(dot(n, h), 0), v = nh.mul(nh).mul(.02 - 1).add(1), glint = float(.02).div(v.mul(v)).mul(.022).min(6).mul(sun), seen = float(1).sub(exp(c.x.mul(-4.2)));
      const body = mix(u.body.mul(2.6), u.dark, smoothstep(.15, 1.2, c.x)).mul(E.up.add(light.u.sun.mul(sun).mul(.35))), white = vec3(.80, .83, .86).mul(E.up.mul(1.05).add(light.u.sun.mul(sun).mul(.62))), lace = smoothstep(.52, .16, abs(w.z.sub(.5)).mul(1.8).add(abs(w.w.sub(.5)).mul(1.2)).add(float(1).sub(c.z).mul(.45))).mul(smoothstep(.04, .5, c.z));
      const edge = smoothstep(.0, .02, c.x), col = mix(mix(body, refl, fres).add(light.u.sun.mul(glint)), white, lace), al = max(max(seen, fres), lace).mul(edge), slush = c.y.mul(float(1).sub(edge)).mul(float(1).sub(river)).mul(.62).mul(w.w.sub(.5).mul(.7).add(.9)).clamp(0, 1), wetCol = mix(vec3(.17, .21, .26).mul(E.up.add(light.u.sun.mul(sun).mul(.5))), refl, fres.mul(1.4).add(.05).min(1));
      const A = mix(al, al.mul(smoothstep(.012, .07, high)), river), total = max(A, slush); return vec4(mix(mix(wetCol, col, A.div(max(total, .001)).min(1)), sky.colour(q), sky.amount(q)), total.mul(rim).mul(flood.u.on)); })();
    const o = out.sheet = new THREE.Mesh(e, sheet); o.frustumCulled = false; o.renderOrder = 81; o.matrixAutoUpdate = false; o.visible = false; scene.add(o); }
  /** What moves the water by itself: him, wading. */
  out.update = (dt, x, z, s) => { const vx = s.vx, vz = s.vz, h = ground.height(s.x, s.z), wet = LEVEL - h; if (wet > .03 && len(vx, vz) > .15) flood.stir(s.x + vx * .12, s.z + vz * .12, .55, vx * 16, vz * 16); flood.update(dt, x, z); out.sheet.visible = flood.awake; };
  return out;
}
