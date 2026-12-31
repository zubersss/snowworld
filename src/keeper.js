// What must not be lost when the graphics chip stops, or the phone closes the game: the run he is on, and the reason why it stopped.
// In a browser it also sees to it that only one copy of the game holds the chip: two at once take twice the memory, and on a phone the chip then stops for both.
import { kept, save } from './app/store.js';
import * as phone from './app/phone.js';

const YOUNG = 3 * 60e3;
/** build: which version this is. state(): the run as plain numbers, null when there is none, undefined to leave what is kept. yields(): another copy has started, let go of the chip. */
export function createKeeper({ build, state, yields }) {
  const id = new Date().toISOString().replace(/[:.]/g, '-'), from = performance.now(), crumbs = [], P = kept.phone, before = P.last ?? null, secs = () => Math.round((performance.now() - from) / 100) / 10;
  const me = P.last = { id, build, step: 'start', t: 0, at: Date.now(), falls: 0, bye: null, crumbs };
  const young = before && Date.now() - before.at < YOUNG, lost = !!before?.bye?.startsWith?.('lost'); me.falls = young && lost ? before.falls ?? 0 : 0;
  const plain = !!P.plain; P.plain = 0;
  const K = {
    me, before,
    /** did the picture stop a moment ago, so that he should stand where he stood? */
    straight: !!kept.run && ((young && lost) || (phone.facts.falls ?? 0) > 0),
    /** One thing that happened, for the record: the last sixteen are kept. */
    note(what) { crumbs.push([secs(), what]); if (crumbs.length > 16) crumbs.shift(); },
    step(s) { me.step = s; K.write(); },
    write() { me.t = secs(); me.at = Date.now(); const r = state(); if (r !== undefined) kept.run = r; save(); },
    /** Its last words. */
    bye(why) { if (me.bye) return; me.bye = why; if (why.startsWith('lost')) me.falls++; K.write(); }, back() { if (!me.bye?.startsWith('lost')) me.bye = null; },
    /** The simpler way of drawing, for a phone on which the chip kept stopping. It holds for one start only. */
    plain, simpler() { P.plain = 1; save(); },
    /** How far the picture may climb: only a chip that stopped twice under the same version is held lower. */
    get top() { const c = P.cap; return c?.build === build && c.n > 1 ? c.top : 0; }, fell(rung, last) { const c = P.cap, n = c?.build === build ? c.n + 1 : 1; P.cap = { build, n, top: Math.min(last, Math.max(rung + 2, c?.build === build ? c.top : 0)) }; },
    /** The step of the picture's ladder this phone settled on when it was last played this way: the next time starts right there, not with a minute of late frames on the way down. */
    pace: mode => { const v = P.pace?.[mode]; return Number.isInteger(v) ? v : null; }, settle(mode, v) { (P.pace ??= {})[mode] = v; },
    /** Waits until any other copy has let go of the chip. */
    async alone() {
      if (phone.app || !self.BroadcastChannel) return; const ch = new BroadcastChannel('magus-valley'); let going = 0, gone = 0, done;
      ch.onmessage = async ({ data: d }) => { if (d.id === id) return; if (d.say === 'here') { ch.postMessage({ say: 'going', id, to: d.id }); await yields(); ch.postMessage({ say: 'gone', id, to: d.id, run: kept.run }); } else if (d.to !== id) return; else if (d.say === 'going') going++; else if (d.say === 'gone') { if (d.run) kept.run = d.run; if (++gone >= going) done?.(); } };
      ch.postMessage({ say: 'here', id }); await new Promise(r => setTimeout(r, 200)); if (going > gone) await Promise.race([new Promise(r => { done = r; }), new Promise(r => setTimeout(r, 2500))]);
    },
  };
  return K;
}
