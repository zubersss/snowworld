// The weather everything shares: one wind whose gusts cross the valley as long fronts, and the mist it carries in and out.
// The same field is read by the graphics chip (branches, snow, water, mist) and by the game (his cloth, sound, later the dead).
import { len as dist3 } from '../len.js';
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, texture, dot, smoothstep, mix, exp, max } from 'three/tsl';
import { uniform } from '../shared.js';

const N = 128, LONG = 150, BROAD = 260;                    // one tile of the gust picture, in metres along and across the wind
export function createWeather() {
  let s = 31; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ease = t => t * t * (3 - 2 * t), F = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  const layer = m => { const a = new Float32Array(m * m).map(r); return (x, y) => { x = x / N * m; y = y / N * m; const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), w = ease(y - j), q = (p, o) => a[(o % m) * m + p % m]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w; }; };
  const L = [[4, .55], [8, .30], [16, .15]].map(([m, k]) => [layer(m), k]), S = [[8, .4], [16, .3], [32, .3]].map(([m, k]) => [layer(m), k]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0, w = 0; for (const [f, k] of L) v += k * f(i, j); for (const [f, k] of S) w += k * f(i, j); const o = j * N + i; F[o] = v; d[o * 4 + 1] = w * 255; d[o * 4 + 2] = 128; d[o * 4 + 3] = 255; }
  // spread evenly along every line the wind blows, so that no place in the valley is left without gusts
  for (let j = 0; j < N; j++) { const R = F.subarray(j * N, j * N + N), o = [...R.keys()].sort((a, b) => R[a] - R[b]), even = new Float32Array(N); o.forEach((i, k) => { even[i] = k / (N - 1); }); for (let i = 0; i < N; i++) R[i] = even[i] * .8 + Math.min(1, Math.max(0, (R[i] - .3) / .4)) * .2; }
  for (let o = 0; o < N * N; o++) d[o * 4] = F[o] * 255;
  const tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  // dir: where it blows to. run: how far the fronts have travelled. blow: how far the air itself has. strength: 0 still, 1 a windy day, 2 a storm
  const u = { dir: uniform(new THREE.Vector2(.93, .36)), run: uniform(0), blow: uniform(new THREE.Vector3()), strength: uniform(.6), mist: uniform(.25), top: uniform(9), smoke: uniform(new THREE.Vector2()) };
  const along = p => vec2(dot(p, u.dir), p.x.mul(u.dir.y).sub(p.y.mul(u.dir.x)));
  const gustAfter = Fn(([p, run]) => { const a = along(p); return smoothstep(.52, .86, texture(tex, vec2(a.x.sub(run).div(LONG), a.y.div(BROAD))).level(0).r); }), gust = p => gustAfter(p, u.run);       // 0 between gusts, 1 in the middle of one
  const airAfter = Fn(([p, run]) => { const g = gustAfter(p, run); return vec3(u.dir.mul(u.strength).mul(g.mul(1.25).add(.32)), g); }), air = p => airAfter(p, u.run);      // run: how far the fronts have come
  // the same on the processor
  const at = (x, y) => { x = (x % 1 + 1) % 1 * N - .5; y = (y % 1 + 1) % 1 * N - .5; const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, q = (p, o) => F[((o + N) % N) * N + (p + N) % N]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  const gustAt = (x, z) => { const D = u.dir.value, a = x * D.x + z * D.y, b = x * D.y - z * D.x, v = at((a - u.run.value) / LONG, b / BROAD), t = Math.max(0, Math.min(1, (v - .52) / .34)); return t * t * (3 - 2 * t); };
  const w = { u, tex, gust, air, airAfter, along, gustAt, t: 0, hold: null, extra: 0, gloom: 0, here: 0, ex: 0, ez: 0, goal: { strength: .6, mist: .25 }, speed: 0,
    airAt(x, z, out) { const g = gustAt(x, z), k = u.strength.value * (.32 + 1.25 * g); out[0] = u.dir.value.x * k; out[1] = u.dir.value.y * k; return g; },
    /** A caster leans on the wind: for a while it blows his way, and harder. */
    push(dx, dz, k) { w.ex = dx; w.ez = dz; w.extra = Math.max(w.extra, k); w.pushed = .25; },
    always: null,      // a whole run in another weather
    /** For a while it goes another way than it would have by itself: mist and strength are added, left: seconds */
    brew(o) { w.brewing = { mist: 0, strength: 0, left: 60, ...o }; },
    /** Fixes the weather (pictures and tests), or null to let it change by itself. */
    set(o) { w.hold = o; if (o) { u.strength.value = o.strength ?? u.strength.value; u.mist.value = o.mist ?? u.mist.value; } },
    update(dt) {
      w.t += dt; w.here += ((w.near ?? 0) - w.here) * (1 - Math.exp(-dt * 2.5)); const t = w.t, slow = (a, b) => .5 + .5 * Math.sin(t * a + b) * Math.cos(t * a * .37 + b * 2.1);
      // it breathes over minutes: mist gathers when the wind drops and is torn when it rises
      if (!w.hold) { const x = slow(.021, .6), y = slow(.0085, 2.2); w.goal.strength = .30 + .75 * x * x + .5 * Math.max(0, y - .62); w.goal.mist = Math.max(0, Math.min(1, .20 + .36 * w.gloom + .85 * y * (1.15 - .75 * x))); }
      if (w.always && !w.hold) { w.goal.mist = Math.min(1, w.goal.mist + w.always.mist); w.goal.strength += w.always.strength; }
      if (w.brewing) { const b = w.brewing; b.left -= dt; if (b.left < 0 || w.hold) w.brewing = null; else { w.goal.mist = Math.max(0, Math.min(1, w.goal.mist + b.mist)); w.goal.strength = Math.max(.1, w.goal.strength + b.strength); } }
      const G = w.hold ?? w.goal, k = 1 - Math.exp(-dt * .35); { const s = u.strength.value - (w.was ?? 0); u.strength.value += ((G.strength ?? s) - s) * k; } u.mist.value += ((G.mist ?? u.mist.value) - u.mist.value) * k * .5;
      const a = .37 + .22 * Math.sin(t * .013) + .10 * Math.sin(t * .041 + 1), D = u.dir.value; w.pushed = Math.max(0, (w.pushed ?? 0) - dt); if (!w.pushed) w.extra *= Math.exp(-dt * .5); const e = Math.min(1, w.extra), wx = Math.cos(a) * (1 - e) + w.ex * e, wz = Math.sin(a) * (1 - e) + w.ez * e, turn = Math.min(1, dt * 1.6); D.x += (wx - D.x) * turn; D.y += (wz - D.y) * turn; const len = dist3(D.x, D.y) || 1; D.x /= len; D.y /= len; u.strength.value += (w.extra * 1.3 - (w.was ?? 0)); w.was = w.extra * 1.3; w.speed = 3 + 7.5 * u.strength.value; u.run.value = (u.run.value + w.speed * dt) % LONG; const q = u.strength.value * (1.1 + 3.0 * w.here) + .25; const b = u.blow.value; b.x += D.x * q * dt; b.z += D.y * q * dt; b.y -= dt * (.42 + .1 * u.strength.value);
    },
  };
  return w;
}
