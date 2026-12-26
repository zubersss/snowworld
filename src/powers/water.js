// WATER. Tap: a burst. Hold: it pours down, fills the hollows and runs off downhill. Slide: a flood wave. Hold, then slide: all that was gathered goes at once.
import { len as dist3 } from '../len.js';
export function createWaterPower({ sound, fx, flood, ground, noise, buzz, shake, LEVEL }) {
  const waves = [], bursts = []; let fall = null;
  const floor = (x, z) => Math.max(LEVEL, ground.height(x, z));
  const wave = (x, z, dx, dz, size, power) => { const l = dist3(dx, dz) || 1, w = { x, z, dx: dx / l, dz: dz / l, t: 0, wide: Math.max(1.6, size * .42), power, v: 6.2 + power * 1.6, end: .9 + power * .9, spray: null }; w.spray = fx.stream(2, x, z, w.wide, 1); waves.push(w); if (waves.length > 2) waves.shift().spray.stop(); sound.splash(1 + power * .5); sound.blast(.5); noise.add(1 + power, x, z); return w; };
  return {
    id: 'water', tint: [.62, .92, 1.15], wave,
    tap({ ax, az, size }) { const p = .7 + Math.min(1.6, size / 12); fx.splash(ax, az, size * .30, p); bursts.push({ x: ax, z: az, r: Math.max(1, size * .28), t: 0, p }); sound.splash(p); noise.add(.4 + p * .4, ax, az); return p * .8; },
    hold({ ax, az, size }) { fall = { x: ax, z: az, r: Math.max(.35, size * .085), on: true, k: 0, size, drops: fx.stream(1, ax, az, size * .10, 1) }; sound.pour(.01); },
    grow(dt, charge, a) { if (!fall?.on) return; const f = fall; f.x += (a.ax - f.x) * Math.min(1, dt * 1.6); f.z += (a.az - f.z) * Math.min(1, dt * 1.6); f.k = Math.min(1, f.k + dt * 3.2); f.r = f.size * (.055 + .055 * charge); f.charge = charge; if (f.k > .35) { flood.add(f.x, f.z, Math.max(.8, f.r * 2.4), .35 + charge * .75); f.drops.move(f.x, f.z, f.r * 1.3, .8 + charge); } sound.pour(.35 + charge * .65); noise.add(dt * .35 * (1 + charge), f.x, f.z); shake(.02 + charge * .04); },
    release() { if (fall) { fall.on = false; fall.drops.stop(); sound.pour(0); } },
    slide(charge, a, dx, dz) { const big = charge >= a.mark; this.release(); wave(a.x + dx * 1.6, a.z + dz * 1.6, dx, dz, a.size * (big ? 1.25 : 1), .6 + charge * 1.5); buzz(big ? [40, 30, 90] : [24, 30, 40]); shake(big ? .55 : .32); return 'wave'; },
    steer(dt, dx, dz) { const w = waves.at(-1); if (w && w.t < w.end) { const l = dist3(dx, dz) || 1, k = Math.min(1, dt * 1.4); w.dx += (dx / l - w.dx) * k; w.dz += (dz / l - w.dz) * k; const m = dist3(w.dx, w.dz) || 1; w.dx /= m; w.dz /= m; } },
    end() {}, get waves() { return waves; }, bursts, get falling() { return fall; },
    update(dt) {
      for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt; const k = Math.min(1, w.t * 6) * Math.max(0, Math.min(1, (w.end - w.t) * 3)); if (w.t > w.end) { w.spray.stop(); waves.splice(i, 1); continue; } w.x += w.dx * w.v * dt; w.z += w.dz * w.v * dt; const n = Math.min(4, Math.ceil(w.wide / 1.1)), r = Math.max(1, w.wide / n * 1.15); for (let j = 0; j < n; j++) { const o = (j + .5) / n * 2 - 1; flood.add(w.x - w.dz * o * w.wide, w.z + w.dx * o * w.wide, r, (3.0 + w.power * 1.6) * k, w.dx * 150 * k, w.dz * 150 * k); } w.spray.move(w.x, w.z, w.wide * .8, 1, w.dx * w.v, w.dz * w.v); }
      for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.t += dt; if (b.t > .30) { bursts.splice(i, 1); continue; } flood.add(b.x, b.z, b.r, b.t < .15 ? 3.4 * b.p : -.6); }
      const F = fx.fallen.value; if (fall) { const f = fall, y = floor(f.x, f.z), top = 5.5 + f.size * .16; if (!f.on) { f.k -= dt * 2.6; if (f.k <= 0) { fall = null; F.y = 0; return; } } const len = top * Math.min(1, f.on ? f.k * 1.6 : 1); fx.fall.value.set(f.x, y + (f.on ? top - len : 0), f.z, f.r * 1.5); F.x = f.on ? len : Math.max(.2, top * f.k); F.y = f.on ? Math.min(1, f.k * 2) : f.k; } else F.y = 0;
    },
    clear() { for (const w of waves) w.spray.stop(); waves.length = bursts.length = 0; if (fall) { fall.drops.stop(); fall = null; } fx.fallen.value.y = 0; sound.pour(0); },
  };
}
