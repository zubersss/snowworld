// What is seen of gravity: rings of pressed snow running outward, the edge of a place where weight is different, bent air, and a hanging ball of water.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, texture, mix, max, min, positionGeometry, cameraPosition, normalize, smoothstep, sin, cos, dot, varying, instanceIndex, length, abs, reflect, normalLocal, fract } from 'three/tsl';
import { uniform, uniformArray } from '../shared.js';

const WAVES = 6, FIELDS = 3, V = new THREE.Vector3();
export function createWeight({ scene, sky, light, ground, film, gusts, camera }) {
  const { fluff } = gusts, tick = uniform(0), floor = p => texture(ground.heightTex, ground.mapUV(p)).level(0).r.max(.06), tau = Math.PI * 2, mat = o => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, ...o });
  // rings on the ground: the first six run outward and fade, the last three stand round a field
  const N = WAVES + FIELDS, at = uniformArray(Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4'), how = uniformArray(Array.from({ length: N }, () => new THREE.Vector4()), 'vec4');      // at: x, z, radius, strength. how: width, height of the curtain, kind, -
  const seg = 72, pos = [], idx = []; for (let i = 0; i <= seg; i++) for (const s of [0, 1, 2]) pos.push(i / seg, s, 0); for (let i = 0; i < seg; i++) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  const e = new THREE.InstancedBufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); e.setIndex(idx); e.instanceCount = N;
  const A = at.element(int(instanceIndex)), H = how.element(int(instanceIndex)), a = positionGeometry.x.mul(tau), row = positionGeometry.y, r = A.z.add(row.min(1).sub(1).mul(H.x)), xz = A.xy.add(vec2(sin(a), cos(a)).mul(r)), top = max(row.sub(1), 0), c = vec3(xz.x, floor(xz).add(.06).add(top.mul(H.y)), xz.y), p = varying(c), q = varying(vec4(positionGeometry.x, row, H.z, A.w)), m = mat({ side: THREE.DoubleSide });
  m.positionNode = mix(vec3(0, -1e4, 0), c, A.w.greaterThan(.004).select(float(1), float(0))); m.colorNode = Fn(() => {
    const inner = q.y.min(1), up = q.y.sub(1).max(0), n = texture(fluff, vec2(q.x.mul(9), up.mul(.5).add(inner.mul(.3)).sub(tick.mul(q.z.mul(.5).add(.12))))).r, heavy = q.z.sub(1).max(0), tint = mix(vec3(.62, .55, 1.25), vec3(.42, .20, .62), heavy.min(1)), wave = inner.mul(inner).mul(float(1).sub(up)).mul(n.mul(.8).add(.35)), edge = smoothstep(.10, 0, abs(q.y.sub(1))), a2 = select2(q.z.lessThan(-.5), wave.mul(.55), edge.mul(.55).add(up.oneMinus().mul(step1(q.y)).mul(n).mul(.30)).add(inner.pow(6).mul(.12).mul(up.oneMinus())));
    return vec4(mix(mix(tint, vec3(.9, .92, 1.1), smoothstep(-.5, -.6, q.z)).mul(light.u.level.mul(.75).add(.12)).mul(1.5), sky.colour(p), sky.amount(p)), a2.mul(q.w)); })();
  const rings = new THREE.Mesh(e, m); rings.frustumCulled = false; rings.renderOrder = 94; rings.visible = false; scene.add(rings);
  // --- a ball of water in the air ---------------------------------------------------------------------------------------
  const balls = [0, 1].map(() => {
    const u = uniform(new THREE.Vector4(0, -1e4, 0, 0)), wob = uniform(0), w = mat({ side: THREE.FrontSide, depthWrite: true }), n0 = normalize(positionGeometry), t = tick, lump = sin(n0.y.mul(3.1).add(t.mul(2.1))).mul(sin(n0.x.mul(2.7).sub(t.mul(1.7)))).mul(.6).add(sin(n0.z.mul(5.3).add(t.mul(3.3))).mul(sin(n0.x.mul(4.9).add(n0.y.mul(3)).add(t.mul(2.7)))).mul(.4)), P = u.xyz.add(n0.mul(u.w.mul(lump.mul(wob.mul(.10).add(.05)).add(1)))), wp = varying(P), nv = varying(n0), sun = varying(light.sunBaked(u.xyz, float(4)));
    w.positionNode = P; w.colorNode = Fn(() => {
      const s = nv.mul(2.2), t2 = tick.mul(.16), g = vec3(texture(fluff, s.xy.mul(.31).add(t2)).r, texture(fluff, s.yz.mul(.31).sub(t2)).r, texture(fluff, s.zx.mul(.31).add(t2.mul(1.3))).r).sub(.5), n = normalize(nv.add(g.mul(1.5))), v = normalize(cameraPosition.sub(wp)), nv2 = max(dot(n, v), 0), fres = float(1).sub(nv2).pow(4).mul(.9).add(.05), up = reflect(v.negate(), n), env = sky.colour(cameraPosition.add(vec3(up.x, abs(up.y), up.z).mul(4000))), bent = normalize(v.negate().sub(n.mul(1.15))), over = sky.colour(cameraPosition.add(vec3(bent.x, abs(bent.y).add(.02), bent.z).mul(4000))), land = light.u.level.mul(vec3(.012, .022, .032)).add(over.mul(.05)), through = mix(land, over.mul(vec3(.66, .92, 1)), smoothstep(-.16, .30, bent.y.add(g.y.mul(.35)))).mul(mix(vec3(1), vec3(.24, .46, .56), nv2.mul(nv2).mul(.85))).add(light.u.sun.mul(max(dot(bent, light.u.sunDir), 0).pow(18)).mul(.55).mul(sun)).mul(smoothstep(.30, .75, g.x.add(g.z).add(.5)).mul(.55).add(.72)), h2 = normalize(v.add(light.u.sunDir)), spec = max(dot(n, h2), 0).pow(140).mul(16).mul(sun), foam = smoothstep(.62, .9, g.x.add(g.y).add(.78));
      const lit = light.lamps.around(wp, n, float(1)); return vec4(mix(mix(through, env, fres).add(light.u.sun.mul(spec)).add(lit.mul(.10)), vec3(.5, .56, .6).mul(light.u.level), foam.mul(.35)), fres.mul(.25).add(.90)); })();
    const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 12), w); o.frustumCulled = false; o.renderOrder = 93; o.visible = false; scene.add(o); return { o, u, wob, used: false };
  });
  const waves = []; let L = film.u.lens.value, D = film.u.lensAt.value;
  return {
    rings, balls, tick,
    wave(x, y, z, r, k, inward = false) { if (waves.length >= WAVES) waves.shift(); waves.push({ x, z, r, k, t: 0, inward }); },
    ball() { const b = balls.find(b => !b.used) ?? balls[0]; b.used = true; return { set(x, y, z, r, wob) { b.u.value.set(x, y, z, r); b.wob.value = wob; b.o.visible = r > .02; }, free() { b.used = false; b.o.visible = false; } }; },
    update(dt, fields, hole, mass) {
      tick.value += dt; for (let i = waves.length - 1; i >= 0; i--) if ((waves[i].t += dt) > .75) waves.splice(i, 1);
      for (let i = 0; i < WAVES; i++) { const w = waves[i], A = at.array[i]; if (!w) { A.w = 0; continue; } const q = w.t / .75, o = w.inward ? (1 - q) ** 1.6 : 1 - (1 - q) ** 3; A.set(w.x, w.z, .3 + w.r * o, w.k * (1 - q) ** 1.3); how.array[i].set(Math.min(.3 + w.r * o, .5 + w.r * .30 * (1 - q * .5)), .10, -1, 0); }
      for (let i = 0; i < FIELDS; i++) { const f = fields[i], A = at.array[WAVES + i]; if (!f) { A.w = 0; continue; } A.set(f.x, f.z, f.r, Math.min(1, f.t * 3, Math.max(0, f.left + .3) / .6)); how.array[WAVES + i].set(Math.min(1.2, f.r), f.kind < 2 ? 1.6 - f.kind * .8 : .5, f.kind, 0); }
      rings.visible = waves.length > 0 || fields.length > 0;
      // the air bends round whatever is heavy enough
      const o = hole ?? mass; if (!o) { L.w = 0; return; } V.set(o.x, o.y, o.z); const d = V.distanceTo(camera.position); V.project(camera); if (V.z > 1 || Math.abs(V.x) > 1.6 || Math.abs(V.y) > 1.8) { L.w = 0; return; } const tan = Math.tan(camera.fov * Math.PI / 360), dying = hole && o.dying !== undefined ? Math.max(0, o.dying / .28) : 1, size = hole ? o.r * dying + (1 - dying) * .02 : .5 + o.r * .12; L.set(V.x * .5 + .5, .5 - V.y * .5, size / (2 * d * tan), hole ? 1 : Math.min(.30, o.k * (.10 + .20 * o.charge))); D.set(d, hole ? 1 : 0, camera.aspect, tick.value);
    },
    show() { rings.visible = true; for (const b of balls) { b.o.visible = true; b.u.value.set(camera.position.x, camera.position.y + 40, camera.position.z, .1); } }, hide() { rings.visible = false; for (const b of balls) b.o.visible = false; },
  };
}
const select2 = (c, a, b) => c.select(a, b), step1 = y => smoothstep(.98, 1.02, y);
