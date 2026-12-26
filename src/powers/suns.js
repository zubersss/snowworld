// LIGHT. Tap: a small sun hangs where he looks; it lights the place and throws shadows, and the dead will not stand in it. Hold: it grows, brighter and wider.
// Slide: it is sent gliding, led by the thumb. Two taps, the second held: a round place where the hour is the other one, day in the night or night in the day.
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

export function createLight({ sound, light, ground, noise, buzz, shake, change, film, hours, discs, blaze, LEVEL }) {
  const suns = [], area = film.u.area.value; let held = null, led = null, place = null, holding = false, T = 0; const floor = (x, z) => Math.max(LEVEL, ground.height(x, z));
  const born = (x, z, y, r, k, life) => { while (suns.length >= MOST) { const o = suns.shift(); o.l.out(); } const s = { x, y, z, vx: 0, vz: 0, r: .02, goal: r, k: 0, want: k, life, t: 0, seed: R() * 9, over: 1.9, l: light.lamps.lit({ x, y, z, r: 40, g: 29, b: 15.5, reach: 20, size: .5, restless: .015, stride: .5, k: 0 }) }; suns.push(s); return s; };
  /** how far the dead are kept off by one */
  const bite = s => (2.4 + s.r * 9) * Math.min(1, s.k * 1.3);
  const clear = (s, x, z, d) => { const w = s.l.wall; if (!w) return true; const n = w.near.length, i = Math.floor(((Math.atan2(z - s.z, x - s.x) / 6.283185 + 1) % 1) * n) % n; return w.near[i] > d - .4 || w.high[i] < s.y - 1; };
  const S = {
    id: 'light', tint: [1.55, 1.22, .72], cost: .42, drain: 2.6, suns, get place() { return place; }, get lit() { return suns.length > 0 || (place?.day && place.k > .1); },
    tap({ ax, az, size }) { const p = .5 + Math.min(1, size / 20); born(ax, az, floor(ax, az) + 1.3, .11 + size * .009, .30 + size * .022, 13 + size * .3); sound.sun(.6, 1.5); return p * .5; },
    hold(a, second) { if (second) { const day = hours.t > .5; if (place) place.left = 0; S.old = place; place = { x: a.ax, z: a.az, r: .5, goal: Math.max(7, a.size * .75), k: 0, day, left: 30, y: floor(a.ax, a.az) }; holding = true; sound.sun(1, day ? .8 : .5); return; } held = born(a.ax, a.az, floor(a.ax, a.az) + 1.2, .12, .3, 1e9); sound.sun(.9, 1); },
    grow(dt, charge, a) {
      if (holding && place) { place.r = Math.min(place.goal, place.r + dt * (3 + place.goal * .8)); shake(.03); return; } const s = held; if (!s) return; const k = Math.min(1, dt * 1.6); s.x += (a.ax - s.x) * k; s.z += (a.az - s.z) * k; s.goal = .13 + (.09 + a.size * .020) * charge; s.want = .40 + charge * (.75 + a.size * .032); s.over = 1.9 + s.goal * 3 + charge * 1.1; s.charge = charge; shake(.015 + .03 * charge); noise.add(dt * .06, s.x, s.z); if (charge > .5 && R() < dt * 6) change.stamp(s.x + (R() - .5) * s.goal * 5, s.z + (R() - .5) * s.goal * 5, 1 + s.goal * 5, { melt: .05, core: .2 });
    },
    release(charge) { if (holding) { holding = false; return; } if (held) { held.life = 9 + 20 * charge; held = null; buzz(14); } },
    slide(charge, a, dx, dz) { if (holding) return null; const s = held ?? suns.at(-1); if (!s) return null; const l = len(dx, dz) || 1, v = 7 + charge * 8; s.vx = dx / l * v; s.vz = dz / l * v; s.life = Math.min(s.life, 10 + 18 * charge); led = s; held = null; sound.sun(.5, 1.8); buzz([12, 20, 24]); return 'send'; },
    steer(dt, dx, dz) { const s = led; if (!s) return; const l = len(dx, dz) || 1, k = Math.min(1, dt * 2); s.vx += (dx / l * 7 - s.vx) * k; s.vz += (dz / l * 7 - s.vz) * k; },
    end() { led = null; holding = false; },
    /** daylight that these make or take away at a place, on top of what the sky gives */
    day(x, z, sky) { let v = sky; if (place && place.k > .3 && len(x - place.x, z - place.z) < place.r * .95) v = place.day ? Math.max(v, place.k) : v * (1 - place.k); for (const s of suns) { const d = len(x - s.x, z - s.z), h = bite(s); if (d < h && clear(s, x, z, d)) v = Math.max(v, Math.min(1, (1 - d / h) * 2.2)); } return v; },
    /** is he hidden in a night of his own making? */
    dark: (x, z) => place && !place.day && place.k > .4 && len(x - place.x, z - place.z) < place.r * .9,
    swallow(s) { const i = suns.indexOf(s); if (i >= 0) suns.splice(i, 1); s.l.out(); if (held === s) held = null; if (led === s) led = null; },
    update(dt) {
      T += dt; for (let i = suns.length - 1; i >= 0; i--) { const s = suns[i]; s.t += dt; if (s !== held) s.life -= dt; const end = s.life < 2.5 ? Math.max(0, s.life / 2.5) : 1, q = Math.min(1, dt * 5); s.r += (s.goal * (.35 + .65 * end) - s.r) * q; s.k += (s.want * end * end - s.k) * Math.min(1, dt * (s.t < 1 ? 7 : 4)); const y = floor(s.x, s.z) + s.over + Math.sin(T * .9 + s.seed) * .09; s.y += (y - s.y) * Math.min(1, dt * 2.6); s.x += s.vx * dt; s.z += s.vz * dt; if (s !== led) { const f = Math.exp(-dt * 1.1); s.vx *= f; s.vz *= f; } if (Math.abs(s.x) > 168 || Math.abs(s.z) > 168) s.life = Math.min(s.life, .5); Object.assign(s.l, { x: s.x, y: s.y, z: s.z, k: s.k, size: .25 + s.r, reach: 16 + s.k * 13 }); if (s.life <= 0) S.swallow(s); }
      discs.update(dt, suns); if (S.old) { S.old = null; } const p = place; if (p) { if (!holding) p.left -= dt; const want = p.left > 1.5 ? 1 : Math.max(0, p.left / 1.5); p.k += (want - p.k) * Math.min(1, dt * 3.5); area.set(p.x, p.y, p.z, p.r); film.u.areaK.value = p.day ? p.k : -p.k; if (p.left <= 0 && p.k < .02) { place = null; film.u.areaK.value = 0; } }
    },
    clear() { for (const s of suns) s.l.out(); suns.length = 0; held = led = place = null; holding = false; film.u.areaK.value = 0; discs.update(0, suns); },
  }; return S;
}
