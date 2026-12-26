// How fire lives here. Wet snow burns badly: it melts, what is under it dries, and only then it catches. From there it goes by itself through dry
// plants and with the wind, never further than 50 m from where it was lit, and dies where there is nothing left. Worked out by the metre, ten times a second.
import { len } from '../len.js';
import { FIRES, OWN } from './flames.js';

const FUEL = { hero: 9, oak: 8, ash: 8, maple: 8, fir: 11, fir2: 8, bush: 4.5, shrub: 3.4, tussock: 2.4, tuft: 1.5, fern: 1.6, stick: 3, root: 4, stump: 4.5, litter: 1.1, burnt: 2, post: 1.2 }, HALF = 176, FAR = 50, R = Math.random;
export function createBlaze({ ground, things, change, flames, light, weather, water, LEVEL }) {
  const N = change.side, fuel0 = new Float32Array(N * N), tall = new Float32Array(N * N), roof = new Float32Array(N * N), fuel = new Float32Array(N * N), dry = new Float32Array(N * N), heat = new Float32Array(N * N), lit = new Uint8Array(N * N), root = new Int32Array(N * N), awake = new Set(), roots = [], plants = new Map(), trees = new Set(); let carry = 0, fires = 0, total = 0;
  for (const [kind, [from, n]] of Object.entries(things.place.items)) { const f = FUEL[kind] ?? FUEL[kind.replace(/[_\d].*$/, '')]; if (!f) continue; const k = things.KINDS[kind], big = f > 7; for (let i = from; i < from + n; i++) { const [x, y, z, , sc] = things.homeOf(i), c = change.index(x, z), r = big ? Math.min(2, .6 * sc) : Math.min(1.4, k.r * .5 * sc); if (c < 0) continue; if (!plants.has(c)) plants.set(c, []); plants.get(c).push(i); if (big) trees.add(i); for (let q = -Math.ceil(r); q <= r; q++) for (let w = -Math.ceil(r); w <= r; w++) { const j = change.index(x + q, z + w); if (j < 0 || len(q, w) > r + .3) continue; fuel0[j] = Math.max(fuel0[j], f * (.8 + .2 * sc)); tall[j] = Math.max(tall[j], Math.min(9, k.h * sc * (big ? .55 : .9))); } } }
  for (const h of things.houses) for (let q = -7; q <= 7; q++) for (let w = -5; w <= 5; w++) { const a = -(things.place.houses[things.houses.indexOf(h)].turn) * Math.PI / 180, x = h.at.x + q * Math.cos(a) + w * Math.sin(a), z = h.at.z + w * Math.cos(a) - q * Math.sin(a), j = change.index(x, z); if (j >= 0) { fuel0[j] = 14; tall[j] = 2.6; roof[j] = 3.0 + 4.3 * Math.max(0, 1 - Math.abs(w) / 4.8); } }      // thatch and old timber
  for (let j = 0; j < N * N; j++) if (!fuel0[j]) fuel0[j] = .32;            // grass under the snow
  fuel.set(fuel0); const mid = i => [i % N + .5 - HALF, Math.floor(i / N) + .5 - HALF], wetness = (x, z) => LEVEL - ground.height(x, z), slots = new Map(), taken = Array(FIRES - OWN).fill(null), glow = [], lamps = [];
  const steam = (x, z, k) => { flames.puff(0, x, Math.max(LEVEL, ground.height(x, z)) + .2, z, (R() - .5) * .8, .8 + R() * k, (R() - .5) * .8, .7 + R() * k, 1.4 + R() * 1.6, .8); S.onsteam?.(x, z, k); };
  const out = i => { if (lit[i]) { lit[i] = 0; fires--; } heat[i] *= .15; };
  const S = {
    get burning() { return fires; }, get total() { return total; }, lit, heat, fuel, dry, awake, plants, big: trees,
    heatAt: (x, z) => { const i = change.index(x, z); return i < 0 ? 0 : lit[i] ? Math.max(1, heat[i]) : heat[i]; }, litAt: (x, z) => { const i = change.index(x, z); return i >= 0 && lit[i] > 0; },
    /** Heat poured on a round place. k = 1 is a second in a big fire. */
    warm(x, z, r, k, from = null) {
      let o = from ?? roots.findIndex(q => len(q[0] - x, q[1] - z) < 6); if (o < 0) { roots.push([x, z]); o = roots.length - 1; } let boiled = 0; const m = Math.max(.6, r);
      for (let j = Math.floor(z - m); j <= z + m; j++) for (let i = Math.floor(x - m); i <= x + m; i++) { const X = i + .5, Z = j + .5, d = len(X - x, Z - z) / m, c = change.index(X, Z); if (d > 1 || c < 0) continue; const w = wetness(X, Z), q = k * (1 - d * d * .7); if (w > .03) { boiled++; continue; } heat[c] = Math.min(6, heat[c] + q); if (!lit[c]) root[c] = o; awake.add(c); }
      if (boiled) { water.flood.stir(x, z, m, 0, 0); water.flood.add(x, z, m, -.25 * k); for (let n = 0; n < Math.min(4, 1 + k * boiled * .05); n++) { const a = R() * 6.283, q = Math.sqrt(R()) * m; if (wetness(x + Math.sin(a) * q, z + Math.cos(a) * q) > .02) steam(x + Math.sin(a) * q, z + Math.cos(a) * q, 1.6); } } return boiled;
    },
    /** Water on it, or cold: goes out in steam. Returns how many metres of fire it drowned. */
    wet(x, z, r, k = 1, quiet = false) { let n = 0; for (const c of awake) { const [X, Z] = mid(c); if (len(X - x, Z - z) > r + .5) continue; if (lit[c]) { n++; if (!quiet && R() < .5) steam(X, Z, 1.4); } else if (!quiet && heat[c] > .6 && R() < .1) steam(X, Z, .8); out(c); heat[c] = 0; dry[c] = Math.max(0, dry[c] - k); change.stamp(X, Z, 1, { glow: -1 }); } return n; },
    /** A gust: big fires roar up and run with it, small ones go out. */
    fan(x, z, dx, dz, wide, reach, force) { const small = fires < 5 + force * 5; for (const c of awake) { const [X, Z] = mid(c), a = (X - x) * dx + (Z - z) * dz, s = Math.abs((X - x) * dz - (Z - z) * dx); if (a < -1 || a > reach || s > wide + a * .42) continue; if (small && lit[c] && fuel[c] < 6) { out(c); heat[c] = 0; flames.puff(2, X, ground.height(X, Z) + .3, Z, dx * 3, .8, dz * 3, .8, 1.8, .8); continue; } if (lit[c]) for (let q = 1; q < 3 + force * 2; q++) { const j = change.index(X + dx * q, Z + dz * q); if (j >= 0 && wetness(X + dx * q, Z + dz * q) < .02) { heat[j] = Math.min(4, heat[j] + force * .7 / q); if (!lit[j]) root[j] = root[c]; awake.add(j); } } } return small; },
    /** every fire within reach goes out */
    snuff(x, z, r) { let n = 0; for (const c of awake) { const [X, Z] = mid(c); if (len(X - x, Z - z) < r) { if (lit[c]) { n++; flames.puff(2, X, ground.height(X, Z) + .4, Z, (x - X) * .2, 1.4, (z - Z) * .2, .9, 2.2, .7); } out(c); heat[c] = 0; } } change.stamp(x, z, r, { glow: -1, core: .8 }); return n; },
    tick(dt) {
      const W = weather.air ? weather : null, air = [0, 0], damp = .10 * (weather.u.mist.value ?? 0); total = 0; let budget = 90;
      for (const c of awake) {
        const [x, z] = mid(c), t = heat[c]; if (!lit[c]) { heat[c] = t * Math.exp(-dt * .55); if (t < .06) { awake.delete(c); continue; } }
        if (change.cells.thaw[c] < .98 && t > .12) { const m = Math.min(.5, t * dt * .9); if (budget-- > 0) change.stamp(x, z, 1.15, { melt: m, core: .2 }); if (R() < .015 * t) steam(x, z, .5); } else if (dry[c] < 1) dry[c] = Math.min(1, dry[c] + t * dt * .55);
        if (!lit[c]) { if (t > .95 && dry[c] > .9 && fuel[c] > .05 && fires < 520 && change.cells.char[c] < .95) { const q = roots[root[c]]; if (!q || len(q[0] - x, q[1] - z) < FAR) { lit[c] = 1; fires++; S.oncatch?.(x, z, fuel[c]); } } continue; }
        // burning: eats what is there, blackens it, and warms its neighbours, most of all those the wind points at and those uphill
        const rate = fuel0[c] < 1 ? .11 : .22 + fuel0[c] * .012; fuel[c] -= rate * dt; heat[c] = Math.min(4, Math.max(heat[c], 1.1 + Math.min(1.6, fuel0[c] * .22)) + dt * .1); total += Math.min(1, fuel0[c] * .3); if (R() < dt * 2.2 && budget-- > 0) change.stamp(x, z, 1.05, { burn: .20, melt: .10, glow: .22, core: .25 }); for (const i of plants.get(c) ?? []) things.touch(i, dt * (fuel0[c] > 7 ? .075 : .20), 1);
        W.airAt(x, z, air); const strong = .20 + Math.min(1, fuel0[c] * .13) * .85, y = ground.height(x, z); for (let q = -1; q <= 1; q++) for (let w = -1; w <= 1; w++) { if (!q && !w) continue; const j = change.index(x + q, z + w); if (j < 0 || lit[j]) continue; const l = q && w ? .7 : 1, up = (ground.height(x + q, z + w) - y) * .35, blow = (air[0] * q + air[1] * w) * l; if (wetness(x + q, z + w) > .02) continue; heat[j] = Math.min(3, heat[j] + dt * strong * l * Math.max(.05, .50 + up + blow * .85 - damp)); if (!awake.has(j)) root[j] = root[c]; awake.add(j); }
        if (fuel0[c] > 6 && R() < dt * .10 * (1 + len(air[0], air[1]))) { const a = R() * 6.283, d = 2 + R() * 5, X = x + Math.sin(a) * d + air[0] * 4, Z = z + Math.cos(a) * d + air[1] * 4, j = change.index(X, Z); if (j >= 0 && wetness(X, Z) < 0) { heat[j] = Math.min(3, heat[j] + 1.2); if (!lit[j]) root[j] = root[c]; awake.add(j); } }      // a burning branch comes down over there
        if (fuel[c] <= 0) { out(c); fuel[c] = 0; heat[c] = .5; change.stamp(x, z, 1.1, { burn: .5, glow: .35, core: .3 }); for (const i of plants.get(c) ?? []) things.touch(i, 1, 1); }
      }
    },
    /** gathers the burning metres into at most thirty fires to be seen, nearest first, each keeping its place */
    gather(x, z) {
      const g = new Map(); for (const c of awake) { if (!lit[c]) continue; const i = c % N, j = Math.floor(c / N), key = (j >> 1) * N + (i >> 1); let q = g.get(key); if (!q) g.set(key, q = { n: 0, x: 0, z: 0, h: 0, f: 0, up: 0 }); const [X, Z] = mid(c); q.n++; q.x += X; q.z += Z; q.h = Math.max(q.h, tall[c]); q.up += roof[c]; q.f += Math.min(1, fuel[c] / Math.max(.3, fuel0[c]) * 3); }
      const list = [...g].map(([key, q]) => ({ key, n: q.n, x: q.x / q.n, z: q.z / q.n, h: q.h, up: q.up / q.n, f: q.f / q.n, d: len(q.x / q.n - x, q.z / q.n - z) })).sort((a, b) => a.d - b.d).slice(0, FIRES - OWN - glow.length), keep = new Set(list.map(q => q.key)); for (const [k, i] of slots) if (!keep.has(k)) { slots.delete(k); taken[i].want = 0; taken[i].left = 1; taken[i].key = null; }
      for (const q of list) { let i = slots.get(q.key); if (i === undefined) { i = taken.findIndex((s, n) => n >= glow.length && (!s || (!s.key && s.k < .05))); if (i < 0) continue; slots.set(q.key, i); taken[i] = { k: 0, want: 1, h: .3, ...q }; } const s = taken[i]; s.key = q.key; s.x = q.x; s.z = q.z; s.want = .35 + .65 * q.f; s.r = .55 + .22 * q.n; s.top = .55 + q.n * .10 + Math.min(4.6, q.h * .8); s.y = ground.height(q.x, q.z) + q.up; }
      // its light: up to four lamps, each in the middle of a stretch of fire
      const L = []; for (const q of list) { const b = L.find(o => len(o.x / o.w - q.x, o.z / o.w - q.z) < 7.5), w = q.n * q.f * (1 + q.h * .3); if (b) { b.x += q.x * w; b.z += q.z * w; b.w += w; b.h = Math.max(b.h, q.h); } else if (L.length < 4) L.push({ x: q.x * w, z: q.z * w, w, h: q.h + q.up * 4 }); } S.spots = L.map(o => ({ x: o.x / o.w, z: o.z / o.w, w: o.w, h: o.h })); S.near = list[0]?.d ?? 99;
    },
    /** fires that never go out: the pits in the yard */
    hearth(x, y, z) { taken[glow.length] = { key: -1, x, y, z, r: .30, h: .75, top: .75, k: .8, want: .8, hearth: true }; glow.push(1); },
    show(dt, at, how, n) { for (let i = 0; i < n; i++) { const s = taken[i], h = how[i]; if (!s) { h.x = h.z = 0; continue; } s.k += (s.want - s.k) * Math.min(1, dt * (s.want > s.k ? 3.2 : 1.6)); s.h += (s.top - s.h) * Math.min(1, dt * 1.6); at[i].set(s.x, s.y, s.z, s.r); h.x = s.k; h.y = s.h * (.55 + .45 * s.k); h.z = s.hearth ? .22 : Math.min(1, .35 + s.top * .16) * Math.max(s.k, s.left ? .5 * (s.left = Math.max(0, s.left - dt * .22)) : 0); if (!s.key && s.k < .03 && !s.left) { taken[i] = null; at[i].y = -1e4; } } },
    update(dt, x, z) {
      carry += dt; if (carry > .1) { if (awake.size) S.tick(Math.min(.2, carry)); S.gather(x, z); carry = 0; }
      const L = S.spots ?? []; for (let i = 0; i < 4; i++) { const o = L[i]; let l = lamps[i]; if (o && !l) l = lamps[i] = light.lamps.lit({ x: o.x, y: 2, z: o.z, r: 46, g: 14.5, b: 2.7, reach: 38, size: 1.2, restless: .2, stride: .8, k: 0 }); if (!l) continue; const w = o ? Math.min(2.4, .35 + Math.sqrt(o.w) * .22) : 0; l.k += (w - l.k) * Math.min(1, dt * 3); if (o) { const q = Math.min(1, dt * 2.5); l.x += (o.x - l.x) * q; l.z += (o.z - l.z) * q; l.y = ground.height(l.x, l.z) + 1.1 + o.h * .25; } else if (l.k < .02) { l.out(); lamps[i] = null; } }
    },
    clear() { awake.clear(); lit.fill(0); heat.fill(0); dry.fill(0); fuel.set(fuel0); fires = 0; roots.length = 0; for (const [, i] of slots) taken[i] = null; slots.clear(); for (let i = glow.length; i < taken.length; i++) taken[i] = null; S.spots = []; for (let i = 0; i < 4; i++) { lamps[i]?.out(); lamps[i] = null; } },
  };
  return S;
}
