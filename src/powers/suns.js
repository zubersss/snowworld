// LIGHT. Sunbeam: the clouds open and a shaft of midday comes down where he looks; held, it goes where he looks, and the dead burn in it. Sun: a small sun grows
// over his hand while he holds it, then glides where he looks and hangs there. Round day: a round place where the hour is the other one, day by night and night by day.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, texture, mix, max, positionGeometry, cameraPosition, normalize, smoothstep, cross, varying, instanceIndex, uv, length, atan, exp, abs } from 'three/tsl';
import { uniform, uniformArray } from '../shared.js';
import { len } from '../len.js';

const MOST = 3, R = Math.random;
/** how a small sun looks: a seething disc, darker towards its edge, in a crown of slow streamers */
export function createDiscs({ scene, gusts }) {
  const at = uniformArray(Array.from({ length: MOST + 1 }, () => new THREE.Vector4(0, -1e4, 0, .1)), 'vec4'), how = uniformArray(Array.from({ length: MOST + 1 }, () => new THREE.Vector4()), 'vec4'), tick = uniform(0), { fluff, quad } = gusts, A = at.element(int(instanceIndex)), H = how.element(int(instanceIndex));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), v = normalize(A.xyz.sub(cameraPosition)), r = normalize(vec3(v.z.negate(), 0, v.x)), up = cross(r, v), s = A.w.mul(9), k = varying(H.xy);
  m.positionNode = A.xyz.add(r.mul(positionGeometry.x.mul(s))).add(up.mul(positionGeometry.y.mul(s))).sub(v.mul(A.w)); m.colorNode = Fn(() => {
    const q = uv().sub(.5).mul(9), d = length(q).toVar(), a = atan(q.y, q.x).div(6.2832), g = texture(fluff, q.mul(.22).add(vec2(tick.mul(.05), k.y))).r.mul(.6).add(texture(fluff, q.mul(.55).sub(vec2(k.y, tick.mul(.08)))).r.mul(.4)), core = smoothstep(1.04, .90, d), limb = max(float(1).sub(d.mul(d)), 0).sqrt(), ray = texture(fluff, vec2(a.mul(2).add(k.y), d.mul(.05).sub(tick.mul(.045)))).r.mul(.7).add(texture(fluff, vec2(a.mul(5).sub(k.y), d.mul(.09).sub(tick.mul(.07)))).r.mul(.5)), crown = exp(max(d.sub(.9), 0).mul(-1.25)).mul(ray.mul(1.35).add(.12)).mul(smoothstep(4.5, 2.4, d));
    return vec4(mix(vec3(9, 4.9, 1.7), mix(vec3(13, 7.2, 2.4), vec3(26, 20.5, 12.5), limb.mul(.65).add(g.mul(.7))), core), max(core, crown.mul(.55)).mul(k.x)); })();
  const o = new THREE.Mesh(quad(MOST + 1), m); o.frustumCulled = false; o.renderOrder = 96; o.visible = false; scene.add(o);
  return { o, update(dt, list) { tick.value += dt; o.visible = list.length > 0; for (let i = 0; i <= MOST; i++) { const s = list[i]; if (!s) { how.array[i].x = 0; at.array[i].y = -1e4; } else { at.array[i].set(s.x, s.y, s.z, s.r); how.array[i].set(Math.min(1, s.k * 2.5), s.seed, 0, 0); } } }, show() { o.visible = true; } };
}

export function createLight({ sound, light, ground, noise, buzz, shake, change, film, hours, discs, blaze, flames, kit, hand, zones, LEVEL }) {
  const suns = [], area = film.u.area.value; let held = null, place = null, beam = null, T = 0; const H = [0, 0, 0]; const floor = (x, z) => Math.max(LEVEL, ground.height(x, z));
  const born = (x, z, y, r, k, life) => { while (suns.length >= MOST) { const o = suns.shift(); o.l.out(); } const s = { x, y, z, vx: 0, vz: 0, r: .02, goal: r, k: 0, want: k, life, t: 0, seed: R() * 9, over: 1.9, l: light.lamps.lit({ x, y, z, r: 40, g: 29, b: 15.5, reach: 20, size: .5, restless: .015, stride: .5, k: 0 }) }; suns.push(s); return s; };
  /** how far the dead are kept off by one */
  const bite = s => (2.4 + s.r * 9) * Math.min(1, s.k * 1.3);
  const clear = (s, x, z, d) => { const w = s.l.wall; if (!w) return true; const n = w.near.length, i = Math.floor(((Math.atan2(z - s.z, x - s.x) / 6.283185 + 1) % 1) * n) % n; return w.near[i] > d - .4 || w.high[i] < s.y - 1; };
  const S = {
    id: 'light', tint: [1.55, 1.22, .72], suns, get place() { return place; }, get lit() { return suns.length > 0 || !!beam || (place?.day && place.k > .1); },
    keys: [
      { name: 'Sunbeam', icon: 'ray', cost: .07, drain: .10, down(a) { S.ray(a); const y = floor(a.ax, a.az); sound.sun(.9, 1.5); flames.cloud(0, a.ax, a.az, beam.r * .5, 3, .8, 1, 1.8, .5); change.stamp(a.ax, a.az, beam.r, { melt: .35, freeze: -1, core: .5 }); noise.add(.3, a.ax, a.az); return 1; },
        hold(dt, c, a) { const b = beam; if (!b) return; b.left = .8; const k = Math.min(1, dt * 4.5); b.x += (a.ax - b.x) * k; b.z += (a.az - b.z) * k; b.goal = a.size * (.13 + .09 * c); b.want = 1 + c * .7; shake(.02 + .03 * c); noise.add(dt * .12, b.x, b.z); }, up() { if (beam) beam.left = Math.min(beam.left, .5); return 0; } },
      { name: 'Sun', icon: 'sun', cost: .05, send: .15, down(a) { hand(1, H); held = born(H[0] + a.dx * .5, H[2] + a.dz * .5, H[1] + .8, .05, .3, 1e9); held.over = null; sound.sun(.9, 1); return 0; },
        hold(dt, c, a) { const s = held; if (!s) return; hand(1, H); const k = Math.min(1, dt * 9); s.x += (H[0] + a.dx * (.55 + s.r) - s.x) * k; s.z += (H[2] + a.dz * (.55 + s.r) - s.z) * k; s.y += (H[1] + .55 + c * .7 - s.y) * k; s.goal = .07 + (.10 + a.size * .015) * c; s.want = .35 + c * (.85 + a.size * .036); shake(.015 + .03 * c); noise.add(dt * .06, s.x, s.z); },
        up(c, a) { const s = held; if (!s) return 0; held = null; s.goal = Math.max(s.goal, .10 + a.size * .004 + c * (.06 + a.size * .012)); s.want = Math.max(s.want, .5 + a.size * .012); s.over = 1.9 + s.goal * 3 + c * 1.1; s.life = 12 + 24 * c; const v = 8 + c * 8; s.vx = a.dx * v; s.vz = a.dz * v; s.led = true; s.gx = a.ax; s.gz = a.az; for (const o of suns) if (o !== s) o.led = false; sound.sun(.6, 1.8); buzz([12, 20, 24]); return 1; }, off() { if (held) S.swallow(held); } },
      { name: 'Round day', icon: 'day', cost: .16, down(a) { const day = hours.t > .5; place = { x: a.x + a.dx * Math.min(a.far, a.size * .5), z: a.z + a.dz * Math.min(a.far, a.size * .5), r: .5, goal: Math.max(8, a.size * .8), k: 0, day, left: 30, y: 0 }; place.y = floor(place.x, place.z); this.name = day ? 'Round day' : 'Round night'; sound.sun(1, day ? .8 : .5); return 1.2; }, hold(dt, c, a) { if (place) { place.goal = Math.max(8, a.size * (.8 + .5 * c)); place.left = 30 + 20 * c; } }, up() { return 0; } },
    ],
    get beam() { return beam; }, ray(a) { if (beam) { beam.x = a.ax; beam.z = a.az; beam.left = .8; return; } beam = { x: a.ax, z: a.az, r: a.size * .08, goal: a.size * .13, k: 0, want: 1, left: .8, t: 0, l: light.lamps.lit({ x: a.ax, y: floor(a.ax, a.az) + 4, z: a.az, r: 64, g: 50, b: 30, reach: 30, size: 1, restless: .02, stride: .5, k: 0 }) }; },
    /** daylight that these make or take away at a place, on top of what the sky gives */
    day(x, z, sky) { let v = sky; if (place && place.k > .3 && len(x - place.x, z - place.z) < place.r * .95) v = place.day ? Math.max(v, place.k) : v * (1 - place.k); for (const s of suns) { const d = len(x - s.x, z - s.z), h = bite(s); if (d < h && clear(s, x, z, d)) v = Math.max(v, Math.min(1, (1 - d / h) * 2.2)); } if (beam && beam.k > .2 && len(x - beam.x, z - beam.z) < beam.r * 1.15) v = Math.max(v, 1.6 * beam.k); return v; },
    /** is he hidden in a night of his own making? */
    dark: (x, z) => place && !place.day && place.k > .4 && len(x - place.x, z - place.z) < place.r * .9,
    swallow(s) { const i = suns.indexOf(s); if (i >= 0) suns.splice(i, 1); s.l.out(); if (held === s) held = null; },
    update(dt, t, a) {
      if (beam) { const b = beam; b.t += dt; b.left -= dt; b.r += (b.goal - b.r) * Math.min(1, dt * 8); b.k += ((b.left > 0 ? b.want : 0) - b.k) * Math.min(1, dt * (b.left > 0 ? 14 : 6)); const y = floor(b.x, b.z); Object.assign(b.l, { x: b.x, y: y + 2 + b.r, z: b.z, k: b.k * (.9 + b.r * .22), size: .6 + b.r * .5, reach: 26 + b.r * 5 }); kit.shaft(b.x, y, b.z, b.r, b.k); b.beat = (b.beat ?? 0) - dt; if (b.beat < 0 && b.left > 0) { b.beat = .12; change.stamp(b.x, b.z, b.r * 1.1, { melt: .10, freeze: -.5, core: .5 }); blaze.warm(b.x, b.z, b.r * .8, .06 * b.k); if (R() < .4) flames.puff(0, b.x + (R() - .5) * b.r, y + .2, b.z + (R() - .5) * b.r, 0, .7, 0, .5, 1.6, .35); } if (b.left < 0 && b.k < .03) { b.l.out(); beam = null; } }
      for (const s of suns) if (s.led) { const X = a.ax - s.x, Z = a.az - s.z, l = len(X, Z) || 1, v = Math.min(9, l * 1.4), k = Math.min(1, dt * 2.2); s.vx += (X / l * v - s.vx) * k; s.vz += (Z / l * v - s.vz) * k; if (s.life < 6 || s.t > 14) s.led = false; }
      T += dt; for (let i = suns.length - 1; i >= 0; i--) { const s = suns[i]; s.t += dt; if (s !== held) s.life -= dt; const end = s.life < 2.5 ? Math.max(0, s.life / 2.5) : 1, q = Math.min(1, dt * 5); s.r += (s.goal * (.35 + .65 * end) - s.r) * q; s.k += (s.want * end * end - s.k) * Math.min(1, dt * (s.t < 1 ? 7 : 4)); if (s !== held) { const y = floor(s.x, s.z) + s.over + Math.sin(T * .9 + s.seed) * .09; s.y += (y - s.y) * Math.min(1, dt * 2.6); } s.x += s.vx * dt; s.z += s.vz * dt; if (!s.led && s !== held) { const f = Math.exp(-dt * 1.1); s.vx *= f; s.vz *= f; } if (Math.abs(s.x) > 168 || Math.abs(s.z) > 168) s.life = Math.min(s.life, .5); Object.assign(s.l, { x: s.x, y: s.y, z: s.z, k: s.k, size: .25 + s.r, reach: 16 + s.k * 13 }); if (s.life <= 0) S.swallow(s); }
      discs.update(dt, suns); const p = place; if (p) { p.left -= dt; p.r += (p.goal - p.r) * Math.min(1, dt * 2.6); const want = p.left > 1.5 ? 1 : Math.max(0, p.left / 1.5); p.k += (want - p.k) * Math.min(1, dt * 3.5); area.set(p.x, p.y, p.z, p.r); film.u.areaK.value = p.day ? p.k : -p.k; if (p.left <= 0 && p.k < .02) { place = null; film.u.areaK.value = 0; } }
    },
    clear() { for (const s of suns) s.l.out(); suns.length = 0; held = place = null; beam?.l.out(); beam = null; film.u.areaK.value = 0; discs.update(0, suns); },
  }; return S;
}
