// WIND. Tap: a gust. Hold: a whirlwind that grows. Slide: a stream that builds to a storm. Hold, then slide: the whirlwind walks off, led by the thumb.
import { len } from '../len.js';
export function createWind({ gusts, weather, sound, fx, flood, ground, marks, noise, buzz, shake }) {
  const E = gusts.eye.value, K = gusts.lean.value; let w = null, stream = null;
  const wake = (x, z, r) => { w = { x, z, r: r * .3, goal: r, vx: 0, vz: 0, force: 0, high: 2, t: 0, free: false, life: 1e9, hx: 0, hz: 0, scar: 0 }; };
  return {
    id: 'wind', tint: [.92, 1, 1.06],
    tap({ x, z, dx, dz, size }) { const p = .55 + Math.min(1.45, size / 14); const g = gusts.cast(x + dx * .55, z + dz * .55, dx, dz, p); g.width = Math.max(1, size * .22); g.reach = 14 + size * 1.5; sound.blast(p); noise.add(.5 + p * .5, x, z); return p; },
    hold({ ax, az, size }) { wake(ax, az, size * .5); sound.roar(.01); },
    /** while the thumb is held: charge 0..1 */
    grow(dt, charge, a) { if (!w || w.free) return; w.x += (a.ax - w.x) * Math.min(1, dt * 1.4); w.z += (a.az - w.z) * Math.min(1, dt * 1.4); w.force = .5 + charge * 3.3; w.r = w.goal * (.30 + .45 * charge); w.high = 1.5 + charge * (3 + w.goal * 1.6); shake(charge * .05); },
    release(charge, a) { if (!w || w.free) return; w.free = true; w.life = .5 + charge * 1.6; noise.add(.4 + charge, w.x, w.z); },
    /** the thumb slides: early it is a stream, later the whirlwind is let go and led */
    slide(charge, a, dx, dz) {
      if (charge >= a.mark && w) { w.free = true; w.walk = true; w.life = 12; w.r = w.goal * .75; w.force = 3.6; w.high = 5 + w.goal * 2.1; w.hx = dx; w.hz = dz; noise.add(2, w.x, w.z); buzz([30, 40, 60]); return 'walk'; }
      if (w) w.life = .25, w.free = true; stream = { dx, dz, t: 0, next: 0, size: a.size, a }; return 'stream';
    },
    steer(dt, dx, dz, a) {
      if (w?.walk) { w.hx = dx; w.hz = dz; }
      if (stream) { const s = stream, k = Math.min(1, dt * 3); s.dx += (dx - s.dx) * k; s.dz += (dz - s.dz) * k; const l = len(s.dx, s.dz) || 1; s.t += dt; s.next -= dt; const p = Math.min(2, .7 + s.t * .45); if (s.next <= 0) { s.next = .62; const g = gusts.cast(a.x - s.dx / l * 1.5, a.z - s.dz / l * 1.5, s.dx, s.dz, p); g.width = Math.max(1.6, s.size * .3); g.reach = 24 + s.size * 1.6 + s.t * 5; sound.blast(.55 + p * .25); noise.add(.35 + p * .2, a.x, a.z); buzz(14); shake(.10 + p * .06); } weather.push(s.dx / l, s.dz / l, Math.min(1.2, s.t * .4)); }
    },
    end() { stream = null; if (w?.walk) w.led = false; },
    get storm() { return stream ? Math.min(1, stream.t / 3) : 0; }, get whirl() { return w; },
    update(dt, t) {
      if (!w) { if (E.w) { E.w = 0; sound.roar(0); } return; } w.t += dt;
      if (w.free) w.life -= dt; if (w.walk) { const l = len(w.hx, w.hz) || 1, v = 4.6, wander = Math.sin(t * .9) * .5; const tx = (w.hx / l + -w.hz / l * wander) * v, tz = (w.hz / l + w.hx / l * wander) * v; w.vx += (tx - w.vx) * Math.min(1, dt * 1.1); w.vz += (tz - w.vz) * Math.min(1, dt * 1.1); w.x = Math.max(-165, Math.min(165, w.x + w.vx * dt)); w.z = Math.max(-165, Math.min(165, w.z + w.vz * dt)); noise.add(dt * .5, w.x, w.z); w.scar += len(w.vx, w.vz) * dt; if (w.scar > .8) { w.scar = 0; marks.comb(w.x, w.z, Math.atan2(w.vx, w.vz), w.r * .9, 2, .7, w.t); } }
      if (w.life <= 0) { w.force *= Math.exp(-dt * 2.1); w.high *= Math.exp(-dt * .25); w.r += dt * .8; if (w.force < .04) { w = null; E.w = 0; sound.roar(0); fx.wet.value = 0; return; } }
      const near = ground.riverDist(w.x, w.z), wet = Math.max(0, Math.min(1, 1 - near / Math.max(1, w.r))); fx.wet.value += (wet - fx.wet.value) * Math.min(1, dt * 1.5);
      if (wet > .05 && w.force > 1) { const r = w.r * .7, a = t * 5; flood.add(w.x, w.z, r * .8, -1.6 * wet); flood.add(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, r * .6, 1.3 * wet, -Math.sin(a) * 60, Math.cos(a) * 60); w.spray ??= fx.stream(1, w.x, w.z, r, 1); w.spray.move(w.x, w.z, r, 1); } else if (w.spray) { w.spray.stop(); w.spray = null; }
      E.set(w.x, w.z, w.r, w.force); K.set(w.vx * .55, w.vz * .55, w.high, 0); sound.roar(Math.min(1, w.force / 3.6) * (w.walk ? 1 : .6));
    },
    clear() { if (w?.spray) w.spray.stop(); w = stream = null; E.w = 0; fx.wet.value = 0; sound.roar(0); },
  };
}
