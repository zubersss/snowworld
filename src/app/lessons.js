// The first steps, said one at a time while he takes them. Each line goes as soon as he has done what it says, and is never said again.
import { kept, soon } from './store.js';
export function createLessons({ hud, play, target }) {
  const L = kept.learnt, thumb = (a, b) => kept.set.left ? b : a, left = () => thumb('left', 'right'), right = () => thumb('right', 'left'); let walked = 0, looked = 0, cast = -1, sent = false, picked = false, t = 0, now = null;
  const STEPS = [
    ['walk', () => `Walk with your ${left()} thumb. Push all the way to run`, () => walked > 4],
    ['look', () => `Look round with your ${right()} thumb`, () => looked > 260],
    ['cast', () => 'Tap the big button. A gust goes where you look', () => cast === 0],
    ['send', () => 'Hold the button beside it, aim, and let go', () => sent],
    ['pick', () => 'The round button above opens the wheel. Twelve powers wait on it', () => picked],
    ['noise', () => 'Every cast is heard, and so is running. When many fall at once, your breath comes back', () => t > 7],
    ['door', () => 'Survive as long as you can. A lit door keeps them off for a while: the mark above shows the nearest', () => t > 8 || !target()],
  ];
  play.onlook = v => { looked += v; }; play.oncast = n => { cast = n; }; play.powers.onpick = () => { picked = true; };
  return {
    get busy() { return !!now; }, clear() { now = null; walked = looked = 0; cast = -1; sent = picked = false; hud.hold(null); },
    update(dt, speed) {
      walked += speed * dt; if (cast === 1 && !play.powers.held) sent = true; if (play.fate.holder || play.fate.over) { if (now) hud.hold(null); return; }
      now ??= STEPS.find(s => !L[s[0]]) ?? null; if (!now) return; t += dt; hud.hold(now[1]()); if (t > 1.2 && now[2]()) { L[now[0]] = 1; soon(); now = null; t = 0; cast = -1; sent = false; hud.hold(null); }
    },
  };
}
