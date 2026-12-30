// What must not be lost when the graphics chip stops, a new version takes this one's place, or the phone closes the page: the run he is on, and the reason why it stopped.
// It also sees to it that only one copy of the game holds the chip. Two at once take twice the memory, and on a phone the chip then stops for both.
const NOW = 'magus-now', CAP = 'magus-cap', PLAIN = 'magus-plain', PACE = 'magus-pace', FRESH = 20 * 60e3;
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or off */ } };

/** build: which version this is. state(): the run as plain numbers, or null. yields(): another copy has started, let go of the chip. */
export function createKeeper({ build, state, yields }) {
  const id = new Date().toISOString().replace(/[:.]/g, '-'), from = performance.now(), crumbs = [], before = get(NOW), secs = () => Math.round((performance.now() - from) / 100) / 10;
  const me = { v: 1, id, build, step: 'start', t: 0, at: Date.now(), falls: 0, bye: null, crumbs, run: null };
  // the copy before this one: did it say goodbye, and does it leave a run to go on with?
  const young = before && Date.now() - before.at < FRESH; me.falls = young && before.bye?.startsWith('lost') ? before.falls ?? 0 : 0;
  const plain = !!get(PLAIN); put(PLAIN, null); const write = () => { me.t = secs(); me.at = Date.now(); const r = state(); if (r !== undefined) me.run = r; put(NOW, me); };
  const K = {
    me, before, run: young && before.run ? before.run : null,
    /** The copy before this one stopped without a goodbye: what it was doing then. */
    cut: before && before.bye === null ? { ...before, bye: 'cut off' } : before?.bye?.startsWith('lost') ? before : null,
    /** One thing that happened, for the record: the last sixteen are kept. */
    note(what) { crumbs.push([secs(), what]); if (crumbs.length > 16) crumbs.shift(); },
    step(s) { me.step = s; write(); }, write,
    /** Its last words. */
    bye(why) { if (me.bye) return; me.bye = why; if (why.startsWith('lost')) me.falls++; write(); }, back() { me.bye = null; },
    /** The simpler way of drawing, for a phone on which the chip kept stopping. It holds for one start only. */
    plain, simpler() { put(PLAIN, 1); },
    forget() { K.run = me.run = null; },
    /** How far the picture may climb: only a chip that stopped twice under the same version is held lower. */
    get top() { const c = get(CAP); return c?.build === build && c.n > 1 ? c.top : 0; }, fell(rung, last) { const c = get(CAP), n = c?.build === build ? c.n + 1 : 1; put(CAP, { build, n, top: Math.min(last, Math.max(rung + 2, c?.build === build ? c.top : 0)) }); },
    /** The step of the picture's ladder this phone settled on when it was last played: the next time starts right there, not with a minute of late frames on the way down. */
    get pace() { const v = get(PACE); return Number.isInteger(v) ? v : null; }, set pace(v) { put(PACE, v); },
    /** Waits until any other copy has let go of the chip. */
    async alone() {
      if (!self.BroadcastChannel) return; const ch = new BroadcastChannel('magus-valley'); let going = 0, gone = 0, done;
      ch.onmessage = async ({ data: d }) => { if (d.id === id) return; if (d.say === 'here') { ch.postMessage({ say: 'going', id, to: d.id }); await yields(); ch.postMessage({ say: 'gone', id, to: d.id, run: me.run }); } else if (d.to !== id) return; else if (d.say === 'going') going++; else if (d.say === 'gone') { K.cut = null; if (d.run) K.run = d.run; if (++gone >= going) done?.(); } };      // it was alive after all, and hands over its run, even when it answers late
      ch.postMessage({ say: 'here', id }); await new Promise(r => setTimeout(r, 200)); if (going > gone) { K.note('another copy let go'); await Promise.race([new Promise(r => { done = r; }), new Promise(r => setTimeout(r, 2500))]); }
    },
  };
  return K;
}
