// The camera's film: small sharp frames, each nudged by part of a pixel and gathered over time into a full-size picture,
// then sun shafts through the haze, a soft glow, a filmic curve and the paintings' palette.
import * as THREE from 'three/webgpu';
import { Fn, step, vec2, vec3, vec4, float, ivec2, uv, texture, mix, min, max, exp, clamp, dot, smoothstep, normalize, getViewPosition, getScreenPosition, interleavedGradientNoise, screenCoordinate, screenUV, Loop, If, sqrt, select, abs, sin, cos, cross, length, luminance } from 'three/tsl';
import { uniform, uniformArray } from './shared.js';
import { SLOTS } from './world/gusts.js';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export function createFilm(g, scene, camera, sky, light, ground, gusts, weather) {
  const R = g.renderer; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;
  const small = g.gpu && R.backend.device.features.has('rg11b10ufloat-renderable');
  const rt = (depth, type = THREE.HalfFloatType, format = THREE.RGBAFormat) => { const t = new THREE.RenderTarget(4, 4, { type, format, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); if (depth) { t.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); } return t; };
  const shot = rt(true); if (small) shot.texture.internalFormat = 'rg11b10ufloat'; const rays = rt(false), fogs = rt(false), nook = rt(false, THREE.HalfFloatType, THREE.RGFormat), past = [rt(false), rt(false)];
  const u = {
    exposure: uniform(1 / .19), nook: uniform(.30), halo: uniform(new THREE.Vector2(.40, .0016)), shafts: uniform(.0005), bloom: uniform(.07), dazzle: uniform(1), contrast: uniform(1.2), sat: uniform(1.18), vignette: uniform(.20), sharpen: uniform(.45), hold: uniform(1),
    shadow: uniform(new THREE.Vector3(.190, .172, .236)), light: uniform(new THREE.Vector3(1.0, .99, .97)),
    size: uniform(new THREE.Vector2(4, 4)), out: uniform(new THREE.Vector2(4, 4)), jitter: uniform(new THREE.Vector2()), invProj: uniform(new THREE.Matrix4()), proj: uniform(new THREE.Matrix4()), world: uniform(new THREE.Matrix4()), prevView: uniform(new THREE.Matrix4()), prevProj: uniform(new THREE.Matrix4()), view: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), fresh: uniform(1), mistLight: uniform(1), ring: uniform(new THREE.Vector2(.10, 9)), beam: uniform(new THREE.Vector3(1, .82, .64)), mistTint: uniform(new THREE.Vector3(.92, .95, 1.03)), young: uniform(1), man: uniform(new THREE.Vector4(0, -1e4, 0, .1)), manWas: uniform(new THREE.Matrix4()), folk: uniformArray([0, 1, 2].map(() => new THREE.Vector4(0, -1e4, 0, .1)), 'vec4'), folkWent: uniformArray([0, 1, 2].map(() => new THREE.Vector4()), 'vec4'), crowd: uniform(0), area: uniform(new THREE.Vector4(0, 0, 0, 1)), areaK: uniform(0), areaDay: uniform(4), lens: uniform(new THREE.Vector4()), lensAt: uniform(new THREE.Vector4(1, 0, 1, 0)), hurt: uniform(0), flash: uniform(0), puffs: uniformArray([0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)), 'vec4'), puffOn: uniform(0), blink: uniform(0), still: uniform(0), fold: uniform(new THREE.Vector4(.5, .5, .5, 0)),
  };
  const colour = texture(shot.texture), depth = texture(shot.depthTexture), beam = texture(rays.texture), fog = texture(fogs.texture), dim = texture(nook.texture), old = texture(past[0].texture), done = texture(past[1].texture);
  const pass = node => { const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fragmentNode = node; return new THREE.QuadMesh(m); };

  // --- mist: how much of it lies between the eye and four distances, whatever stands in the way. Read back with the true distance of
  // each pixel, so its edges stay sharp although the march itself is small --------------------------------
  const REACH = [7, 22, 60, 170], thick = Fn(([q]) => {
    const land = texture(ground.heightTex, ground.mapUV(q.xz)).level(0), h = q.y.sub(max(land.r, .06)).toVar(), W = weather.u, b = q.xz.sub(W.blow.xz.mul(1.6)), n = texture(weather.tex, b.div(74).add(q.y.mul(.013))).level(0).g.mul(.62).add(texture(weather.tex, b.div(23).add(vec2(W.blow.x.mul(.02), q.y.mul(.045)))).level(0).g.mul(.38));
    const m = W.mist, lie = exp(max(h, 0).div(m.mul(3.4).add(.9)).negate()), deep = exp(max(q.y, 0).div(W.top).negate()), patchy = smoothstep(mix(float(.52), float(.18), m), mix(float(.80), float(.62), m), n), steam = exp(max(h, 0).mul(-.9)).mul(smoothstep(7, -2, land.g)).mul(.045);
    const torn = select(gusts.on.greaterThan(.5), exp(gusts.felt(q).length().mul(-.9)), float(1));
    const bank = float(0).toVar(); If(u.puffOn.greaterThan(.5), () => { for (let i = 0; i < 4; i++) { const o = u.puffs.element(i); bank.addAssign(smoothstep(o.z, o.z.mul(.55), length(q.xz.sub(o.xy)).add(n.sub(.5).mul(o.z).mul(.5))).mul(o.w)); } bank.mulAssign(exp(max(h, 0).mul(-.42)).mul(n.mul(1.3).add(.35))); });      // mist he has called up
    return m.mul(m).mul(m).mul(m.mul(m).mul(m).mul(m).mul(.17).add(.115)).mul(lie.mul(.55).add(deep.mul(.45)).add(m.mul(.18))).mul(patchy).add(steam.mul(patchy.mul(.8).add(.2)).mul(m.mul(.8).add(.45))).add(bank).mul(torn).mul(smoothstep(-.6, .1, h));
  });

  // --- sun shafts: a march through the haze, asking at each step whether the sun gets there ------------
  const STEPS = 12;
  const shaftPass = pass(Fn(() => {
    const p = uv(), d = depth.sample(p).r, w = u.world.mul(vec4(getViewPosition(p, d, u.invProj), 1)).xyz, ray = w.sub(u.eye), far = ray.length(), len = min(far, 190), dir = normalize(ray), q = light.noise(), sum = float(0).toVar();
    Loop(STEPS, ({ i }) => {
      const a = float(i).add(q).div(STEPS), t = a.mul(a).mul(len), dt = a.mul(2).mul(len).div(STEPS), at = u.eye.add(dir.mul(t)).toVar(), c = light.u.shadowMat.mul(vec4(at, 1)).xyz.toVar(), e = max(abs(c.x.sub(.5)), abs(c.y.sub(.5))), s = float(0).toVar();
      If(e.lessThan(.49), () => { s.assign(light.look(c)); }).Else(() => { s.assign(light.sunBaked(at, max(at.y.sub(texture(ground.heightTex, ground.mapUV(at.xz)).level(0).r), 0))); });
      sum.addAssign(s.mul(dt).mul(exp(max(at.y, 0).mul(-.018))));
    });
    const haze = light.lamps.glow(u.eye, dir, len, light.noise(), at => thick(at).mul(u.halo.x).add(u.halo.y)).toVar();       // however strong a light is, the mist round it never becomes a wall
    const k = max(dot(dir, light.u.sunDir), 0), phase = k.pow(6).mul(1.6).add(k.pow(2).mul(.35)).add(.05); return vec4(u.beam.mul(sum.mul(phase).mul(u.shafts).mul(select(far.greaterThan(9000), float(.08), float(1)))).add(haze.div(dot(haze, vec3(.3, .59, .11)).mul(6).add(1))), 1);
  })());

  const fogPass = pass(Fn(() => {
    const p = uv(), far = u.world.mul(vec4(getViewPosition(p, float(.5), u.invProj), 1)).xyz.sub(u.eye), dir = normalize(far), q = light.noise(), sum = float(0).toVar(), at = [];
    for (let k = 0; k < 4; k++) { const a = k ? REACH[k - 1] : .6, l = (REACH[k] - a) / 4; for (let i = 0; i < 4; i++) sum.addAssign(thick(u.eye.add(dir.mul(q.add(i).mul(l).add(a)))).mul(l)); at.push(sum.toVar()); } return vec4(at[0], at[1], at[2], at[3]);
  })());
  /** Mist in front of something at distance d on the screen point p: x = how much still comes through. */
  const through = Fn(([p, d]) => { const f = fog.sample(p).level(0), t = float(0).toVar(), a = [0, f.x, f.y, f.z, f.w], D = [.6, ...REACH]; t.assign(f.w.add(min(max(d.sub(170), 0), 260).mul(max(f.w.sub(f.z), 0).div(110)))); for (let k = 3; k >= 0; k--) t.assign(select(d.lessThan(D[k + 1]), mix(a[k] || float(0), a[k + 1], d.sub(D[k]).div(D[k + 1] - D[k]).clamp(0, 1)), t)); return exp(t.negate()); });

  // --- the soft dark in corners, under eaves and where things touch the snow: eight looks at the depth round each point, turned every frame -----
  const nookPass = pass(Fn(() => {
    const at = uv().mul(u.size).floor().toVar(), top = u.size.sub(1), V = o => { const q = clamp(at.add(o), vec2(0), top).toVar(); return getViewPosition(q.add(.5).div(u.size), depth.load(ivec2(q)).r, u.invProj); }, c = V(vec2(0)).toVar(), far = c.z.negate().toVar(), out = float(1).toVar();
    If(far.lessThan(90), () => {
      const l = V(vec2(-1, 0)).toVar(), r = V(vec2(1, 0)).toVar(), a = V(vec2(0, -1)).toVar(), b = V(vec2(0, 1)).toVar(), dx = select(abs(l.z.sub(c.z)).lessThan(abs(r.z.sub(c.z))), c.sub(l), r.sub(c)), dy = select(abs(a.z.sub(c.z)).lessThan(abs(b.z.sub(c.z))), c.sub(a), b.sub(c)), n = normalize(cross(dy, dx)).toVar(); n.mulAssign(select(dot(n, c).greaterThan(0), float(-1), float(1)));
      const R = float(.9).add(far.mul(.03)).toVar(), wide = min(R.mul(u.proj.element(1).y).mul(u.size.y).mul(.5).div(far), u.size.y.mul(.16)), q = light.noise().toVar(), sum = float(0).toVar();
      for (let i = 0; i < 8; i++) { const t = float(i * 2.39996).add(q.mul(6.2832)), e = float(i).add(q).add(.35).div(8.4), v = V(vec2(cos(t), sin(t)).mul(e.mul(wide).add(1)).round()).sub(c).toVar(), d2 = dot(v, v); sum.addAssign(max(dot(n, v).sub(far.mul(.0025)), 0).div(sqrt(d2).add(.02)).mul(max(float(1).sub(d2.div(R.mul(R))), 0))); }
      out.assign(mix(float(1).sub(sum.mul(u.nook)).clamp(.12, 1), float(1), smoothstep(45, 90, far)));
    }); return vec4(out, far, 0, 1);
  })());

  // --- gathering over time ----------------------------------------------------------------------------
  const weigh = c => c.div(max(c.r, max(c.g, c.b)).add(1)), unweigh = c => c.div(max(float(1).sub(max(c.r, max(c.g, c.b))), .002));
  const gather = pass(Fn(() => {
    const p = uv(), at = p.mul(u.size), tapF = at.sub(vec2(.5).add(u.jitter)).round().toVar(), top = u.size.sub(1), veil = vec4(0, 0, 0, 1).toVar(), hour = vec4(1, 1, 1, 0).toVar(), dome = vec3(0).toVar(), load = o => colour.load(ivec2(clamp(tapF.add(o), vec2(0), top))).rgb.mul(hour.xyz).mul(veil.w).add(veil.xyz).mul(hour.w.oneMinus()).add(dome);
    let near = float(2).toVar(); const nearAt = tapF.toVar(); for (const o of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = clamp(tapF.add(vec2(...o)), vec2(0), top).toVar(), z = depth.load(ivec2(q)).r.toVar(); If(z.lessThan(near), () => { near.assign(z); nearAt.assign(q); }); }
    const vp = getViewPosition(nearAt.add(.5).div(u.size), near, u.invProj).toVar(), w = u.world.mul(vec4(vp, 1)).toVar(), his = w.y.greaterThan(u.man.y).and(w.y.lessThan(u.man.y.add(2.4))).and(length(w.xz.sub(u.man.xz)).lessThan(u.man.w)).and(near.lessThan(1)).toVar(); If(his, () => { If(w.y.greaterThan(texture(ground.heightTex, ground.mapUV(w.xz)).level(0).r.add(length(w.xz.sub(u.man.xz)).mul(.08).add(.05))), () => { w.assign(u.manWas.mul(w)); }).Else(() => { his.assign(false); }); });      // what belongs to him is looked up where he stood a moment ago
    const kept = select(his, u.man.w.sub(.9).mul(-2.86).add(1).clamp(0, 1), float(1)).toVar(); If(u.crowd.greaterThan(.5).and(his.not()).and(near.lessThan(1)), () => { for (let i = 0; i < 3; i++) { const a = u.folk.element(i), v = u.folkWent.element(i); If(length(w.xz.sub(a.xz)).lessThan(a.w).and(w.y.lessThan(a.y.add(2.3))).and(w.y.greaterThan(a.y.sub(.4))), () => { If(w.y.greaterThan(texture(ground.heightTex, ground.mapUV(w.xz)).level(0).r.add(length(w.xz.sub(a.xz)).mul(.08).add(.05))), () => { w.assign(vec4(w.xyz.sub(v.xyz), 1)); kept.assign(v.w); }); }); } });      // and so are the three dead nearest to the eye
    { const e = w.xyz.sub(u.eye).toVar(), l = length(e).toVar(), T = through(p, l).toVar(), dir = e.div(l), c = sky.soft(dir).mul(u.mistTint).mul(u.mistLight.mul(.82).add(.10)).add(light.u.sun.mul(max(dot(dir, light.u.sunDir), 0).pow(u.ring.y).mul(u.ring.x)).mul(u.mistLight)); veil.assign(vec4(c.mul(float(1).sub(T)), T));
      // a round place where it is another hour: everything in it stands in that light, and its air is full of it
      If(u.areaK.abs().greaterThan(.004), () => { const R = u.area.w, o = w.xyz.sub(u.area.xyz), inside = smoothstep(1, .86, length(o).div(R)).toVar(), day = step(0, u.areaK), k = u.areaK.abs(), gain = mix(vec3(.050, .062, .098), vec3(1.10, 1, .82).mul(u.areaDay), day), s = u.eye.sub(u.area.xyz).toVar(), b = dot(s, dir).toVar(), q = b.mul(b).sub(dot(s, s)).add(R.mul(R)).toVar(), root = sqrt(max(q, 0)), t0 = max(b.negate().sub(root), 0), t1 = min(b.negate().add(root), l), run = max(t1.sub(t0), 0).toVar(), thick2 = float(1).sub(exp(run.div(R).mul(mix(float(-.85), float(-.20), day)))).mul(k), skin = smoothstep(.10, 0, abs(length(o).div(R).sub(.97))).mul(k);
        hour.xyz.assign(mix(vec3(1), gain, inside.mul(k))); hour.w.assign(thick2); dome.assign(mix(vec3(.006, .008, .016), vec3(.40, .37, .31), day).mul(thick2).add(vec3(.55, .48, .34).mul(skin).mul(day).mul(.35))); }); }
    const move = getScreenPosition(vp, u.proj).sub(getScreenPosition(u.prevView.mul(w).xyz, u.prevProj)).toVar(), hist = p.sub(move).toVar();
    const sum = vec3(0).toVar(), W = float(0).toVar(), m1 = vec3(0).toVar(), m2 = vec3(0).toVar(), best = float(0).toVar();
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const o = vec2(x, y), c = weigh(load(o)).toVar(), e = at.sub(tapF.add(o).add(.5).add(u.jitter)), k = exp(dot(e, e).mul(-2.6)).toVar(); sum.addAssign(c.mul(k)); W.addAssign(k); m1.addAssign(c); m2.addAssign(c.mul(c)); if (!x && !y) best.assign(k); }
    const ray = beam.sample(clamp(tapF.add(.5).div(u.size), vec2(0), vec2(1))).rgb.toVar(), now = sum.div(W).toVar(), mean = m1.div(9), dev = sqrt(max(m2.div(9).sub(mean.mul(mean)), 0)), speed = move.mul(u.size).length();
    // half as fine as the picture, so each pixel takes the dark of those neighbours that lie as far away as itself
    const lz = vp.z.negate(), g2 = tapF.sub(1).div(2), g0 = g2.floor().toVar(), gf = g2.sub(g0).toVar(), half = u.size.div(2).floor().sub(1), dark = vec2(0).toVar(); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = dim.load(ivec2(clamp(g0.add(vec2(x, y)), vec2(0), half))).rg.toVar(), k = (x ? gf.x : float(1).sub(gf.x)).mul(y ? gf.y : float(1).sub(gf.y)).add(.02).div(abs(s.y.sub(lz)).div(lz).mul(60).add(.05)); dark.addAssign(vec2(s.x.mul(k), k)); }
    const shade = mix(float(1), dark.x.div(dark.y), veil.w).toVar();
    const still = float(1).sub(smoothstep(.02, .6, speed)).mul(u.hold).mul(kept), spread = dev.mul(mix(float(1.1), float(2.4), still)).add(.004), add = v => weigh(unweigh(v.max(0)).mul(shade).add(ray)), h0 = old.sample(hist).rgb, h = clamp(h0, add(min(mean.sub(spread), now)), add(max(mean.add(spread), now)));
    const seen = hist.x.greaterThan(0).and(hist.y.greaterThan(0)).and(hist.x.lessThan(1)).and(hist.y.lessThan(1)).and(u.fresh.lessThan(.5)), a = select(seen, max(mix(float(.10), float(.035), still).add(best.mul(mix(float(.12), float(.05), still))), u.young), float(1));      // the first frames after a cut count equally, so no single noisy one lingers
    return vec4(mix(h, add(now), a), 1);
  })());

  // --- developing: glow, exposure, filmic curve, the paintings' darks and lights -------------------------
  // the glow: what is bright, shrunk four times and spread again. Its size does not follow the picture's, so it never pumps when the picture grows or shrinks
  const shine = [0, 1, 2, 3, 4].map(() => { const t = rt(false); if (small) t.texture.internalFormat = 'rg11b10ufloat'; return t; }), shineT = shine.map(t => texture(t.texture)), texel = [0, 1, 2, 3].map(() => uniform(new THREE.Vector2())), around4 = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const brightPass = pass(Fn(() => { const p = uv(), sum = vec3(0).toVar(), W = float(0).toVar(); for (const [x, y] of around4) { const c = min(colour.sample(p.add(texel[0].mul(vec2(x * .25, y * .25)))).level(0).rgb, 14).toVar(), l = dot(c, vec3(.3, .59, .11)).toVar(), k = float(1).div(l.add(1)); sum.addAssign(c.mul(smoothstep(.55, 1.5, l)).mul(k)); W.addAssign(k); } return vec4(sum.div(W), 1); })());
  const lessPass = [0, 1, 2].map(i => pass(Fn(() => { const p = uv(), t = shineT[i], d = texel[i], sum = t.sample(p).level(0).rgb.mul(.2).toVar(); for (const [x, y] of around4) sum.addAssign(t.sample(p.add(d.mul(vec2(x * 1.1, y * 1.1)))).level(0).rgb.mul(.2)); return vec4(sum, 1); })()));
  const spreadPass = pass(Fn(() => { const p = uv(), sum = shineT[0].sample(p).level(0).rgb.mul(.42).toVar(); [[1, .34], [2, .42], [3, .50]].forEach(([i, k]) => { const d = texel[i]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum.addAssign(shineT[i].sample(p.add(d.mul(vec2(x * 1.15, y * 1.15)))).level(0).rgb.mul(k * (x ? 1 : 2) * (y ? 1 : 2) / 16)); }); return vec4(sum, 1); })());
  const glow = { rgb: shineT[4].sample(uv()).rgb };
  const shineAll = () => { R.setRenderTarget(shine[0]); brightPass.render(R); lessPass.forEach((m, i) => { R.setRenderTarget(shine[i + 1]); m.render(R); }); R.setRenderTarget(shine[4]); spreadPass.render(R); };
  const develop = pass(Fn(() => {
    const p = uv().toVar(), px = vec2(1).div(u.out);
    If(gusts.on.greaterThan(.5), () => { // pressed air bends the light: a ripple runs over the ground with the front of each blast
      const w = u.world.mul(vec4(getViewPosition(p, min(depth.sample(p).r, .99999), u.invProj), 1)).xyz.toVar(), bend = vec2(0).toVar();
      for (let i = 0; i < SLOTS; i++) { const f = gusts.from.element(i), n = gusts.now.element(i), c = gusts.clock.element(i), d = w.xz.sub(f.xy), far = max(length(d), .05), to = mix(f.zw, d.div(far), c.w), a = mix(dot(d, f.zw), far, c.w), b = abs(d.x.mul(f.w).sub(d.y.mul(f.z))).mul(c.w.oneMinus()), wide = n.z.add(max(a, 0).mul(.42)), x = a.sub(n.x).add(b.div(wide).pow(2).mul(1.6)), band = smoothstep(1.5, 0, abs(x.add(.6))).mul(smoothstep(wide, wide.mul(.5), b)).mul(smoothstep(.1, .8, a)).mul(smoothstep(1.5, .15, c.x)), v = u.view.mul(vec4(to.x, .55, to.y, 0)).xy; bend.addAssign(vec2(v.x, v.y.negate()).mul(sin(x.mul(4.2)).mul(band).mul(n.y).mul(.0052))); }
      p.addAssign(bend.div(max(length(w.sub(u.eye)).mul(.16), 1)));
    });
    // round a great weight light runs in curves: what lies behind is drawn out into a ring, and nothing comes back from the middle
    const black = float(0).toVar(), fire = vec3(0).toVar(); If(u.lens.w.greaterThan(.001), () => { const d = p.sub(u.lens.xy).mul(vec2(u.lensAt.z, 1)).toVar(), r = length(d).toVar(), R = u.lens.z.toVar(), far = getViewPosition(p, min(depth.sample(p).r, .99999), u.invProj).z.negate(), behind = smoothstep(u.lensAt.x.sub(.6), u.lensAt.x.add(.4), far).toVar(), x = r.div(R).toVar();
      If(x.lessThan(14), () => { const pull = mix(R.mul(smoothstep(3.2, 0, x)).mul(x.min(1)).mul(.9), R.mul(R).div(max(r, R.mul(.5))).mul(2.1), u.lensAt.y).mul(u.lens.w).mul(smoothstep(14, 5, x)).mul(behind); p.subAssign(d.div(max(r, 1e-4)).mul(pull).div(vec2(u.lensAt.z, 1)));
        const a = d.y.div(R), b = d.x.div(R), tilt = vec2(b, a.mul(3.4).add(b.mul(.5))), q = length(tilt), turn = sin(q.mul(5).sub(u.lensAt.w.mul(9)).add(b.div(q.add(.1)).mul(3))).mul(.35).add(sin(q.mul(11).add(u.lensAt.w.mul(13)).add(a.mul(7))).mul(.2)).add(.55), disc = smoothstep(1.1, 1.6, q).mul(smoothstep(4.4, 1.7, q)).mul(turn).mul(max(step(0, a.add(b.mul(.15))), smoothstep(.95, 1.1, x))); black.assign(smoothstep(1.06, .93, x).mul(behind).mul(u.lensAt.y)); fire.assign(vec3(1.7, 1.25, 3.0).mul(smoothstep(.22, 0, abs(x.sub(1.10))).mul(1.3).add(disc.mul(1.1))).mul(behind).mul(u.lensAt.y)); }); });
    // stretched ground: what lies there is drawn smaller and further off
    If(u.fold.w.greaterThan(.004), () => { const d = p.sub(u.fold.xy).mul(vec2(u.out.x.div(u.out.y), 1)).toVar(), x = length(d).div(u.fold.z).toVar(), k = smoothstep(1, .15, x).mul(u.fold.w).toVar(); const go = d.mul(k).div(vec2(u.out.x.div(u.out.y), 1)).toVar(), room = min(p, p.oneMinus()).max(.0001); p.addAssign(go.mul(room).div(room.add(go.abs()))); });
    const s = o => done.sample(p.add(px.mul(vec2(...o)))).rgb, c = s([0, 0]).toVar(), a = s([0, 1]), b = s([0, -1]), l = s([1, 0]), r = s([-1, 0]), lo = min(c, min(min(a, b), min(l, r))), hi = max(c, max(max(a, b), max(l, r)));
    c.assign(clamp(c.add(c.sub(a.add(b).add(l).add(r).mul(.25)).mul(u.sharpen)), lo, hi)); const v = unweigh(c).mul(black.oneMinus()).add(glow.rgb.mul(u.bloom).mul(u.dazzle).mul(black.mul(.9).oneMinus())).add(fire.mul(black.oneMinus().max(.4)));
    const x = max(v.mul(u.exposure).mul(vec3(1.15, 1.35, 1.9).mul(u.blink).add(1)), 1e-5).pow(u.contrast), t = x.div(x.add(1)).toVar(), g0 = dot(t, vec3(.3, .59, .11)); t.assign(clamp(mix(vec3(g0), t, u.sat.mul(u.hurt.mul(-.82).add(1)).mul(u.still.mul(-.72).add(1))), 0, 1));     // a film curve that can be run backwards: the sky's colours are set from the paintings through it (tools/film.py)
    const film = mix(u.shadow, u.light, t).toVar();                                                                     // darks end in lavender, lights in cream
    const q = p.sub(.5), rim = dot(q, q); film.mulAssign(float(1).sub(rim.mul(u.vignette.add(u.still.mul(.75))))); film.mulAssign(mix(vec3(1), vec3(.90, .98, 1.06), u.still)); film.mulAssign(mix(vec3(1), vec3(.22, .10, .10), smoothstep(.04, .42, rim.add(u.flash.mul(.05))).mul(max(u.hurt.mul(.92), u.flash.mul(.75))))); return vec4(film.add(interleavedGradientNoise(screenCoordinate.xy).sub(.5).div(255)), 1);
  })());

  // small moving things are drawn sharp, straight onto the finished picture; they look up what stands in front of them
  const overlay = new THREE.Scene(), here = Fn(() => depth.sample(screenUV).r), film = v => { const x = max(v.mul(u.exposure), 1e-5).pow(u.contrast), t = x.div(x.add(1)), g0 = dot(t, vec3(.3, .59, .11)); return mix(u.shadow, u.light, clamp(mix(vec3(g0), t, u.sat), 0, 1)); };
  const inFront = p => { const c = u.proj.mul(u.view).mul(vec4(p, 1)); return select(c.z.div(c.w).lessThan(here()), float(1), float(0)); };
  // for flakes: asked once at the middle, so a flake is seen whole or not at all
  const whole = p => { const c = u.proj.mul(u.view).mul(vec4(p, 1)).toVar(), n = c.xy.div(c.w); return select(c.z.div(c.w).lessThan(depth.sample(vec2(n.x.mul(.5).add(.5), n.y.mul(-.5).add(.5))).level(0).r), float(1), float(0)); };

  const was = new THREE.Matrix4(), inv = new THREE.Matrix4(); let n = 0, scale = .5, outScale = 1, fresh = true, w = 0, h = 0, W = 0, H = 0, age = 0; const size = new THREE.Vector2(), o = { shafts: true, fog: true };
  const resize = () => { R.getDrawingBufferSize(size); const a = Math.max(2, Math.round(size.x * scale)), b = Math.max(2, Math.round(size.y * scale)), c = Math.max(2, Math.round(size.x * outScale)), d = Math.max(2, Math.round(size.y * outScale)); if (a !== w || b !== h) { w = a; h = b; shot.setSize(w, h); rays.setSize(w >> 1, h >> 1); fogs.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); nook.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); u.size.value.set(w, h); } if (c !== W || d !== H) { W = c; H = d; past.forEach(t => t.setSize(W, H)); u.out.value.set(W, H); const gw = Math.round(200 * W / H); [200, 100, 50, 25].forEach((q, i) => { const a = Math.max(2, gw >> i); shine[i].setSize(a, q); texel[i].value.set(1 / a, 1 / q); }); shine[4].setSize(gw, 200); fresh = true; } };
  return {
    u, o, overlay, film, inFront, whole, get scale() { return scale; }, set scale(v) { scale = v; }, get outScale() { return outScale; }, set outScale(v) { outScale = v; }, get size() { return [w, h, W, H]; }, cut() { fresh = true; }, now: () => past[1 - (n & 1)], shot, past,
    /** Where he stands now; the picture's memory follows him. */
    mover(m, cut, busy = 0) { if (cut) was.copy(m); u.manWas.value.copy(was).multiply(inv.copy(m).invert()); was.copy(m); const e = m.elements; u.man.value.set(e[12], e[13] - .45, e[14], .9 + busy * .35); },
    /** The dead nearest to the eye: the picture remembers each where it was. list is sorted, nearest first. */
    others(list) { let n = 0; for (const b of list) { const f = b.fig, y = f.y ?? b.floor, was = b.shownAt ??= [f.x, b.floor + b.y, f.z]; const X = f.x - was[0], Y = b.floor + b.y - was[1], Z = f.z - was[2]; was[0] = f.x; was[1] = b.floor + b.y; was[2] = f.z; if (n < 3 && (b.eye ?? b.near) < 16) { const far = X * X + Z * Z > 4; u.folk.array[n].set(f.x, was[1], f.z, b.state === 'thrown' || b.state === 'down' ? 1.25 : .95); u.folkWent.array[n].set(far ? 0 : X, far ? 0 : Y, far ? 0 : Z, b.state === 'still' || b.state === 'notice' ? .75 : .25); n++; } } u.crowd.value = n; for (; n < 3; n++) u.folk.array[n].set(0, -1e4, 0, .1); },
    render() {
      resize(); n++; const i = n % 16 + 1, jx = halton(i, 2) - .5, jy = halton(i, 3) - .5; u.jitter.value.set(jx, jy); light.u.frame.value = n % 64; light.u.fine.value = Math.min(1, w / W); light.u.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / h; u.fresh.value = fresh ? 1 : 0; age = fresh ? 1 : age + 1; u.young.value = age < 24 ? 1 / age : 0; fresh = false;
      camera.updateMatrixWorld(true); camera.clearViewOffset(); u.prevView.value.copy(camera.userData.view ?? camera.matrixWorldInverse); u.prevProj.value.copy(camera.userData.proj ?? camera.projectionMatrix); (camera.userData.view ??= new THREE.Matrix4()).copy(camera.matrixWorldInverse); (camera.userData.proj ??= new THREE.Matrix4()).copy(camera.projectionMatrix); u.proj.value.copy(camera.projectionMatrix); u.view.value.copy(camera.matrixWorldInverse); u.world.value.copy(camera.matrixWorld); u.eye.value.copy(camera.position);
      camera.setViewOffset(w, h, jx, jy, w, h); u.invProj.value.copy(camera.projectionMatrixInverse);
      R.setRenderTarget(shot); R.render(scene, camera); camera.clearViewOffset();
      R.setRenderTarget(nook); nookPass.render(R);
      if (o.fog) { R.setRenderTarget(fogs); fogPass.render(R); } else if (o.fogWas !== o.fog) { R.setRenderTarget(fogs); R.setClearColor(0, 0); R.clear(); } o.fogWas = o.fog;
      if (o.shafts) { R.setRenderTarget(rays); shaftPass.render(R); } else if (o.was !== o.shafts) { R.setRenderTarget(rays); R.setClearColor(0, 1); R.clear(); } o.was = o.shafts;
      old.value = past[n & 1].texture; done.value = past[1 - (n & 1)].texture; R.setRenderTarget(past[1 - (n & 1)]); gather.render(R);
      shineAll(); R.setRenderTarget(null); develop.render(R); if (overlay.children.length) { R.autoClear = false; R.render(overlay, camera); R.autoClear = true; }
    },
  };
}
