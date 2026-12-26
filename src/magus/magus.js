// The magus: his body, clothes and beard as the game draws them, his shadow, and the marks he leaves.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, ivec2, attribute, texture, textureLoad, mix, max, min, uv, cameraPosition, normalize, smoothstep, abs, sin, cos, dot, cross, select, varyingProperty, floor, fract, sign, dFdx, dFdy, step, length, positionGeometry } from 'three/tsl';
import { uniform } from '../shared.js';
import { loadMotion, createWalker } from './motion.js';
import { createBody } from './body.js';
import { createCloth } from './cloth.js';
import { smooth, wrap } from './quat.js';

const KIND = { float32: Float32Array, int16: Int16Array, int8: Int8Array, uint8: Uint8Array, uint32: Uint32Array };
export async function createMagus(g, scene, sky, light, ground, film, LEVEL) {
  const [info, buf, skinA, skinN, weave] = await Promise.all([g.json('assets/magus/magus.json'), g.bin('assets/magus/magus.bin'), g.tex('magus_a', { srgb: true }), g.tex('magus_n'), g.stack(['cloth_wool', 'cloth_twill', 'cloth_linen', 'cloth_skin'], { aniso: 4 })]);
  const read = k => { const [at, n, t] = info.parts[k]; return new KIND[t](buf, at, n); }, bones = info.skeleton.bones, db = await loadMotion(g, bones), walker = createWalker(db), body = createBody(bones, db, ground.height), cloth = createCloth(info, read, body, ground.height, LEVEL);
  const points = new THREE.DataTexture(cloth.tex, info.width, info.height, THREE.RGBAFormat, THREE.FloatType); points.minFilter = points.magFilter = THREE.NearestFilter; points.needsUpdate = true;
  const u = { floor: uniform(0), snow: uniform(1), glow: uniform(0) }, at = (x, y) => textureLoad(points, ivec2(x, y));

  // --- vertices -------------------------------------------------------------------------------------
  const V = Object.fromEntries([['p', 'vec3'], ['n', 'vec3'], ['t', 'vec3'], ['uvh', 'vec4'], ['col', 'vec4'], ['up', 'vec4'], ['down', 'vec4'], ['slant', 'vec2'], ['haze', 'vec4']].map(([k, t]) => [k, varyingProperty(t, 'mg_' + k)]));
  const lit = p => { const h = max(p.y.sub(u.floor), 0), A = light.airAt(p, h); V.up.assign(vec4(A.up, light.sunBaked(p, h))); V.down.assign(vec4(A.down, 0)); V.slant.assign(A.slant); V.haze.assign(vec4(sky.colour(p), sky.amount(p))); };
  const clothAt = full => Fn(() => { // a smooth surface through sixteen cloth points, and the draped folds laid back on it
    const tc = attribute('tc', 'vec2'), b = floor(tc).toVar(), f = tc.sub(b).toVar(), i = ivec2(b).toVar();
    const W = t => { const s = float(1).sub(t); return [s.mul(s).mul(s).div(6), t.mul(t).mul(t.mul(3).sub(6)).add(4).div(6), t.mul(t.mul(t.mul(-3).add(3)).add(3)).add(1).div(6), t.mul(t).mul(t).div(6)].map(x => x.toVar()); }, D = t => { const s = float(1).sub(t); return [s.mul(s).mul(-.5), t.mul(t.mul(3).sub(4)).mul(.5), t.mul(t.mul(-3).add(2)).add(1).mul(.5), t.mul(t).mul(.5)].map(x => x.toVar()); };
    const wx = W(f.x), wy = W(f.y), dx = D(f.x), dy = D(f.y), p = vec3(0).toVar(), du = vec3(0).toVar(), dv = vec3(0).toVar();
    for (let m = 0; m < 4; m++) { const r = vec3(0).toVar(), d = vec3(0).toVar(); for (let n = 0; n < 4; n++) { const q = textureLoad(points, i.add(ivec2(n - 1, m - 1))).xyz.toVar(); r.addAssign(q.mul(wx[n])); d.addAssign(q.mul(dx[n])); } p.addAssign(r.mul(wy[m])); du.addAssign(d.mul(wy[m])); dv.addAssign(r.mul(dy[m])); }
    const T = normalize(du).toVar(), N = normalize(cross(du, dv)).toVar(), B = cross(N, T).toVar(), o = attribute('off', 'vec4'), e = o.xyz.mul(.2); p.addAssign(T.mul(e.x).add(B.mul(e.y)).add(N.mul(e.z)));
    if (full) { const q = attribute('on', 'vec4'), n = normalize(T.mul(q.x).add(B.mul(q.y)).add(N.mul(q.z))).toVar(); V.p.assign(p); V.n.assign(n); V.t.assign(T); V.uvh.assign(attribute('uvh', 'vec4')); V.col.assign(vec4(attribute('col', 'vec4').rgb.mul(attribute('col', 'vec4').rgb), o.w)); lit(p); p.addAssign(normalize(p.sub(cameraPosition)).mul(q.w.mul(.16))); } else p.subAssign(light.u.sunDir.mul(attribute('on', 'vec4').w.mul(.16))); return p;      // covered layers step back along the line of sight, so they never show through
  })();
  const bodyAt = full => Fn(() => {
    const k = attribute('bones', 'vec4'), w0 = attribute('weights', 'vec4'), w = w0.div(dot(w0, vec4(1))).toVar(), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar(), y = info.height - 3;
    for (const x of ['x', 'y', 'z', 'w']) { const i = int(k[x].add(.5)); a.addAssign(at(i, y).mul(w[x])); b.addAssign(at(i, y + 1).mul(w[x])); c.addAssign(at(i, y + 2).mul(w[x])); }
    const q = vec4(positionGeometry, 1), p = vec3(dot(a, q), dot(b, q), dot(c, q)).toVar(); if (full) { const m = attribute('nor', 'vec4'), n = normalize(vec3(dot(a.xyz, m.xyz), dot(b.xyz, m.xyz), dot(c.xyz, m.xyz))); V.p.assign(p); V.n.assign(n); V.uvh.assign(vec4(attribute('sheet', 'vec3'), 0)); V.col.assign(vec4(0, 0, 0, m.w)); lit(p); p.addAssign(normalize(p.sub(cameraPosition)).mul(max(smoothstep(.14, .02, m.w).mul(.06), step(1.5, V.uvh.z).mul(step(V.uvh.z, 3.5)).mul(select(positionGeometry.y.lessThan(.9), smoothstep(.10, .24, positionGeometry.y).mul(.24), smoothstep(1.50, 1.44, positionGeometry.y).mul(.16).add(.02)))))); } else p.subAssign(light.u.sunDir.mul(smoothstep(.10, .24, positionGeometry.y).mul(smoothstep(1.50, 1.40, positionGeometry.y)).mul(.14))); return p;
  })();

  // --- surfaces -------------------------------------------------------------------------------------
  const E = { up: V.up.xyz, down: V.down.xyz, slant: V.slant }, end = c => mix(c, V.haze.xyz, V.haze.w.mul(smoothstep(2, 40, length(V.p.sub(cameraPosition))).mul(.6).add(.4)));      // a little less haze on him than on what stands beside him: he is what the eye should find
  const wool = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); wool.positionNode = clothAt(true); wool.colorNode = Fn(() => {
    const p = V.p, v = normalize(cameraPosition.sub(p)).toVar(), hair = step(2.5, V.uvh.w).mul(step(V.uvh.w, 3.5)), metal = step(3.5, V.uvh.w), linen = step(1.5, V.uvh.w).mul(step(V.uvh.w, 2.5)), n0 = normalize(V.n).toVar(), under = step(dot(n0, v), 0).mul(float(1).sub(hair)).toVar(); n0.assign(n0.mul(under.mul(-2).add(1)));
    const kind = select(V.uvh.w.lessThan(.5), int(0), select(V.uvh.w.lessThan(1.5), int(1), int(2))), q = V.uvh.xy.div(select(V.uvh.w.lessThan(.5), float(.21), select(V.uvh.w.lessThan(1.5), float(.17), float(.13)))), s = texture(weave, q).depth(kind).bias(light.u.fine.log2().mul(.8)).toVar(), T = normalize(V.t.sub(n0.mul(dot(V.t, n0)))), B = cross(n0, T), w = s.xy.mul(2).sub(1).mul(mix(float(1.0), float(.7), linen)).mul(float(1).sub(hair)).toVar(); { const big = texture(weave, V.uvh.xy.mul(vec2(1.35, .62)).add(.37)).depth(int(0)).level(4.2).xy.mul(2).sub(1).add(texture(weave, V.uvh.xy.mul(vec2(3.1, 1.2)).add(.11)).depth(int(0)).level(3.6).xy.mul(2).sub(1).mul(.7)); w.addAssign(big.mul(1.9).mul(float(1).sub(hair)).mul(mix(float(1), float(.4), linen))); }      // broad creases, so no stretch of wool lies perfectly smooth
    const n = normalize(n0.add(T.mul(w.x)).add(B.mul(w.y))).toVar(), old = texture(weave, V.uvh.xy.div(1.7)).depth(int(0)).level(3).b, thread = s.b.mul(1.6).add(.25), al = V.col.rgb.mul(mix(thread, float(1), hair)).mul(mix(vec3(1), vec3(.60, .80, .50), step(V.uvh.w, .5))).toVar(), rough = mix(float(.88), float(.55), hair).toVar(), spec = float(.03).toVar();
    // old green wool: sun-faded on the shoulders, darker and wet towards the hem
    al.assign(mix(al, vec3(dot(al, vec3(.3, .59, .11))).mul(vec3(1.10, 1.05, .82)), smoothstep(.3, .9, n0.y).mul(.35).mul(float(1).sub(hair)))); al.mulAssign(old.sub(.45).mul(.9).add(1).clamp(.7, 1.3));
    const hem = V.uvh.z, above = p.y.sub(u.floor), foot = smoothstep(.55, .04, above).mul(float(1).sub(hair)); al.mulAssign(mix(vec3(1), vec3(.55, .53, .56), foot)); rough.subAssign(foot.mul(.25));
    // a worn band of gold thread along the edges of coat, mantle and hood
    const band = float(1).sub(linen).mul(float(1).sub(hair)), along = V.uvh.x.add(V.uvh.y).div(.030), d = hem.sub(.036).div(.013), x = abs(fract(along).sub(.5)).mul(2), y = abs(d), fine = float(1).sub(smoothstep(.004, .012, length(dFdx(V.uvh.xy)).max(length(dFdy(V.uvh.xy))))), gem = smoothstep(.10, -.10, abs(x.add(y).sub(.72)).sub(.16)).max(smoothstep(.12, -.02, x.add(y).sub(.2))), line = smoothstep(.13, .05, abs(y.sub(1.0))), gold = max(mix(float(.38), gem, fine).mul(step(y, .95)), line).mul(band).mul(smoothstep(.20, .62, old.add(s.b.mul(.25)))).toVar();
    al.assign(mix(al, vec3(.40, .27, .10).mul(thread), gold.mul(.85))); rough.assign(mix(rough, float(.45), gold)); spec.assign(mix(spec, float(.22), gold)); al.assign(mix(al, V.col.rgb, metal)); rough.assign(mix(rough, float(.34), metal)); spec.assign(mix(spec, float(.5), metal));
    // snow: caught on hood and shoulders, caked along the hem
    const grain = texture(weave, V.uvh.xy.div(.47)).depth(int(0)).b, lies = smoothstep(.62, 1.02, n0.y.add(grain.mul(.55)).add(old.mul(.4)).sub(.42)).mul(float(1).sub(under)).mul(float(1).sub(hair.mul(.6))).mul(float(1).sub(metal)).mul(smoothstep(1.22, 1.42, above)), lump = sin(V.uvh.x.mul(31).add(sin(V.uvh.x.mul(11.3)).mul(2.2))).mul(.5).add(.5).mul(sin(V.uvh.x.mul(7.7).add(1.1)).mul(.35).add(.65)), cake = smoothstep(.012, -.012, hem.sub(lump.mul(.060)).add(grain.sub(.45).mul(.09))).mul(smoothstep(.24, .12, above)).mul(.85).mul(float(1).sub(hair)).mul(float(1).sub(metal)), snow = max(lies.mul(.80), cake.mul(.9)).mul(u.snow).toVar(), sunB = V.up.w; al.assign(mix(al, ground.RIME.mul(mix(vec3(.99, 1.06, 1.13), vec3(1.14, 1.10, 1.02), sunB)), snow)); n.assign(normalize(mix(n, n0, snow.mul(.7))));
    const nl = dot(n, light.u.sunDir), sun = light.sunAt(p, max(mix(nl, nl.mul(.6).add(.4), hair), 0), float(1), sunB), ao = max(V.col.w, mix(float(.30), float(.46), linen)).mul(mix(float(1), float(.50), under)), soft = light.ambient(E, n);
    al.assign(mix(al, al.mul(vec3(1.10, .98, .84)), hair)); const c = light.shade({ p, albedo: al, n, v, sun: sun.mul(smoothstep(.0, .30, ao)), soft, rough, spec, gloss: max(max(gold.mul(.8), metal), max(snow.mul(.35), hair.mul(.35))).add(.05), thin: hair.mul(.55).add(.02), ao }).toVar(), fuzz = float(1).sub(max(dot(n, v), 0)).pow(3).mul(float(1).sub(hair)).mul(float(1).sub(metal)).mul(.45); c.addAssign(al.add(.012).mul(fuzz).mul(soft.mul(ao).add(light.u.sun.mul(sun).mul(.5)).mul(1.6)));     // light caught in the nap of the wool
    const edge = float(1).sub(max(dot(n0.add(n).mul(.5), v), 0)).pow(2.2).mul(smoothstep(-.45, .35, nl)).mul(float(1).sub(under)).mul(light.sunAt(p, float(1), float(1), sunB)).mul(smoothstep(.1, -.5, dot(v, light.u.sunDir)).mul(.75).add(.25)); c.addAssign(mix(al, vec3(.19, .15, .085), float(.45)).mul(light.u.sun).mul(edge).mul(mix(float(3.4), float(1.2), hair)));      // the low sun lights the nap along his edge
    return end(c.add(vec3(.35, 1.0, .62).mul(u.glow).mul(gold).mul(.34)));
  })();
  const flesh = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }); flesh.positionNode = bodyAt(true); flesh.colorNode = Fn(() => {
    const p = V.p, q = V.uvh.xy, kind = V.uvh.z, v = normalize(cameraPosition.sub(p)), n0 = normalize(V.n).toVar(); n0.assign(n0.mul(select(dot(n0, v).lessThan(-.3), float(-1), float(1))));
    const a = texture(skinA, q).bias(light.u.fine.log2().mul(.8)), m = texture(skinN, q).bias(light.u.fine.log2().mul(.8)), p0 = dFdx(p), p1 = dFdy(p), s0 = dFdx(q), s1 = dFdy(q), T = normalize(p0.mul(s1.y).sub(p1.mul(s0.y)).mul(sign(s0.x.mul(s1.y).sub(s1.x.mul(s0.y))))), B = normalize(cross(n0, T)), w = m.xy.mul(2).sub(1), n = normalize(n0.add(T.mul(w.x)).add(B.mul(w.y))).toVar();
    const isSkin = step(kind, .5), isEye = step(.5, kind).mul(step(kind, 1.5)), metal = step(3.5, kind).mul(step(kind, 4.5)), al = a.rgb.mul(mix(vec3(1), vec3(.86, .85, .80), isSkin)).toVar(), rough = a.a, ao = V.col.w, nl = dot(n, light.u.sunDir), sun = light.sunAt(p, max(nl, 0), float(1), V.up.w).mul(smoothstep(0, .3, ao)), soft = light.ambient(E, n);
    const c = light.shade({ p, albedo: al, n, v, sun, soft, rough, spec: mix(float(.04), float(.5), metal), thin: isSkin.mul(.10), ao }).toVar(); c.addAssign(al.mul(vec3(.9, .28, .16)).mul(smoothstep(-.35, .05, nl).mul(smoothstep(.45, .05, nl))).mul(sun.mul(.5).add(.12)).mul(light.u.sun).mul(.30).mul(isSkin).mul(ao));                                 // blood under the skin where light turns to shade
    c.addAssign(soft.mul(isEye).mul(smoothstep(.75, .98, dot(n, normalize(v.add(vec3(.25, .75, .1)))))).mul(.55).mul(ao.add(.25))); return end(c);
  })();

  // --- meshes: 4 levels each, drawn from the same points --------------------------------------------
  const shade = p => { const m = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide }); m.positionNode = p; return m; }, plain = { wool: clothAt(false), flesh: bodyAt(false) }, woolShade = shade(plain.wool), fleshShade = shade(plain.flesh);
  const levels = [0, 1, 2, 3].map(l => {
    const A = (k, n, norm) => new THREE.BufferAttribute(read(k + ''), n, norm), c = new THREE.BufferGeometry(), b = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.BufferAttribute(new Float32Array(read(`c${l}_tc`).length / 2 * 3), 3));
    c.setAttribute('tc', A(`c${l}_tc`, 2)); c.setAttribute('off', A(`c${l}_off`, 4, true)); c.setAttribute('on', A(`c${l}_on`, 4, true)); c.setAttribute('uvh', A(`c${l}_uvh`, 4)); c.setAttribute('col', A(`c${l}_col`, 4, true)); c.setIndex(A(`c${l}_tri`, 1));
    b.setAttribute('position', A(`b${l}_pos`, 3)); b.setAttribute('nor', A(`b${l}_nor`, 4, true)); b.setAttribute('sheet', A(`b${l}_uv`, 3)); b.setAttribute('bones', new THREE.BufferAttribute(Float32Array.from(read(`b${l}_bones`)), 4)); b.setAttribute('weights', A(`b${l}_weights`, 4, true)); b.setIndex(A(`b${l}_tri`, 1));
    const add = (geo, mat, to, order) => { const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; to.add(o); return o; }; return { show: [add(c, wool, scene, -2), add(b, flesh, scene, -1)], cast: [add(c, woolShade, light.own.casters, 0), add(b, fleshShade, light.own.casters, 0)] };
  });

  const C = new THREE.Vector3(), now = new THREE.Matrix4(), M = { u, shapes: plain, weave, db, walker, body, cloth, levels, points, height: 1.86, visible: true, air: [1.1, 0, .5], push: [0, 0, 0], gesture: null, aim: null, onstep: null };
  const place = () => { const { s } = walker; now.makeRotationY(s.yaw); now.setPosition(s.x, M.floor(), s.z); };
  /** the height he stands at: the ground, or in deep water as far under the surface as he hangs in it */
  M.floor = () => { const { s } = walker, y = ground.height(s.x, s.z), O = body.over; return O && O.k * O.float > 0 ? y + (O.level - 1.45 - y) * O.k * O.float : y; };
  M.set = (x, z, yaw) => { const [f, n] = db.gesture('push') ? [db.rests[Math.floor(db.rests.length * .55)], 0] : [0, 0]; walker.set(x, z, yaw, f); body.reset(); cloth.reset(); body.update(1 / 30, walker, null, null); for (let i = 0; i < 40; i++) cloth.update(1 / 30, M.air, M.push, yaw); place(); film.mover(now, true); };
  /** One frame of him: gx, gz the wanted ground speed. */
  M.update = (dt, gx, gz, face, block) => { walker.update(dt, gx, gz, face, block); body.update(dt, walker, M.gesture, M.aim, M.onstep); cloth.update(dt, M.air, M.push, walker.s.yaw, walker.s.speed); place(); film.mover(now, false, Math.min(1, walker.s.speed / 1.2 + (M.gesture ? 1 : 0) + walker.s.turn * walker.s.turn)); };
  M.draw = camera => {
    const { s } = walker, y = M.floor(); u.floor.value = y; points.needsUpdate = true; C.set(s.x, y + .95, s.z); const d = camera.position.distanceTo(C) * camera.fov / 40, l = d < 7.5 ? 0 : d < 17 ? 1 : d < 42 ? 2 : 3, k = Math.max(1, l);
    levels.forEach((q, i) => { q.show[0].visible = q.show[1].visible = M.visible && i === l; q.cast[0].visible = q.cast[1].visible = M.visible && i === k; }); M.level = l; const B = light.own.u.balls.array, P = body.P; body.legs.forEach((g, i) => B[i].set(P[g.d * 3] * .6 + P[g.c * 3] * .4, P[g.c * 3 + 1] - .03, P[g.d * 3 + 2] * .6 + P[g.c * 3 + 2] * .4, .12)); B[2].set(s.x, y + .42, s.z, .34); if (!M.visible) for (const b of B) b.y = -1e4;
    light.own.draw(C.setY(y + .98));
  };
  return M;
}
