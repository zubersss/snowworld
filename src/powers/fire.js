// FIRE. Tap: a flash of flame. Hold: heat that grows where he looks; it melts, dries, burns and boils. Slide: fire driven that way. Hold, then slide: a ball of
// fire that arcs and bursts. Two taps, the second held: every fire in the ring goes out.
import { len } from '../len.js';
export function createFire({ sound, flames, blaze, change, ground, noise, buzz, shake, light, LEVEL, wall }) {
  const hits = [], runs = [], balls = [], flashes = []; let pyre = null, still = null; const floor = (x, z) => Math.max(LEVEL, ground.height(x, z)), R = Math.random;
  const flash = (x, y, z, k, reach, fade = .45) => flashes.push({ l: light.lamps.lit({ x, y, z, r: 60, g: 21, b: 4.4, reach, size: 1.2, restless: .1, stride: 1, k }), k, t: 0, fade });
  /** fire opens out at once from a place: what it touches is thawed, blackened, thrown and lit */
  const open = (x, z, r, p, y = floor(x, z)) => {
    const s = flames.lit({ x, y, z, r: r * .55, k: 1, h: 1.3 + r * 1.05, smoke: .8 }); s.out(.55 + p * .25); flames.puff(4, x, y + .6 + r * .25, z, 0, 0, 0, r * 2.4 + 1, .20, .9); for (let i = 0; i < 5; i++) { const a = i * 1.257 + R(), q = flames.lit({ x: x + Math.sin(a) * r * .55, y: floor(x + Math.sin(a) * r * .55, z + Math.cos(a) * r * .55), z: z + Math.cos(a) * r * .55, r: r * .30, k: .9, h: .8 + r * .55, smoke: .5, vx: Math.sin(a) * 3, vz: Math.cos(a) * 3 }); q.out(.35 + R() * .5); if (i > 1 + p * 2) break; }
    flash(x, y + 1.2, z, .9 + p * 1.3, 24 + r * 7, .5 + p * .2); change.stamp(x, z, r * 1.25, { melt: .9, burn: .30 + p * .15, glow: .55, core: .3 }); blaze.warm(x, z, r, 1.5 + p * 1.2); hits.push({ x, z, r, p, t: 0 });
  };
  const S = {
    id: 'fire', tint: [2.1, .72, .20], hits, runs, balls, get pyre() { return pyre; },
    tap({ ax, az, size }) { const p = .7 + Math.min(1.3, size / 16), r = Math.max(.9, size * .16); open(ax, az, r, p); sound.whoosh(p); noise.add(.45 + p * .45, ax, az); return p; },
    hold(a, second) {
      if (second) { still = { x: a.ax, z: a.az, r: 0, goal: Math.max(6, a.size), t: 0, n: 0 }; return; }
      pyre = { x: a.ax, z: a.az, size: a.size, k: 0, f: flames.lit({ x: a.ax, y: floor(a.ax, a.az), z: a.az, r: .4, k: .1, h: .6, smoke: .2 }), ring: [], l: light.lamps.lit({ x: a.ax, y: 2, z: a.az, r: 52, g: 16.5, b: 3.1, reach: 32, size: 1.2, restless: .18, stride: .8, k: .2 }) }; sound.burn(.05);
    },
    grow(dt, charge, a) {
      if (still) { const s = still; s.t += dt; s.r = Math.min(s.goal, s.r + dt * (6 + s.goal * .9)); s.x += (a.ax - s.x) * Math.min(1, dt * 2); s.z += (a.az - s.z) * Math.min(1, dt * 2); s.n += blaze.snuff(s.x, s.z, s.r); return; }
      const f = pyre; if (!f || f.gone) return; f.x += (a.ax - f.x) * Math.min(1, dt * 1.8); f.z += (a.az - f.z) * Math.min(1, dt * 1.8); f.k = Math.min(1, f.k + dt * 3); f.charge = charge; const r = f.size * (.07 + .20 * charge), y = floor(f.x, f.z); Object.assign(f.f, { x: f.x, y, z: f.z, r: r * .6, k: f.k, h: 1.1 + r * .8 + charge * 2.2, smoke: .3 + charge * .6 });
      const want = Math.min(5, Math.floor(r / 1.1)); while (f.ring.length < want) f.ring.push(flames.lit({ k: 0, r: .5, h: 1, smoke: .5, x: f.x, y, z: f.z })); f.ring.forEach((q, i) => { const w = i / Math.max(1, f.ring.length) * 6.283 + i, X = f.x + Math.sin(w) * r * .66, Z = f.z + Math.cos(w) * r * .66; Object.assign(q, { x: X, z: Z, y: floor(X, Z), r: r * .34, h: .9 + r * .55 + charge * 1.2, k: Math.min(1, q.k + dt * 2) }); });
      f.l.x = f.x; f.l.z = f.z; f.l.y = y + 1 + r * .3; f.l.k = .4 + 1.9 * charge * f.k; f.l.reach = 26 + r * 5; blaze.warm(f.x, f.z, r, dt * (2.2 + 3.6 * charge)); if (R() < dt * 9) change.stamp(f.x + (R() - .5) * r * .6, f.z + (R() - .5) * r * .6, r * .9, { melt: .30, burn: .05 + .09 * charge, glow: .16 + .2 * charge, core: .25 }); sound.burn(.35 + .65 * charge); noise.add(dt * .30 * (1 + charge), f.x, f.z); shake(.02 + .04 * charge);
    },
    /** a ball of fire goes out in the air */
    drown(b) { const i = balls.indexOf(b); if (i < 0) return; balls.splice(i, 1); b.f.out(.15); b.l.out(); },
    release() { if (still) { still = null; return; } const f = pyre; if (!f) return; f.gone = true; f.f.out(1.1); for (const q of f.ring) q.out(.6 + R() * .6); flashes.push({ l: f.l, k: f.l.k, t: 0, fade: .9 }); pyre = null; sound.burn(0); },
    slide(charge, a, dx, dz) {
      if (still) return null; const big = charge >= a.mark; S.release(); const l = len(dx, dz) || 1; dx /= l; dz /= l;
      if (big) { const p = .8 + charge * 1.6, d = 16 + charge * 12, b = { x: a.x + dx * .9, y: ground.height(a.x, a.z) + 1.9, z: a.z + dz * .9, vx: dx * d, vz: dz * d, vy: 5.2, p, size: a.size, t: 0, f: null, l: light.lamps.lit({ x: a.x, y: 3, z: a.z, r: 52, g: 17, b: 3.4, reach: 36, size: .9, restless: .12, stride: 1.4, k: 1.6 }) }; b.f = flames.lit({ x: b.x, y: b.y, z: b.z, r: .30 + p * .22, k: 1, h: 1.1 + p * .7, smoke: .9 }); balls.push(b); sound.whoosh(1 + p * .4); noise.add(1.2 + p * .5, a.x, a.z); buzz([40, 30, 80]); shake(.45); return 'ball'; }
      const p = .7 + charge * 1.4; runs.push({ x: a.x + dx * 1.4, z: a.z + dz * 1.4, dx, dz, wide: Math.max(1, a.size * .14), left: 8 + a.size * .8, v: 9 + p * 2, p, t: 0, laid: 0, l: light.lamps.lit({ x: a.x, y: 2, z: a.z, r: 50, g: 16, b: 3, reach: 34, size: 1.4, restless: .15, stride: 1.2, k: 1.3 }) }); sound.whoosh(1 + p * .3); noise.add(.9 + p * .5, a.x, a.z); buzz([24, 24, 44]); shake(.3); return 'run';
    },
    steer(dt, dx, dz) { const l = len(dx, dz) || 1, k = Math.min(1, dt * 2.4); for (const w of [runs.at(-1)]) if (w) { w.dx += (dx / l - w.dx) * k; w.dz += (dz / l - w.dz) * k; const m = len(w.dx, w.dz) || 1; w.dx /= m; w.dz /= m; } const b = balls.at(-1); if (b) { b.vx += dx / l * 9 * dt; b.vz += dz / l * 9 * dt; } }, end() {},
    update(dt) {
      for (let i = hits.length - 1; i >= 0; i--) if ((hits[i].t += dt) > .3) hits.splice(i, 1);
      for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t += dt; f.l.k = f.k * Math.max(0, 1 - f.t / f.fade) ** 1.6; if (f.t > f.fade) { f.l.out(); flashes.splice(i, 1); } }
      for (let i = runs.length - 1; i >= 0; i--) { const w = runs[i]; w.t += dt; const q = w.v * dt; w.x += w.dx * q; w.z += w.dz * q; w.left -= q; w.laid += q; const y = floor(w.x, w.z); w.l.x = w.x; w.l.z = w.z; w.l.y = y + 1.2; if (w.laid > .85) { w.laid = 0; for (const s of w.wide > 1.6 ? [-.6, 0, .6] : [0]) { const X = w.x - w.dz * s * w.wide + (R() - .5) * .5, Z = w.z + w.dx * s * w.wide + (R() - .5) * .5, f = flames.lit({ x: X, y: floor(X, Z), z: Z, r: w.wide * .5, k: 1, h: 1.2 + w.p * .8 + R() * .8, smoke: .7, vx: w.dx * 2.4, vz: w.dz * 2.4 }); f.out(.5 + R() * .5); } change.stamp(w.x, w.z, w.wide * 1.25, { melt: .8, burn: .30, glow: .5, core: .3 }); blaze.warm(w.x, w.z, w.wide, 1.5 + w.p * .8); hits.push({ x: w.x, z: w.z, r: w.wide * 1.1, p: .45 * w.p, t: .1, dx: w.dx, dz: w.dz }); } noise.add(dt * .5, w.x, w.z); if (w.left <= 0) { flashes.push({ l: w.l, k: w.l.k, t: 0, fade: .8 }); runs.splice(i, 1); } }
      for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; b.t += dt; b.vy -= 7.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; Object.assign(b.f, { x: b.x, y: b.y - .35, z: b.z, vx: b.vx * .55, vz: b.vz * .55 }); b.l.x = b.x; b.l.y = b.y; b.l.z = b.z; flames.puff(4, b.x, b.y, b.z, b.vx * .6, b.vy * .6, b.vz * .6, .55 + b.p * .45, .07, 1); if (R() < dt * 30) flames.puff(2, b.x, b.y, b.z, 0, .3, 0, .8, 1.5, .5); const y = floor(b.x, b.z), hit = wall(b.x - b.vx * dt, b.y, b.z - b.vz * dt, b.x, b.z) && b.y < y + 6; if (b.y > y + .25 && !hit && b.t < 6) continue; balls.splice(i, 1); b.f.out(.1); b.l.out(); const r = Math.max(2, b.size * (.16 + .13 * b.p)); open(b.x, b.z, r, b.p, y); hits.at(-1).hard = true; flames.cloud(3, b.x, b.z, r * .4, 7, 5 + b.p * 2, .9, 1.3, .9); flames.cloud(2, b.x, b.z, r * .5, 5, 2.4, 2, 3.4, .8, y + 1); sound.boom(.7 + b.p * .5); noise.add(2 + b.p, b.x, b.z); buzz([60, 30, 110]); S.jolt?.(b.x, b.z, .5 + b.p * .3); }
    },
    clear() { S.release(); for (const w of [...runs, ...balls, ...flashes]) w.l.out(); hits.length = runs.length = balls.length = flashes.length = 0; still = null; sound.burn(0); },
  }; return S;
}
