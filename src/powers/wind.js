// WIND. Gust: a blast that runs where he looks; held, blast follows blast and the whole valley's wind leans that way. Whirlwind: grows while held, then walks to
// wherever he looks for twelve seconds. Burst: everything round him is thrown back.
import { len } from '../len.js';
export function createWind({ gusts, weather, sound, fx, flood, flames, ground, marks, noise, zones, buzz, shake, gravityFx }) {
  const E = gusts.eye.value, K = gusts.lean.value, R = Math.random; let w = null, stream = null;
  const blow = (a, p, wide = 1) => { const g = gusts.cast(a.x + a.dx * .5, a.z + a.dz * .5, a.dx, a.dz, p); g.width = Math.max(1.3, a.size * .22 * wide); g.reach = 24 + a.size * 1.5; sound.blast(p); return g; };
  const ring = (a, p, r) => { gusts.burst(a.x, a.z, p, r); const y = ground.height(a.x, a.z); gravityFx.wave(a.x, y, a.z, r * .8, .5 + p * .25); for (let i = 0; i < 12; i++) { const q = i / 12 * 6.283 + R() * .4, X = a.x + Math.sin(q) * 1.4, Z = a.z + Math.cos(q) * 1.4; flames.puff(1, X, ground.height(X, Z) + .3, Z, Math.sin(q) * (9 + p * 5), .6 + R(), Math.cos(q) * (9 + p * 5), 1.1 + p * .6, 1.1 + R() * .5, .8); } sound.blast(p * 1.1); noise.add(.7 + p * .6, a.x, a.z); shake(.25 + p * .15); };
  return {
    id: 'wind', tint: [.92, 1, 1.06],
    keys: [
      { name: 'Gust', icon: 'gust', cost: .06, drain: .07, down(a) { const p = 1 + Math.min(1.5, a.size / 14); blow(a, p); noise.add(.5 + p * .4, a.x, a.z); stream = { t: 0, next: .55 }; return p; },
        hold(dt, c, a) { const s = stream; if (!s) return; s.t += dt; s.next -= dt; const p = Math.min(2.8, 1.3 + s.t * .5); if (s.next <= 0) { s.next = .5; blow(a, p, 1.2 + s.t * .15); noise.add(.35 + p * .2, a.x, a.z); buzz(14); shake(.10 + p * .06); } weather.push(a.dx, a.dz, Math.min(1.3, s.t * .45)); }, up() { stream = null; } },
      { name: 'Whirlwind', icon: 'whirl', send: .14, down(a) { w = { x: a.ax, z: a.az, r: a.size * .12, goal: a.size * .5, vx: 0, vz: 0, force: 0, high: 2, t: 0, free: false, life: 1e9, scar: 0 }; sound.roar(.01); },
        hold(dt, c, a) { if (!w || w.free) return; w.x += (a.ax - w.x) * Math.min(1, dt * 2); w.z += (a.az - w.z) * Math.min(1, dt * 2); w.force = .8 + c * 3.6; w.r = w.goal * (.35 + .5 * c); w.high = 2 + c * (4 + w.goal * 1.9); shake(c * .06); },
        up(c) { if (!w || w.free) return 0; w.free = true; if (c < .25) { w.life = .7; return .5; } w.walk = true; w.life = 5 + 9 * c; w.r = w.goal * (.6 + .3 * c); w.force = 2.4 + 2.2 * c; w.high = 5 + w.goal * 2.3 * (.5 + .5 * c); noise.add(1 + c, w.x, w.z); buzz([30, 40, 60]); return 1.4; }, off() { if (w && !w.free) { w.free = true; w.life = .2; } } },
      { name: 'Burst', icon: 'round', round: true, cost: .12, send: .14, wide: (a, c) => 5 + a.size * .3 * (1 + c), down(a) { ring(a, 1.1 + Math.min(.8, a.size / 24), 6 + a.size * .35); return 1.2; }, up(c, a) { if (c < .3) return 0; ring(a, 1.7 + c * 1.5, 9 + a.size * .5 * (1 + c)); buzz([30, 30, 90]); return 1.8; }, off() {} },
    ],
    get storm() { return stream ? Math.min(1, stream.t / 3) : 0; }, get whirl() { return w; },
    update(dt0, t, a) {
      if (!w) { if (E.w) { E.w = 0; sound.roar(0); } return; } const dt = dt0 * Math.max(.08, zones.pace(w.x, w.z)); w.t += dt;
      if (w.free) w.life -= dt; if (w.walk) { const X = a.ax - w.x, Z = a.az - w.z, l = len(X, Z) || 1, v = 7.5 * Math.min(1, l / 3), wander = Math.sin(t * .9) * .4; const tx = (X / l - Z / l * wander) * v, tz = (Z / l + X / l * wander) * v; w.vx += (tx - w.vx) * Math.min(1, dt * 1.7); w.vz += (tz - w.vz) * Math.min(1, dt * 1.7); w.x = Math.max(-165, Math.min(165, w.x + w.vx * dt)); w.z = Math.max(-165, Math.min(165, w.z + w.vz * dt)); noise.add(dt * .5, w.x, w.z); w.scar += len(w.vx, w.vz) * dt; if (w.scar > .8) { w.scar = 0; marks.comb(w.x, w.z, Math.atan2(w.vx, w.vz), w.r * .9, 2, .7, w.t); } }
      if (w.life <= 0) { w.force *= Math.exp(-dt * 2.1); w.high *= Math.exp(-dt * .25); w.r += dt * .8; if (w.force < .04) { w = null; E.w = 0; sound.roar(0); fx.wet.value = 0; return; } }
      const near = ground.riverDist(w.x, w.z), wet = Math.max(0, Math.min(1, 1 - near / Math.max(1, w.r))); fx.wet.value += (wet - fx.wet.value) * Math.min(1, dt * 1.5);
      if (wet > .05 && w.force > 1) { const r = w.r * .7, a = t * 5; flood.add(w.x, w.z, r * .8, -1.6 * wet); flood.add(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, r * .6, 1.3 * wet, -Math.sin(a) * 60, Math.cos(a) * 60); w.spray ??= fx.stream(1, w.x, w.z, r, 1); w.spray.move(w.x, w.z, r, 1); } else if (w.spray) { w.spray.stop(); w.spray = null; }
      E.set(w.x, w.z, w.r, w.force); K.set(w.vx * .55, w.vz * .55, w.high, 0); sound.roar(Math.min(1, w.force / 3.8) * (w.walk ? 1 : .6));
    },
    clear() { if (w?.spray) w.spray.stop(); w = stream = null; E.w = 0; fx.wet.value = 0; sound.roar(0); },
  };
}
