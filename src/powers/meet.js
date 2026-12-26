// How the powers meet. They all change the same world, and mostly that is enough; here is what passes directly from one to another.
import { len } from '../len.js';
const R = Math.random;
export function createMeetings(P) {
  const { by, gusts, blaze, flames, loose, change, things, ground, light, flood, sound, noise, kit, LEVEL } = P, { wind, fire, water, gravity, ice, storm } = by, sun = by.light, tongues = []; let beat = 0, lamp = null, T = 0; const floor = (x, z) => Math.max(LEVEL, ground.height(x, z)), E = gusts.eye.value, K = gusts.lean.value;
  // the ground gives way under what stands on it: grass goes down with it, stones roll in
  const sunk = new Map(); change.ondig = p => { if (p.told !== undefined && p.depth - p.told < .16) return; p.told = p.depth; loose.wake(p.x, p.z, p.r * .9, 9, 14); for (let j = Math.floor(p.z - p.r * 1.2); j <= p.z + p.r * 1.2; j++) for (let i = Math.floor(p.x - p.r * 1.2); i <= p.x + p.r * 1.2; i++) for (const n of blaze.plants.get(change.index(i + .5, j + .5)) ?? []) { if (blaze.big.has(n)) continue; const o = things.homeOf(n), d = change.depth(o[0], o[2]); if (Math.abs((sunk.get(n) ?? 0) - d) < .04) continue; sunk.set(n, d); things.move(n, o[0], d > .9 ? -900 : o[1] - d, o[2]); } };
  change.onmend = (x, z, r) => { for (const [n] of [...sunk]) { const o = things.homeOf(n); if (len(o[0] - x, o[2] - z) < r) { sunk.delete(n); things.move(n, o[0], o[1], o[2], o[3], o[4]); } } }; blaze.taken = loose.away;
  /** pulled towards the black hole; true when it is gone into it */
  const drawn = (o, h, dt, k = 1) => { const X = h.x - o.x, Z = h.z - o.z, Y = o.y === undefined ? 0 : h.y - o.y, d = len(X, Y, Z) || .1, reach = 7 + 12 * h.k; if (d > reach) return false; const a = (20 + 40 * h.k) * (1 - d / reach) * k * dt; o.vx = (o.vx ?? 0) + X / d * a; o.vz = (o.vz ?? 0) + Z / d * a; if (o.vy !== undefined) o.vy += Y / d * a; return d < .7 + h.r; };
  return {
    clear() { sunk.clear(); for (const t of tongues) t.out(.1); tongues.length = 0; lamp?.out(); lamp = null; },
    update(dt) {
      T += dt; beat -= dt; const tick = beat < 0; if (tick) beat = .1;
      if (tick) {
        // wind on fire: a big one runs with it, a small one goes out
        for (const g of gusts.live) if (g && g.t < 3 && g.force > .5) { const from = g.told ?? -.5; g.told = g.front; if (g.all) { if (blaze.burning && g.front - from > .05) for (let i = 0; i < 8; i++) { const a = i * .785, X = Math.sin(a), Z = Math.cos(a); blaze.fan(g.x + X * Math.max(0, from), g.z + Z * Math.max(0, from), X, Z, .6 + Math.max(0, from) * .3, g.front - from + .5, g.force * .35); } for (const s of sun.suns) { const X = s.x - g.x, Z = s.z - g.z, l = len(X, Z) || 1; if (l > from && l < g.front + .5) { s.vx += X / l * g.force * 1.6; s.vz += Z / l * g.force * 1.6; } } continue; } if (blaze.burning && g.front - from > .05) blaze.fan(g.x + g.dx * from, g.z + g.dz * from, g.dx, g.dz, g.width + Math.max(0, from) * .42, g.front - from + .5, g.force * .45); for (const s of sun.suns) { const a = (s.x - g.x) * g.dx + (s.z - g.z) * g.dz; if (a > from && a < g.front + .5 && Math.abs((s.x - g.x) * g.dz - (s.z - g.z) * g.dx) < g.width + a * .42) { s.vx += g.dx * g.force * 1.6; s.vz += g.dz * g.force * 1.6; } } }
        // water on fire
        if (blaze.awake.size) { for (const b of water.bursts) blaze.wet(b.x, b.z, b.r * 1.5); for (const w of water.waves) { const n = Math.max(1, Math.round(w.wide / 1.6)); for (let j = 0; j < n; j++) { const o = ((j + .5) / n * 2 - 1) * w.wide; blaze.wet(w.x - w.dz * o, w.z + w.dx * o, 2); } } const f = water.falling; if (f?.on && f.k > .5) blaze.wet(f.x, f.z, f.r * 2.6 + .5); }
        const f = water.falling, p = fire.pyre; if (p && f?.on && len(p.x - f.x, p.z - f.z) < f.r * 2 + 1) fire.stop();
        // rain: fires die in it, hollows fill, snow turns to slush, and the dead are soaked
        for (const q of kit.rain.list) if (q.k > .1) { if (blaze.awake.size) blaze.wet(q.x, q.z, q.r * .95, .5 * q.k, R() < .6); q.drip = (q.drip ?? 0) - .1; if (q.drip < 0) { q.drip = .2; for (let i = 0; i < 2; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * Math.min(q.r, 20); flood.add(q.x + Math.sin(a) * d, q.z + Math.cos(a) * d, 1.4 + R(), .45 * q.k); } change.stamp(q.x + (R() - .5) * q.r, q.z + (R() - .5) * q.r, q.r * .45, { melt: .02 * q.k, glow: -.2, core: .1 }); } for (const b of P.crowd?.list ?? []) if (len(b.fig.x - q.x, b.fig.z - q.z) < q.r) b.wet = Math.min(1, b.wet + .06 * q.k); for (const f of [...fire.balls]) if (len(f.x - q.x, f.z - q.z) < q.r * .6 && R() < .02) fire.drown(f); }
        // a flood that runs into cold stands still as ice; fire and the sun take ice away; lightning runs along the river
        for (const s of kit.shards) if (s.t > .3 && !s.hot) { for (const h of fire.hits) if (h.p > .15 && len(h.x - s.x, h.z - s.z) < h.r + .5) { s.hot = 1; s.life = Math.min(s.life, .9); flames.puff(0, s.x, s.y + s.high * .5, s.z, 0, .8, 0, .9, 1.8, .7); break; } if (!s.hot && sun.day(s.x, s.z, 0) > .5) s.life -= .3; }
        for (const s of kit.shards) if (s.post) for (const h of gravity.hits) if (!h.hitIce && len(h.x - s.x, h.z - s.z) < h.r * .8) { s.life = Math.min(s.life, .1); loose.chunks('snow', s.x, s.z, .3, 3, 4, 3, .12); sound.shatter(.6, s.x, s.z); }
        // fire on ice and snow under a whirl, and blasts of fire on whatever lies about
        for (const h of fire.hits) if (h.hard && !h.shook) { h.shook = true; loose.wake(h.x, h.z, h.r * 1.4, .5 + h.p * .4, 14); loose.blast(h.x, h.z, h.r * 2.2, .5 + h.p * .5); }
        for (const b of water.bursts) if (!b.shook) { b.shook = true; loose.wake(b.x, b.z, b.r * 1.2, .35 + b.p * .3, 10); loose.blast(b.x, b.z, b.r * 1.8, .3 * b.p); }
      }
      // the whirlwind takes up fire and stands as a pillar of it
      const w = wind.whirl; let hot = 0; if (w && w.force > .6) { if (tick) { let n = 0; for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * w.r; n += blaze.litAt(w.x + Math.sin(a) * q, w.z + Math.cos(a) * q) ? 1 : 0; } for (const o of [fire.pyre, ...fire.runs]) if (o && len(o.x - w.x, o.z - w.z) < w.r + 1.5) n += 4; w.took = n; } w.fire = Math.max(0, Math.min(1, (w.fire ?? 0) + dt * (w.took ? .35 + w.took * .25 : -.10))); hot = w.fire * Math.min(1, w.force); }
      if (hot > .04) {
        const r = Math.max(.8, w.r * .62), y = ground.height(w.x, w.z), high = Math.min(9, w.high * .62); for (let i = 0; i < 9; i++) if (!tongues[i] || tongues[i].slot === undefined) tongues[i] = flames.lit({ x: w.x, y, z: w.z, r: .5, k: 0, h: 1, smoke: .7 });
        tongues.forEach((t, i) => { const q = i / 9, a = -T * (4.6 - q * 1.4) + i * 2.4, d = r * (.22 + .60 * q); Object.assign(t, { x: w.x + Math.sin(a) * d + (K.x ?? 0) * q * .3, z: w.z + Math.cos(a) * d + (K.y ?? 0) * q * .3, y: y + high * q, r: r * (.46 + .30 * q), h: 1.8 + r * .8 + high * .22, k: hot, vx: -Math.cos(a) * 5, vz: Math.sin(a) * 5, smoke: q > .6 ? .8 : .1 }); });
        lamp ??= light.lamps.lit({ x: w.x, y: y + 2, z: w.z, r: 56, g: 18, b: 3.4, reach: 42, size: 1.4, restless: .16, stride: .9, k: 0 }); Object.assign(lamp, { x: w.x, y: y + 1.5 + high * .3, z: w.z, k: 1.5 * hot }); if (tick) { blaze.warm(w.x, w.z, r, .32 * hot); change.stamp(w.x, w.z, r * 1.1, { melt: .3, burn: .06 * hot, glow: .2 * hot, core: .3 }); if (R() < .25) fire.hits.push({ x: w.x, z: w.z, r: r * 1.3, p: .5 * hot, t: .1 }); sound.burn(.3 + .7 * hot); } noise.add(dt * .5 * hot, w.x, w.z);
      } else if (tongues.length) { for (const t of tongues) t.out(.7); tongues.length = 0; lamp?.out(); lamp = null; if (!fire.pyre) sound.burn(0); }
      // what the black hole does to the others
      const h = gravity.hole; if (h) {
        for (let i = fire.balls.length - 1; i >= 0; i--) if (drawn(fire.balls[i], h, dt, 1.4)) { fire.drown(fire.balls[i]); gravity.eat(.6); h.k = Math.min(1.3, h.k + .15); }
        for (const s of [...sun.suns]) { if (drawn(s, h, dt, .7)) { sun.swallow(s); gravity.eat(1); h.k = Math.min(1.3, h.k + .2); } } for (const v of water.waves) { const X = h.x - v.x, Z = h.z - v.z, d = len(X, Z) || 1; if (d < 14) { v.dx += X / d * dt * 5; v.dz += Z / d * dt * 5; const m = len(v.dx, v.dz) || 1; v.dx /= m; v.dz /= m; if (d < 2) v.end = Math.min(v.end, v.t + .1); } }
        if (w) { const X = h.x - w.x, Z = h.z - w.z, d = len(X, Z) || 1; if (d < 24) { w.x += X / d * dt * 6 * (1 - d / 26); w.z += Z / d * dt * 6 * (1 - d / 26); if (d < 1.5) { w.free = true; w.life = Math.min(w.life, .1); w.force *= Math.exp(-dt * 5); } } } else { E.set(h.x, h.z, 2.4 + 3 * h.k, .5 + .7 * h.k); K.set(0, 0, .6, 0); }
      }
      // a fireball that meets the hanging water: both are gone in one white cloud
      const g = gravity.globe; if (g) for (const b of [...fire.balls]) if (len(b.x - g.x, b.y - g.y, b.z - g.z) < g.r + .8) { fire.drown(b); flames.cloud(0, g.x, g.z, g.r * 1.4, 16, 4, 2.2, 3.4, .95, g.y); sound.sizzle(1.4, 6, 0); g.size *= .6; g.r *= .75; }
    },
  };
}
