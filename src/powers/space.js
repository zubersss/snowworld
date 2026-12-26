// SPACE, only ever stretched, never folded: nothing here brings him anywhere sooner. Long ground: where he looks there is suddenly more ground than there was, and
// whoever walks there hardly comes nearer. Push away: gathers, then the distance before him grows and carries the dead back with it. Ring: the same all round him.
import { len } from '../len.js';
const R = Math.random, range = (a, b) => a + R() * (b - a);
export function createSpace(P) {
  const { sound, ground, noise, zones, buzz, shake, kit, flames, loose, gravityFx, film, camera, weather, LEVEL, THREE } = P, floor = (x, z) => Math.max(LEVEL, ground.height(x, z)), pushes = [], V = new THREE.Vector3(), fold = film.u.fold.value; let cur = null, held = null, kick = 0;
  const lay = (x, z, r, v, left, o) => { const mine = zones.list.filter(q => q.kind === 'room'); if (mine.length > 2) mine[0].end(.3); return zones.add({ kind: 'room', x, z, r: .5, goal: r, v, left, look: 5, quick: 7, ...o }); };
  const away = (a, reach, far, wide, end) => { pushes.push({ x: a.x, z: a.z, dx: a.dx, dz: a.dz, wide, reach, v: far / end * 1.6, t: 0, end }); loose.wake(a.x + a.dx * reach * .5, a.z + a.dz * reach * .5, reach * .5, .6, 12); };
  return {
    id: 'space', tint: [.62, 1.3, 1.25], pushes,
    keys: [
      { name: 'Long ground', icon: 'long', cost: .08, drain: .02, down(a) { cur = lay(a.ax, a.az, Math.max(4, a.size * .38), .10, 12); gravityFx.wave(a.ax, floor(a.ax, a.az), a.az, cur.goal, .7); sound.stretch(1); noise.add(.2, a.ax, a.az); return .8; }, hold(dt, c, a) { const z = cur; if (!z) return; z.x += (a.ax - z.x) * Math.min(1, dt * 2.5); z.z += (a.az - z.z) * Math.min(1, dt * 2.5); z.goal = Math.max(4, a.size * (.38 + .36 * c)); z.left = 12 + 14 * c; z.v = .10 - .06 * c; }, up() { cur = null; return 0; } },
      { name: 'Push away', icon: 'away', cost: .06, send: .14, down(a) { held = { t: 0 }; away(a, 7 + a.size * .2, 3, 2.5, .3); kick = .5; sound.stretch(.6); noise.add(.2, a.x, a.z); return .8; }, hold(dt, c) { kick = Math.max(kick, .25 * c); shake(.02 + .05 * c); }, up(c, a) { held = null; if (c < .15) return 0; const reach = 9 + a.size * (.3 + .5 * c), far = 5 + c * (7 + a.size * .25); away(a, reach, far, 3 + a.size * .10, .55); lay(a.x + a.dx * (3.5 + reach * .3), a.z + a.dz * (3.5 + reach * .3), 3 + reach * .22, .12, 5 + 8 * c); kick = 1; for (let i = 0; i < 14; i++) { const q = range(1, reach), o = range(-1, 1) * (1 + q * .3), X = a.x + a.dx * q + a.dz * o, Z = a.z + a.dz * q - a.dx * o; flames.puff(1, X, floor(X, Z) + .2, Z, a.dx * 13, .3, a.dz * 13, .8, 1.1, .6); } sound.stretch(1.4); noise.add(.5 + c * .4, a.x, a.z); buzz([20, 20, 80]); shake(.35); return 1 + c; }, off() { held = null; } },
      { name: 'Ring', icon: 'moat', round: true, cost: .12, wide: (a, c) => 5.5 + a.size * (.14 + .18 * c), down(a) { cur = lay(a.x, a.z, 5.5 + a.size * .14, .05, 12, { hole: 2.2 }); gravityFx.wave(a.x, floor(a.x, a.z), a.z, cur.goal, .9); sound.stretch(1.1); noise.add(.25, a.x, a.z); for (const b of P.crowd.list) { const X = b.fig.x - a.x, Z = b.fig.z - a.z, l = len(X, Z) || 1; if (l < 3.4) pushes.push({ x: a.x, z: a.z, dx: X / l, dz: Z / l, only: b, wide: 9, reach: 9, v: 9, t: 0, end: .32 }); } return 1; }, hold(dt, c, a) { if (cur) { cur.goal = 5.5 + a.size * (.14 + .18 * c); cur.left = 12 + 14 * c; } }, up() { cur = null; return 0; } },
    ],
    update(dt, t, a, real) {
      for (let i = pushes.length - 1; i >= 0; i--) if ((pushes[i].t += dt) > pushes[i].end) pushes.splice(i, 1);
      // the picture itself: things in a stretched place look smaller and further off than they were
      kick *= Math.exp(-real * 3.4); let best = null, q = 0; for (const z of zones.list) if (z.kind === 'room' && !z.hole) { const d = len(z.x - camera.position.x, z.z - camera.position.z), v = z.k * z.r / (d + 2); if (v > q) { q = v; best = z; } } fold.w = 0;
      if (best) { V.set(best.x, floor(best.x, best.z) + .7, best.z); const d = V.distanceTo(camera.position); V.project(camera); if (V.z < 1 && Math.abs(V.x) < 1.8 && d > 2) fold.set(V.x * .5 + .5, .5 - V.y * .5, Math.min(.75, best.r * 1.1 / (2 * d * Math.tan(camera.fov * Math.PI / 360))), best.k * .62); } if (kick > .02 && kick > fold.w) fold.set(.5, .46, .85, kick * .55);
      if (dt > 0) for (const z of zones.list) if (z.kind === 'room' && z.k > .3 && R() < dt * 9) { const w = R() * 6.283, d = z.hole ? range(z.hole, z.r) : Math.sqrt(R()) * z.r, X = z.x + Math.sin(w) * d, Z = z.z + Math.cos(w) * d; kit.mote(X, floor(X, Z) + .06, Z, Math.sin(w) * 1.6, .04, Math.cos(w) * 1.6, .026, 1.5, .9, 2.6, 2.5); }
    },
    clear() { pushes.length = 0; cur = held = null; kick = 0; fold.w = 0; },
  };
}
