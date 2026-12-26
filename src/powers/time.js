// TIME. Stop: the whole valley stands still, falling snow, fire, river and the dead, and only he goes on; held, it lasts longer. What he sends out meanwhile hangs in
// the air and strikes when time runs again. Rewind: what was done to a place is undone, and the dead in it are back where they were. Slow: round him everything
// comes at a quarter of its pace.
import { len } from '../len.js';
const R = Math.random, range = (a, b) => a + R() * (b - a);
export function createTime(P) {
  const { sound, change, ground, noise, zones, buzz, shake, kit, flames, blaze, things, loose, flood, film, gravityFx, world, LEVEL } = P, floor = (x, z) => Math.max(LEVEL, ground.height(x, z)), past = []; let slow = null, back = null, stop = 0, stopped = 0, beat = 0, tock = 0;
  const undo = (a, x, z, r) => {
    change.mend(x, z, r); blaze.regrow(x, z, r, 1); loose.mend(x, z, r); for (let j = 0; j < 3; j++) flood.add(x, z, r, -14); for (const o of [...kit.shards, ...kit.woods]) if (len(o.x - x, o.z - z) < r) o.life = Math.min(o.life, .4); P.crowd.rewind(x, z, r); if (len(a.x - x, a.z - z) < r && past.length) { const F = P.fate, was = past[0]; F.life = Math.max(F.life, Math.min(1, was)); F.cap = Math.max(F.cap, F.life); }
    const y = floor(x, z); gravityFx.wave(x, y, z, r, .7, true); for (let i = 0, n = 26; i < n; i++) { const q = i / n * 6.283 + R() * .2, d = r * range(.7, 1.1), X = x + Math.sin(q) * d, Z = z + Math.cos(q) * d; kit.mote(X, floor(X, Z) + range(.1, 1.8), Z, -Math.sin(q) * d * 1.3, range(-.2, .8), -Math.cos(q) * d * 1.3, .03, 1.3, 3.2, 2.9, 2.0); }
  };
  return {
    id: 'time', tint: [1.35, 1.2, .82], get stopped() { return stop > 0; }, get slow() { return slow; },
    keys: [
      { name: 'Stop', icon: 'stop', cost: .22, drain: .13, bare: true, tires: true, down(a) { if (stop > 0) { stop = 0; return 0; } stop = 3; stopped = 0; world.goal = 0; gravityFx.wave(a.x, floor(a.x, a.z), a.z, 14, .8); sound.halt(true); buzz([40, 60, 14]); return .9; }, hold(dt, c, a, t) { if (stop > 0) stop = Math.max(stop, 1.2); }, up() { return 0; } },
      { name: 'Rewind', icon: 'back', cost: .12, drain: .05, down(a) { back = { t: 0, next: .3, r: Math.max(4.5, a.size * .40) }; undo(a, a.ax, a.az, back.r); sound.back(1); film.u.still.value = Math.max(film.u.still.value, .5); noise.add(.2, a.ax, a.az); buzz([10, 20, 10, 20, 10, 20, 40]); return .8; }, hold(dt, c, a) { const b = back; if (!b) return; b.next -= dt; if (b.next < 0) { b.next = .34; b.r = Math.max(4.5, a.size * (.40 + .40 * c)); undo(a, a.ax, a.az, b.r); sound.back(.5); } }, up() { back = null; return 0; } },
      { name: 'Slow', icon: 'slow', round: true, cost: .14, wide: (a, c) => 5 + a.size * (.18 + .22 * c), down(a) { slow?.end(.2); slow = zones.add({ kind: 'time', x: a.x, z: a.z, r: 1, goal: 5 + a.size * .18, v: .20, left: 9, look: 4 }); slow.life = 9; gravityFx.wave(a.x, floor(a.x, a.z), a.z, slow.goal, .6); sound.halt(false); buzz(24); return .8; }, hold(dt, c, a) { if (slow) { slow.goal = 5 + a.size * (.18 + .22 * c); slow.left = 9 + 9 * c; } }, up() { return 0; } },
    ],
    update(w, t, a, dt) {
      if ((beat -= w) < 0) { beat = .5; past.push(P.fate?.life ?? 1); if (past.length > 14) past.shift(); }
      if (stop > 0) { stop -= dt; stopped += dt; if ((tock -= dt) < 0) { tock = .75; sound.tick(Math.min(1, .5 + .5 * Math.max(0, 1 - stop / 3))); } if (stop <= 0 || stopped > 9) { stop = 0; world.goal = 1; sound.resume(); buzz([14, 20, 50]); shake(.3); } }
      world.goal = stop > 0 ? 0 : 1; world.pace += (world.goal - world.pace) * Math.min(1, dt * (world.goal ? 9 : 22)); if (Math.abs(world.pace - world.goal) < .02) world.pace = world.goal; const S = film.u.still, want = 1 - world.pace; S.value = Math.max(want, S.value * Math.exp(-dt * 3)); if (S.value < .004) S.value = 0;
      if (slow) { slow.x = a.x; slow.z = a.z; if (slow.left < -.2) slow = null; else if (R() < dt * 16) { const q = R() * 6.283, d = Math.sqrt(R()) * slow.r; kit.mote(a.x + Math.sin(q) * d, floor(a.x, a.z) + range(.2, 2.6), a.z + Math.cos(q) * d, 0, .02, 0, .022, 2.6, 2.6, 2.3, 1.6); } }
    },
    clear() { stop = 0; world.goal = world.pace = 1; film.u.still.value = 0; slow = back = null; past.length = 0; },
  };
}
