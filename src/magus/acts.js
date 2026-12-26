// What takes his body over: swimming, being struck, held, thrown down, dying. Each is a recorded clip laid over his walk, and lets go of him gently.
import { loadClips, createPlayer } from '../dead/poser.js';
import { smooth } from './quat.js';

export async function createActs(g, magus, ground, water, LEVEL) {
  const lib = await loadClips(g, 'assets/magus/acts'), p = createPlayer(lib), { walker, body } = magus, s = walker.s, H = ground.height;
  const over = body.over = { L: p.L, hip: p.hip, k: 0, pitch: 0, float: 0, level: LEVEL, bob: 0, lie: 0 }; let goal = 0, quick = .3, stroke = 0, was = 0, pitch = -1.0; p.play('swim');
  const A = {
    lib, player: p, over, name: null, swim: 0, wet: 0, cold: 0, t: 0, moved: [0, 0], onstroke: null, onsplash: null, get busy() { return A.name !== null; }, get deep() { return LEVEL - H(s.x, s.z); },
    /** Plays a clip on him until it ends (or until stop, when it loops or is asked to stay). lie: he is on the ground in it */
    play(name, { rate = 1, over: t = .2, stay = false, lie = 0, at = 0 } = {}) { p.play(name, { rate, over: over.k > .05 ? t : .001, at, again: true }); A.name = name; A.stay = stay; A.t = 0; goal = 1; quick = t; A.lie = lie; return p.clip.time / rate; },
    stop(t = .4) { if (!A.name) return; A.name = null; goal = 0; quick = t; A.lie = 0; if (A.swim > .3) { p.play('swim', { over: t }); goal = 1; } },
    clear() { A.name = null; goal = 0; over.k = over.float = over.lie = A.swim = A.cold = 0; A.wet = 0; A.lie = 0; },
    /** once a frame, before his body is posed; moving: how fast he wants to go through the water, 0..1 */
    update(dt, moving) {
      A.t += dt; const deep = A.deep, swims = deep > (A.swim > .5 ? .98 : 1.16); A.swim += ((swims ? 1 : 0) - A.swim) * (1 - Math.exp(-dt * 5)); if (A.swim < .01 && !swims) A.swim = 0; A.wet = deep > .1 ? Math.min(1, Math.max(A.wet, Math.min(1, deep / 1.0))) : Math.max(0, A.wet - dt / 70); A.cold = swims ? A.cold + dt : Math.max(0, A.cold - dt * 2);
      if (swims && !was) { A.onsplash?.(1); if (!A.name) { p.play('swim', { over: .5, at: .25 }); goal = 1; quick = .35; } } if (!swims && was && !A.name) { goal = 0; quick = .4; } was = swims;
      A.moved[0] = A.moved[1] = 0;
      if (p.clip && (over.k > 0 || goal)) {
        const water = A.name === null; if (water) p.rate += (.62 + .55 * moving - p.rate) * Math.min(1, dt * 3); p.step(dt);
        if (!water) { const S = Math.sin(s.yaw), C = Math.cos(s.yaw); A.moved[0] = S * p.ahead + C * p.side; A.moved[1] = C * p.ahead - S * p.side; if (p.done && !A.stay) A.stop(.45); }
        else { const f = (p.part * 2) % 1; if (f < stroke) A.onstroke?.(moving); stroke = f; }
      }
      over.k += (goal - over.k) * (1 - Math.exp(-dt * 3.2 / Math.max(.05, quick))); if (over.k < .004 && !goal) over.k = 0; if (over.k > .996 && goal) over.k = 1;
      // upright he treads water; swimming away he lies flat, chin up
      const want = A.name ? 0 : -(1.05 - .72 * smooth(.05, .8, moving)); pitch += (want - pitch) * (1 - Math.exp(-dt * 2.2)); over.pitch = A.name ? pitch * A.swim : pitch; over.float = A.swim; over.bob = Math.sin(A.t * 1.7) * .020 + Math.sin(A.t * 1.1 + 1) * .014 + (moving > .1 ? .035 * Math.sin((p.part * 2 % 1) * 6.283 + .6) : 0); over.swim = A.name ? 0 : A.swim; over.lie += ((A.lie ? 1 : 0) - over.lie) * (1 - Math.exp(-dt * 7));
    },
    /** the breaststroke goes in surges */
    surge: () => A.swim > .5 && !A.name ? 1 + .32 * Math.sin((p.part * 2 % 1) * 6.283 - .4) : 1,
  };
  return A;
}
