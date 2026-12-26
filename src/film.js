// The camera's film. Small sharp frames, each nudged by part of a pixel, are gathered over time into a full-size picture: every point of the finished picture keeps
// what fell close to it, looked up again wherever it has moved to. Nothing in a frame is random, so a view that stands still is as still as a painting.
// Then a soft glow, a filmic curve and the paintings' palette.
import * as THREE from 'three/webgpu';
import { Fn, step, vec2, vec3, vec4, float, ivec2, uv, texture, mix, min, max, exp, clamp, dot, smoothstep, normalize, getViewPosition, getScreenPosition, interleavedGradientNoise, screenCoordinate, screenUV, Loop, If, sqrt, select, abs, sin, cos, cross, length, floor, varying, mrt, output, outputStruct, property, modelViewProjection } from 'three/tsl';
import { uniform, uniformArray, before, moved, time, sixteenth } from './shared.js';
import { SLOTS } from './world/gusts.js';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
// how far the picture is drawn together at a point of it (0..1), where there is more ground than there was
const foldedAt = u => p => { const wide = vec2(u.out.x.div(u.out.y), 1), d = p.sub(u.fold.xy).mul(wide), go = d.mul(smoothstep(1, .15, length(d).div(u.fold.z)).mul(u.fold.w)).div(wide), room = min(p, p.oneMinus()).max(.0001); return go.mul(room).div(room.add(go.abs())); };
export function createFilm(g, scene, camera, sky, light, ground, gusts, weather) {
  const R = g.renderer; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;
  const small = g.gpu && R.backend.device.features.has('rg11b10ufloat-renderable');
  // four bytes a point in place of eight, wherever a picture is read again and again: ten bits of the root of each colour
  const packed = !!g.gpu, tight = t => { t.type = THREE.UnsignedInt2101010RevType ?? THREE.UnsignedByteType; t.internalFormat = 'rgb10a2unorm'; };
  const rt = (depth, type = THREE.HalfFloatType, format = THREE.RGBAFormat) => { const t = new THREE.RenderTarget(4, 4, { type, format, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); if (depth) { t.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); } return t; };
  // the shot itself: colour, and how far whatever moves by itself has come since the last one
  const shot = new THREE.RenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); shot.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  { const [a, b] = shot.textures; a.name = 'output'; b.name = 'going'; b.format = THREE.RGFormat; if (small) a.internalFormat = 'rg11b10ufloat'; }
  // mist, smoke and water let what lies behind them keep its own way: they add nothing to it
  const going = Fn(b => vec4(moved, 0, float(b.material.transparent ? 0 : 1)))(); going.convert = () => going; const both = mrt({ output, going }); both.setBlendMode('going', new THREE.BlendMode(THREE.MaterialBlending ?? THREE.NormalBlending));
  const quarter = () => rt(false), rays = quarter(), raysT = quarter(), fogs = quarter(), fogsT = quarter(), lamps = rt(false), lampsT = rt(false), nook = rt(false, THREE.HalfFloatType, THREE.RGFormat), nookT = rt(false, THREE.HalfFloatType, THREE.RGFormat), past = [0, 1].map(() => { const t = new THREE.RenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); if (packed) tight(t.textures[1]); return t; });      // what is remembered, and what is shown of it
  const ready = new THREE.RenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); ready.textures[1].format = THREE.RGFormat; ready.textures[0].minFilter = ready.textures[0].magFilter = THREE.LinearFilter; if (packed) tight(ready.textures[0]);
  const span = new THREE.RenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const u = {
    exposure: uniform(1 / .19), nook: uniform(.30), halo: uniform(new THREE.Vector2(.40, .0016)), shafts: uniform(.0005), bloom: uniform(.07), dazzle: uniform(1), contrast: uniform(1.2), deep: uniform(1.6), sat: uniform(1.18), vignette: uniform(.20), sharpen: uniform(.42), pull: uniform(.28), keep: uniform(new THREE.Vector4(176, 16, 3, 1.25)),
    shadow: uniform(new THREE.Vector3(.190, .172, .236)), light: uniform(new THREE.Vector3(1.0, .99, .97)),
    size: uniform(new THREE.Vector2(4, 4)), out: uniform(new THREE.Vector2(4, 4)), jitter: uniform(new THREE.Vector2()), invProj: uniform(new THREE.Matrix4()), proj: uniform(new THREE.Matrix4()), world: uniform(new THREE.Matrix4()), prevView: uniform(new THREE.Matrix4()), prevProj: uniform(new THREE.Matrix4()), view: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), fresh: uniform(1), mistLight: uniform(1), ring: uniform(new THREE.Vector2(.10, 9)), beam: uniform(new THREE.Vector3(1, .82, .64)), mistTint: uniform(new THREE.Vector3(.92, .95, 1.03)), quarter: uniform(new THREE.Vector2()), sizeQ: uniform(new THREE.Vector2()), glows: uniform(0), area: uniform(new THREE.Vector4(0, 0, 0, 1)), areaK: uniform(0), areaDay: uniform(4), lens: uniform(new THREE.Vector4()), lensAt: uniform(new THREE.Vector4(1, 0, 1, 0)), hurt: uniform(0), flash: uniform(0), puffs: uniformArray([0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)), 'vec4'), puffOn: uniform(0), blink: uniform(0), still: uniform(0), fold: uniform(new THREE.Vector4(.5, .5, .5, 0)),
  };
  const folded = foldedAt(u);
  // sunlit snow lies high on the curve, where everything is pressed together: here it is drawn apart again, so that a drift has a light side and a dark one
  const curve = t => { const a = t.mul(t), b = a.mul(a); return t.sub(b.mul(b).mul(t.oneMinus()).mul(u.deep)); };
  const colour = texture(shot.textures[0]), gone = texture(shot.textures[1]), depth = texture(shot.depthTexture), beam = texture(rays.texture), fog = texture(fogs.texture), shine0 = texture(lamps.texture), dim = texture(nook.texture), old = texture(past[0].textures[0]), done = texture(past[1].textures[0]), shown = texture(past[1].textures[1]), mixed = texture(ready.textures[0]), went = texture(ready.textures[1]), span0 = texture(span.textures[0]), span1 = texture(span.textures[1]);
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

  // --- sun shafts: a march through the haze, asking at each step whether the sun gets there. Like the mist it is kept for four distances ------------
  const FAR = [6, 20, 60, 190], shaftPass = pass(Fn(() => {
    const dir = normalize(u.world.mul(vec4(getViewPosition(uv(), float(.5), u.invProj), 1)).xyz.sub(u.eye)).toVar(), q = sixteenth().toVar(), sum = float(0).toVar(), at4 = [];
    for (let k = 0; k < 4; k++) { const a = k ? FAR[k - 1] : 0, l = (FAR[k] - a) / 4; Loop(4, ({ i }) => {
      const at = u.eye.add(dir.mul(float(i).add(q).mul(l).add(a))).toVar(), c = light.u.shadowMat.mul(vec4(at, 1)).xyz.toVar(), e = max(abs(c.x.sub(.5)), abs(c.y.sub(.5))), s = float(0).toVar();
      If(e.lessThan(.49), () => { s.assign(light.look(c)); }).Else(() => { s.assign(light.sunBaked(at, max(at.y.sub(texture(ground.heightTex, ground.mapUV(at.xz)).level(0).r), 0)).mul(k === 3 ? .3 : 1).add(k === 3 ? .5 : 0)); }); sum.addAssign(s.mul(l).mul(exp(max(at.y, 0).mul(-.018)))); }); at4.push(sum.toVar()); }
    return vec4(at4[0], at4[1], at4[2], at4[3]);
  })());
  /** How much lit air lies before something at distance d. */
  const beams = (p, d) => { const f = beam.sample(p.sub(u.quarter.mul(.5))).level(0).toVar(), a = [0, f.x, f.y, f.z, f.w], D = [0, ...FAR]; let v = f.w; for (let k = 3; k >= 0; k--) v = select(d.lessThan(D[k + 1]), mix(a[k] || float(0), a[k + 1], d.sub(D[k]).div(D[k + 1] - D[k]).clamp(0, 1)), v); return v; };

  const fogPass = pass(Fn(() => {
    const p = uv(), far = u.world.mul(vec4(getViewPosition(p, float(.5), u.invProj), 1)).xyz.sub(u.eye), dir = normalize(far), q = sixteenth(), sum = float(0).toVar(), at = [];
    for (let k = 0; k < 4; k++) { const a = k ? REACH[k - 1] : .6, l = (REACH[k] - a) / 4; for (let i = 0; i < 4; i++) sum.addAssign(thick(u.eye.add(dir.mul(q.add(i).mul(l).add(a)))).mul(l)); at.push(sum.toVar()); } return vec4(at[0], at[1], at[2], at[3]);
  })());
  // the mean of every 4 x 4 block: the sixteen beginnings of the marches come together
  const calm = t => pass(Fn(() => { const p = uv(), d = u.quarter, s = (x, y) => t.sample(p.add(vec2(x, y).mul(d))).level(0); return s(-.5, -.5).add(s(1.5, -.5)).add(s(-.5, 1.5)).add(s(1.5, 1.5)).mul(.25); })()), fogCalm = calm(texture(fogsT.texture)), shaftCalm = calm(texture(raysT.texture));
  // lamps glowing in the mist, up to whatever stands in the way (kept beside the colour, so that no glow runs over an edge)
  const lampPass = pass(Fn(() => { const p = uv(), ray = u.world.mul(vec4(getViewPosition(p, depth.sample(p).r, u.invProj), 1)).xyz.sub(u.eye), far = ray.length(); const haze = light.lamps.glow(u.eye, normalize(ray), min(far, 190), sixteenth(), at => thick(at).mul(u.halo.x).add(u.halo.y)).toVar(); return vec4(haze.div(dot(haze, vec3(.3, .59, .11)).mul(6).add(1)), min(far, 190)); })());      // however strong a light is, the mist round it never becomes a wall
  const lampCalm = pass(Fn(() => { const t = texture(lampsT.texture), at = ivec2(uv().mul(u.sizeQ).floor()).toVar(), top = ivec2(u.sizeQ).sub(1), c = t.load(at).w.toVar(), sum = vec4(0).toVar(); for (let y = -1; y <= 2; y++) for (let x = -1; x <= 2; x++) { const q = t.load(clamp(at.add(ivec2(x, y)), ivec2(0), top)).toVar(); sum.addAssign(vec4(q.rgb, 1).mul(float(1).div(abs(q.w.sub(c)).div(c).mul(9).add(1)))); } return vec4(sum.rgb.div(sum.w), c); })());
  /** Mist in front of something at distance d on the screen point p: x = how much still comes through. */
  const through = Fn(([p, d]) => { const f = fog.sample(p.sub(u.quarter.mul(.5))).level(0), t = float(0).toVar(), a = [0, f.x, f.y, f.z, f.w], D = [.6, ...REACH]; t.assign(f.w.add(min(max(d.sub(170), 0), 260).mul(max(f.w.sub(f.z), 0).div(110)))); for (let k = 3; k >= 0; k--) t.assign(select(d.lessThan(D[k + 1]), mix(a[k] || float(0), a[k + 1], d.sub(D[k]).div(D[k + 1] - D[k]).clamp(0, 1)), t)); return exp(t.negate()); });

  // --- the soft dark in corners, under eaves and where things touch the snow: eight looks at the depth round each point, turned from point to point and then smoothed along each surface -----
  const nookPass = pass(Fn(() => {
    const at = uv().mul(u.size).floor().toVar(), top = u.size.sub(1), V = o => { const q = clamp(at.add(o), vec2(0), top).toVar(); return getViewPosition(q.add(.5).div(u.size), depth.load(ivec2(q)).r, u.invProj); }, c = V(vec2(0)).toVar(), far = c.z.negate().toVar(), out = float(1).toVar();
    If(far.lessThan(48), () => {
      const l = V(vec2(-1, 0)).toVar(), r = V(vec2(1, 0)).toVar(), a = V(vec2(0, -1)).toVar(), b = V(vec2(0, 1)).toVar(), dx = select(abs(l.z.sub(c.z)).lessThan(abs(r.z.sub(c.z))), c.sub(l), r.sub(c)), dy = select(abs(a.z.sub(c.z)).lessThan(abs(b.z.sub(c.z))), c.sub(a), b.sub(c)), n = normalize(cross(dy, dx)).toVar(); n.mulAssign(select(dot(n, c).greaterThan(0), float(-1), float(1)));
      const R = float(.9).add(far.mul(.03)).toVar(), wide = min(R.mul(u.proj.element(1).y).mul(u.size.y).mul(.5).div(far), u.size.y.mul(.16)), q = sixteenth().toVar(), sum = float(0).toVar();
      for (let i = 0; i < 8; i++) { const t = float(i * 2.39996).add(q.mul(6.2832)), e = float(i).add(q).add(.35).div(8.4), v = V(vec2(cos(t), sin(t)).mul(e.mul(wide).add(1)).round()).sub(c).toVar(), d2 = dot(v, v); sum.addAssign(max(dot(n, v).sub(far.mul(.0025)), 0).div(sqrt(d2).add(.02)).mul(max(float(1).sub(d2.div(R.mul(R))), 0))); }
      out.assign(mix(float(1).sub(sum.mul(u.nook)).clamp(.12, 1), float(1), smoothstep(20, 48, far)));
    }); return vec4(out, far, 0, 1);
  })());

  const nookCalm = pass(Fn(() => { const t = texture(nookT.texture), half = u.size.div(2).floor(), at = ivec2(uv().mul(half).floor()).toVar(), top = ivec2(half).sub(1), c = t.load(at).g.toVar(), sum = vec2(0).toVar(); for (let y = -1; y <= 2; y++) for (let x = -1; x <= 2; x++) { const q = t.load(clamp(at.add(ivec2(x, y)), ivec2(0), top)).rg.toVar(), k = float(1).div(abs(q.g.sub(c)).div(c).mul(40).add(.12)); sum.addAssign(vec2(q.r.mul(k), k)); } return vec4(sum.x.div(sum.y), c, 0, 1); })());

  // --- the frame made ready: mist, dark corners, shafts and glow laid over each point, and the way it has come since the last picture ----------------
  // from here on brightness is counted as the eye will see it, so that a dark twig before bright snow comes out as wide as it is
  const weigh = c => { const x = c.mul(u.exposure); return x.div(max(x.r, max(x.g, x.b)).add(1)); }, unweigh = c => c.div(max(float(1).sub(max(c.r, max(c.g, c.b))), .002)).div(u.exposure);
  const mv = property('vec2', 'film_mv'), readyPass = pass(outputStruct(Fn(() => {
    const p = uv().toVar(), at = p.mul(u.size).floor().toVar(), top = u.size.sub(1), d0 = depth.load(ivec2(at)).r.toVar(), near = d0.toVar(), nearAt = at.toVar();
    for (const o of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = clamp(at.add(vec2(...o)), vec2(0), top).toVar(), z = depth.load(ivec2(q)).r.toVar(); If(z.lessThan(near), () => { near.assign(z); nearAt.assign(q); }); }      // an edge goes the way of what stands in front
    const vn = getViewPosition(nearAt.add(.5).div(u.size), near, u.invProj).toVar(); mv.assign(getScreenPosition(vn, u.proj).sub(getScreenPosition(u.prevView.mul(u.world).mul(vec4(vn, 1)).xyz, u.prevProj)).add(gone.load(ivec2(nearAt)).xy));
    const veil = vec4(0, 0, 0, 1).toVar(), hour = vec4(1, 1, 1, 0).toVar(), dome = vec3(0).toVar(), vp = getViewPosition(p, d0, u.invProj).toVar(), w = u.world.mul(vec4(vp, 1)).toVar(), e = w.xyz.sub(u.eye).toVar(), l = length(e).toVar(), T = through(p, l).toVar(), dir = e.div(l).toVar(), c = sky.soft(dir).mul(u.mistTint).mul(u.mistLight.mul(.82).add(.10)).add(light.u.sun.mul(max(dot(dir, light.u.sunDir), 0).pow(u.ring.y).mul(u.ring.x)).mul(u.mistLight)); veil.assign(vec4(c.mul(float(1).sub(T)), T));
    // a round place where it is another hour: everything in it stands in that light, and its air is full of it
    If(u.areaK.abs().greaterThan(.004), () => { const R = u.area.w, o = w.xyz.sub(u.area.xyz), inside = smoothstep(1, .86, length(o).div(R)).toVar(), day = step(0, u.areaK), k = u.areaK.abs(), gain = mix(vec3(.050, .062, .098), vec3(1.10, 1, .82).mul(u.areaDay), day), s = u.eye.sub(u.area.xyz).toVar(), b = dot(s, dir).toVar(), q = b.mul(b).sub(dot(s, s)).add(R.mul(R)).toVar(), root = sqrt(max(q, 0)), t0 = max(b.negate().sub(root), 0), t1 = min(b.negate().add(root), l), run = max(t1.sub(t0), 0).toVar(), thick2 = float(1).sub(exp(run.div(R).mul(mix(float(-.85), float(-.20), day)))).mul(k), skin = smoothstep(.10, 0, abs(length(o).div(R).sub(.97))).mul(k);
      hour.xyz.assign(mix(vec3(1), gain, inside.mul(k))); hour.w.assign(thick2); dome.assign(mix(vec3(.006, .008, .016), vec3(.40, .37, .31), day).mul(thick2).add(vec3(.55, .48, .34).mul(skin).mul(day).mul(.35))); });
    // the dark of corners is half as fine as the frame, so each point takes it from those neighbours that lie as far away as itself
    const lz = vp.z.negate(), g2 = at.sub(.5).div(2), g0 = g2.floor().toVar(), gf = g2.sub(g0).toVar(), half = u.size.div(2).floor().sub(1), dark = vec2(0).toVar(); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = dim.load(ivec2(clamp(g0.add(vec2(x, y)), vec2(0), half))).rg.toVar(), k = (x ? gf.x : float(1).sub(gf.x)).mul(y ? gf.y : float(1).sub(gf.y)).add(.02).div(abs(s.y.sub(lz)).div(lz).mul(60).add(.05)); dark.addAssign(vec2(s.x.mul(k), k)); }
    const shade = mix(float(1), dark.x.div(dark.y), veil.w), k = max(dot(dir, light.u.sunDir), 0), phase = k.pow(6).mul(1.6).add(k.pow(2).mul(.35)).add(.05), add = u.beam.mul(beams(p, l).mul(phase).mul(u.shafts).mul(select(l.greaterThan(9000), float(.08), float(1)))).toVar();
    If(u.glows.greaterThan(.5), () => { const h2 = p.mul(u.sizeQ).sub(.5), h0 = h2.floor().toVar(), hf = h2.sub(h0).toVar(), topQ = u.sizeQ.sub(1), far = min(l, 190), sum = vec4(0).toVar(); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = shine0.load(ivec2(clamp(h0.add(vec2(x, y)), vec2(0), topQ))).toVar(), k = (x ? hf.x : float(1).sub(hf.x)).mul(y ? hf.y : float(1).sub(hf.y)).add(.02).div(abs(s.w.sub(far)).div(far).mul(12).add(.1)); sum.addAssign(vec4(s.rgb, 1).mul(k)); } add.addAssign(sum.rgb.div(sum.w)); });
    const whole = weigh(colour.load(ivec2(at)).rgb.mul(hour.xyz).mul(veil.w).add(veil.xyz).mul(hour.w.oneMinus()).add(dome).mul(shade).add(add).max(0)); return vec4(packed ? sqrt(whole).add(interleavedGradientNoise(screenCoordinate.xy.add(u.jitter.mul(97))).sub(.5).div(1023)) : whole, 1);
  })(), mv));

  // --- gathering over time: the finished picture remembers, point by point, everything that fell near it, and how much that was (its alpha, 1 = 128 looks) ----
  const apart = c => vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0, -.5)), dot(c, vec3(-.25, .5, -.25))), together = c => { const t = c.x.sub(c.z); return vec3(t.add(c.y), c.x.add(c.z), t.sub(c.y)); };      // brightness and two colour differences: light and dark are judged apart from hue
  // first, once for every point of the small frame: the nine points round about, their mean and how much they differ, beside the way the point has come.
  // (On a phone a look into a picture is what costs: .135 ms for each one that every point of the full picture makes. So all that can be asked of the small frame is asked here.)
  const spanXY = property('vec4', 'film_span'), spanPass = pass(outputStruct(Fn(() => {
    const at = ivec2(uv().mul(u.size).floor()).toVar(), top = ivec2(u.size).sub(1), m1 = vec3(0).toVar(), m2 = vec3(0).toVar(); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const c0 = mixed.load(clamp(at.add(ivec2(x, y)), ivec2(0), top)).rgb.toVar(), c = apart(packed ? c0.mul(c0) : c0).toVar(); m1.addAssign(c); m2.addAssign(c.mul(c)); }
    const mean = m1.div(9).toVar(), dev = sqrt(max(m2.div(9).sub(mean.mul(mean)), 0)).toVar(); spanXY.assign(vec4(went.load(at).xy, dev.yz)); return vec4(mean, dev.x);
  })(), spanXY));
  const shownNow = property('vec4', 'film_shown'), gather = pass(outputStruct(Fn(() => {
    const p = uv(), at = p.mul(u.size), tapF = at.sub(vec2(.5).add(u.jitter)).round().toVar(), top = u.size.sub(1), near = ivec2(clamp(tapF, vec2(0), top)).toVar(), s0 = span0.load(near).toVar(), s1 = span1.load(near).toVar(), hist = p.sub(s1.xy).toVar(), speed = s1.xy.mul(u.out).length().toVar(), still = smoothstep(1.2, .05, speed).toVar();
    // what the last picture held here, read through a sharp curve: moving a picture by part of a pixel again and again would otherwise wash it out
    const h2 = hist.mul(u.out), h0 = h2.sub(.48).floor().add(.5).toVar(), f = h2.sub(h0).max(0).toVar(), a0 = f.mul(f.mul(f.mul(-.5).add(1)).sub(.5)).toVar(), a1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar(), a2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(.5)).toVar(), a3 = f.mul(f).mul(f.sub(1).mul(.5)).toVar(), a12 = a1.add(a2).toVar(), t12 = h0.add(a2.div(a12)).div(u.out).toVar(), t0 = h0.sub(1).div(u.out).toVar(), t3 = h0.add(2).div(u.out).toVar(), s = (x, y) => old.sample(vec2(x, y)).level(0);
    const mid = s(t12.x, t12.y).toVar(), L = s(t0.x, t12.y).rgb.toVar(), Q = s(t3.x, t12.y).rgb.toVar(), A = s(t12.x, t0.y).rgb.toVar(), B = s(t12.x, t3.y).rgb.toVar(), hw = a12.x.mul(a12.y).toVar(), hs = mid.rgb.mul(hw).toVar(); for (const [c, k] of [[L, a0.x.mul(a12.y)], [Q, a3.x.mul(a12.y)], [A, a12.x.mul(a0.y)], [B, a12.x.mul(a3.y)]]) { hs.addAssign(c.mul(k)); hw.addAssign(k); }
    const seen = hist.x.greaterThan(0).and(hist.y.greaterThan(0)).and(hist.x.lessThan(1)).and(hist.y.lessThan(1)).and(u.fresh.lessThan(.5)), held = select(seen, mid.a.mul(128), float(0)).toVar(), h = apart(hs.div(hw).max(0)).toVar();
    // this frame's own word on the place: one look, between its points where nothing is remembered yet, and drawn towards the nearest one the surer the memory is, never quite jumping from one to the next
    const ratio = u.out.div(u.size), sure = held.div(mix(float(12), float(40), still)).min(1), e = at.sub(tapF.add(.5).add(u.jitter)).toVar(), best = exp(dot(e, e).mul(ratio.x.mul(ratio.x)).mul(-.8)), n0 = mixed.sample(tapF.add(.5).add(e.mul(mix(vec2(1), e.mul(e).mul(4), sure))).div(u.size)).level(0).rgb, now = apart(packed ? n0.mul(n0) : n0).toVar(), mean = s0.xyz, dev = vec3(s0.w, s1.zw);
    const spread = dev.mul(mix(u.keep.w, u.keep.z, still)).add(mix(vec3(.004, .003, .003), vec3(.012, .007, .007), still)).toVar();
    const lo = min(mean.sub(spread), now), hi = max(mean.add(spread), now), fit = clamp(h, lo, hi).toVar(), off = h.sub(fit).abs().div(spread).length().min(1).mul(mix(float(1), float(.3), still)), kept = mix(h, fit, mix(float(1), u.pull, still)).toVar();      // a memory that no longer fits is brought back into line, and trusted less: at once where things move, over a tenth of a second where nothing does, so that a hair-thin line caught by one frame in three stays a line
    const n = min(held, mix(u.keep.y, u.keep.x, still)).mul(mix(float(1), float(.35), off)).toVar(), k = best.max(.04), all = n.add(k).toVar(), c = together(mix(kept, now, select(held.lessThan(.01), float(1), k.div(all)))).max(0).toVar(), grain = interleavedGradientNoise(screenCoordinate.xy.add(u.jitter.mul(211))).sub(.5).toVar();
    // what is shown is this, sharpened against the four looks to its sides (they lie one to two points away, so each side counts by its distance)
    const flat = mix(L, Q, f.x.add(1).div(3)).add(mix(A, B, f.y.add(1).div(3))).mul(.5), least = min(c, min(min(L, Q), min(A, B))), most = max(c, max(max(L, Q), max(A, B))), crisp = clamp(c.add(c.sub(flat).mul(u.sharpen)), least, most), seenC = select(held.lessThan(.5), c, crisp);
    shownNow.assign(vec4(packed ? sqrt(seenC.max(0)).add(interleavedGradientNoise(screenCoordinate.xy).sub(.5).div(1023)) : seenC, 1)); return vec4(c.add(grain.mul(.0005)).max(0), all.div(128));      // a hair of dither, a tenth of a step of the screen: so small a share of each frame would otherwise be rounded away
  })(), shownNow));

  // --- developing: glow, exposure, filmic curve, the paintings' darks and lights -------------------------
  // the glow, taken from the gathered picture, which stands still: what is bright, shrunk four times and spread again. Its size does not follow the picture's, so it never pumps when the picture grows or shrinks
  const shine = [0, 1, 2, 3, 4].map(() => { const t = rt(false); if (small) t.texture.internalFormat = 'rg11b10ufloat'; return t; }), shineT = shine.map(t => texture(t.texture)), texel = [0, 1, 2, 3].map(() => uniform(new THREE.Vector2())), around4 = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const brightPass = pass(Fn(() => { const p = uv(), sum = vec3(0).toVar(), W = float(0).toVar(); for (const [x, y] of around4) { const c = min(unweigh(done.sample(p.add(texel[0].mul(vec2(x * .25, y * .25)))).level(0).rgb), 14).toVar(), l = dot(c, vec3(.3, .59, .11)).toVar(), k = float(1).div(l.add(1)); sum.addAssign(c.mul(smoothstep(.55, 1.5, l)).mul(k)); W.addAssign(k); } return vec4(sum.div(W), 1); })());
  const lessPass = [0, 1, 2].map(i => pass(Fn(() => { const p = uv(), t = shineT[i], d = texel[i], sum = t.sample(p).level(0).rgb.mul(.2).toVar(); for (const [x, y] of around4) sum.addAssign(t.sample(p.add(d.mul(vec2(x * 1.1, y * 1.1)))).level(0).rgb.mul(.2)); return vec4(sum, 1); })()));
  const spreadPass = pass(Fn(() => { const p = uv(), sum = shineT[0].sample(p).level(0).rgb.mul(.42).toVar(); [[1, .34], [2, .42], [3, .50]].forEach(([i, k]) => { const d = texel[i]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum.addAssign(shineT[i].sample(p.add(d.mul(vec2(x * 1.15, y * 1.15)))).level(0).rgb.mul(k * (x ? 1 : 2) * (y ? 1 : 2) / 16)); }); return vec4(sum, 1); })());
  const glow = { rgb: shineT[4].sample(uv()).rgb };
  const shineAll = () => { R.setRenderTarget(shine[0]); brightPass.render(R); lessPass.forEach((m, i) => { R.setRenderTarget(shine[i + 1]); m.render(R); }); R.setRenderTarget(shine[4]); spreadPass.render(R); };
  const develop = pass(Fn(() => {
    const p = uv().toVar();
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
    If(u.fold.w.abs().greaterThan(.004), () => { p.addAssign(folded(p)); });
    const c0 = shown.sample(p).level(0).rgb, c = packed ? c0.mul(c0) : c0, v = unweigh(c).mul(black.oneMinus()).add(glow.rgb.mul(u.bloom).mul(u.dazzle).mul(black.mul(.9).oneMinus())).add(fire.mul(black.oneMinus().max(.4)));
    const x = max(v.mul(u.exposure).mul(vec3(1.15, 1.35, 1.9).mul(u.blink).add(1)), 1e-5).pow(u.contrast), t = curve(x.div(x.add(1))).toVar(), g0 = dot(t, vec3(.3, .59, .11)); t.assign(clamp(mix(vec3(g0), t, u.sat.mul(u.hurt.mul(-.82).add(1)).mul(u.still.mul(-.72).add(1))), 0, 1));     // a film curve that can be run backwards: the sky's colours are set from the paintings through it (tools/film.py)
    const film = mix(u.shadow, u.light, t).toVar();                                                                     // darks end in lavender, lights in cream
    const q = p.sub(.5), rim = dot(q, q); film.mulAssign(float(1).sub(rim.mul(u.vignette.add(u.still.mul(.75))))); film.mulAssign(mix(vec3(1), vec3(.90, .98, 1.06), u.still)); film.mulAssign(mix(vec3(1), vec3(.22, .10, .10), smoothstep(.04, .42, rim.add(u.flash.mul(.05))).mul(max(u.hurt.mul(.92), u.flash.mul(.75))))); return vec4(film.add(interleavedGradientNoise(screenCoordinate.xy).sub(.5).div(255)), 1);
  })());

  // small moving things are drawn sharp, straight onto the finished picture; they look up what stands in front of them
  // what is drawn onto the finished picture is moved along with it where the ground is stretched: the way back through the stretching is felt out in a few steps
  const along = Fn(() => { const c = modelViewProjection.toVar(); If(u.fold.w.abs().greaterThan(.004).and(c.w.greaterThan(.05)), () => { const n = c.xy.div(c.w), s = vec2(n.x.mul(.5).add(.5), n.y.mul(-.5).add(.5)).toVar(), q = s.toVar(); If(s.sub(.5).abs().lessThan(.7).all(), () => { for (let i = 0; i < 6; i++) q.addAssign(s.sub(q.add(folded(q))).mul(.7)); c.assign(vec4(q.x.mul(2).sub(1).mul(c.w), q.y.mul(-2).add(1).mul(c.w), c.zw)); }); }); return c; });
  const follow = o => o.traverse(m => { if (m.material?.isNodeMaterial && !m.material.vertexNode) m.material.vertexNode = along(); });
  const overlay = new THREE.Scene(), film = v => { const x = max(v.mul(u.exposure), 1e-5).pow(u.contrast), t = curve(x.div(x.add(1))), g0 = dot(t, vec3(.3, .59, .11)); return mix(u.shadow, u.light, clamp(mix(vec3(g0), t, u.sat), 0, 1)); };
  // is p before what stands there? asked at the four nearest points of the picture's depth and blended between them, so that what covers a sign or a stroke has a smooth edge. near: metres it may lie behind and still show
  const inFront = (p, near = 0) => { const P = near ? p.add(normalize(u.eye.sub(p)).mul(near)) : p, c = u.proj.mul(u.view).mul(vec4(P, 1)).toVar(), z = c.z.div(c.w).toVar(), q = screenUV.add(select(u.fold.w.abs().greaterThan(.004), folded(screenUV), vec2(0))).mul(u.size).sub(u.jitter.add(.5)).toVar(), i = q.floor().toVar(), f = q.sub(i).toVar(), s = (x, y) => step(z, depth.load(ivec2(clamp(i.add(vec2(x, y)), vec2(0), u.size.sub(1)))).r); return mix(mix(s(0, 0), s(1, 0), f.x), mix(s(0, 1), s(1, 1), f.x), f.y); };
  // for flakes: asked once at the middle, at five points round about, so a flake fades behind a branch and never blinks
  const whole = p => varying(Fn(() => { const c = u.proj.mul(u.view).mul(vec4(p, 1)).toVar(), n = c.xy.div(c.w).toVar(), z = c.z.div(c.w).toVar(), at = vec2(n.x.mul(.5).add(.5), n.y.mul(-.5).add(.5)).mul(u.size).sub(u.jitter.add(.5)).round().toVar(), sum = float(0).toVar(); for (const [x, y] of [[0, 0], [2, 1], [-1, 2], [-2, -1], [1, -2], [4, -1], [1, 4], [-4, 1], [-1, -4]]) sum.addAssign(step(z, depth.load(ivec2(clamp(at.add(vec2(x, y)), vec2(0), u.size.sub(1)))).r)); return smoothstep(0, 3, sum); })());

  let n = 0, scale = .5, outScale = 1, fresh = true, w = 0, h = 0, W = 0, H = 0; const size = new THREE.Vector2(), o = { shafts: true, fog: true }, lastView = new THREE.Matrix4(), lastProj = new THREE.Matrix4(); let lastTime = 0, first = true;
  let warm = 3;      // the lamps' glow is drawn in the first frames even with no lamp near, so that its shaders are ready
  const resize = () => { R.getDrawingBufferSize(size); const a = Math.max(2, Math.round(size.x * scale)), b = Math.max(2, Math.round(size.y * scale)), c = Math.max(2, Math.round(size.x * outScale)), d = Math.max(2, Math.round(size.y * outScale)); if (a !== w || b !== h) { w = a; h = b; shot.setSize(w, h); ready.setSize(w, h); span.setSize(w, h); const q = [Math.max(2, w >> 2), Math.max(2, h >> 2)]; for (const t of [rays, raysT, fogs, fogsT, lamps, lampsT]) t.setSize(...q); for (const t of [nook, nookT]) t.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); u.size.value.set(w, h); u.sizeQ.value.set(...q); u.quarter.value.set(1 / q[0], 1 / q[1]); } if (c !== W || d !== H) { W = c; H = d; past.forEach(t => t.setSize(W, H)); u.out.value.set(W, H); const gw = Math.round(200 * W / H); [200, 100, 50, 25].forEach((q, i) => { const a = Math.max(2, gw >> i); shine[i].setSize(a, q); texel[i].value.set(1 / a, 1 / q); }); shine[4].setSize(gw, 200); fresh = true; } };
  const draw = (to, m) => { R.setRenderTarget(to); m.render(R); }, empty = (to, a) => { R.setRenderTarget(to); R.setClearColor(0, a); R.clear(); };
  return {
    u, o, overlay, follow, film, inFront, whole, get scale() { return scale; }, set scale(v) { scale = v; }, get outScale() { return outScale; }, set outScale(v) { outScale = v; }, get size() { return [w, h, W, H]; }, cut() { fresh = true; }, shot, past, ready,
    render() {
      // the smaller the frame, the more of them it takes to fill the picture, and the longer the round of nudges
      resize(); n++; const round = Math.max(8, Math.min(32, Math.round(8 * (W / w) ** 2))), i = n % round + 1, jx = halton(i, 2) - .5, jy = halton(i, 3) - .5; u.jitter.value.set(jx, jy); light.u.fine.value = Math.min(1, w / W); light.u.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / h; u.fresh.value = fresh ? 1 : 0; fresh = false;
      camera.updateMatrixWorld(true); camera.clearViewOffset(); if (first) { lastView.copy(camera.matrixWorldInverse); lastProj.copy(camera.projectionMatrix); lastTime = time.value; first = false; } u.prevView.value.copy(lastView); u.prevProj.value.copy(lastProj); before.view.value.multiplyMatrices(lastProj, lastView); before.time.value = lastTime; before.run.value = weather.lastRun ?? weather.u.run.value; lastView.copy(camera.matrixWorldInverse); lastProj.copy(camera.projectionMatrix); lastTime = time.value; weather.lastRun = weather.u.run.value;
      u.proj.value.copy(camera.projectionMatrix); u.view.value.copy(camera.matrixWorldInverse); u.world.value.copy(camera.matrixWorld); u.eye.value.copy(camera.position);
      camera.setViewOffset(w, h, jx, jy, w, h); u.invProj.value.copy(camera.projectionMatrixInverse);
      R.setRenderTarget(shot); R.setMRT(both); R.render(scene, camera); R.setMRT(null); camera.clearViewOffset();
      g.together(() => {
      draw(nookT, nookPass); draw(nook, nookCalm);
      if (o.fog) { draw(fogsT, fogPass); draw(fogs, fogCalm); } else if (o.fogWas !== o.fog) empty(fogs, 0); o.fogWas = o.fog;
      if (o.shafts) { draw(raysT, shaftPass); draw(rays, shaftCalm); } else if (o.was !== o.shafts) empty(rays, 0); o.was = o.shafts;
      const lit = warm > 0 || (o.shafts && light.lamps.used > 0); if (warm) warm--; u.glows.value = lit ? 1 : 0; if (lit) { draw(lampsT, lampPass); draw(lamps, lampCalm); }
      draw(ready, readyPass); draw(span, spanPass); const from = past[n & 1], to = past[1 - (n & 1)]; old.value = from.textures[0]; done.value = to.textures[0]; shown.value = to.textures[1]; draw(to, gather);
      shineAll(); R.setRenderTarget(null); develop.render(R); });
      if (overlay.children.length) { R.autoClear = false; R.render(overlay, camera); R.autoClear = true; }
    },
  };
}
