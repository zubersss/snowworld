// Holds 30 frames a second and gives everything else the chip can do to the picture. It judges by what is seen: frames that come late.
// (How long a frame waits in the queue says nothing on a phone: it reads 37 ms while every frame is on time.)
// The only limit is the chip: the top step is every pixel of the phone's own screen, and it climbs as high as it can hold.
// [picture size (of the full 1080 lines), detail distance, size of the finished picture]
export const RUNGS = [[1, 1.1, 1], [.92, 1.05, 1], [.84, 1, 1], [.77, .95, 1], [.70, .9, 1], [.64, .85, 1], [.58, .8, .9], [.53, .75, .9], [.48, .7, .84], [.44, .65, .78], [.40, .6, .72], [.36, .55, .72], [.32, .5, .66], [.28, .45, .6]], START = 7;
export function createGovernor({ g, film, things }) {
  const { renderer } = g, dev = g.gpu ? renderer.backend.device : null; let top = 0, rung = START, busy = 0, changed = 0, calm = 0, last = 0, ms = 0, tried = -1, wait = 6000; const gaps = [], lags = [];
  const set = i => { rung = Math.max(top, Math.min(RUNGS.length - 1, i)); [film.scale, things.u.lod, film.outScale] = RUNGS[rung]; things.u.budget = 120e3 + 620e3 * film.scale; changed = performance.now(); gaps.length = lags.length = 0; calm = 0; S?.onset?.(rung); };
  let S = null; set(rung);
  const mid = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))] ?? 0; };
  return S = {
    set, set top(v) { top = v; if (rung < top) set(top); }, onset: null, get rung() { return rung; }, get ms() { return ms; }, get behind() { return busy > 2; },
    /** Is it time for the next frame? Keeps an even beat whatever the screen's own rate is. */
    due(now) { if (now - last < 1000 / 30 - 4.3) return false; if (last && now - last < 1500) gaps.push(now - last); if (gaps.length > 60) gaps.shift(); last = now; return busy <= 2; },
    sent() { const t = performance.now(); busy++; const done = () => { busy--; lags.push(performance.now() - t); if (lags.length > 60) lags.shift(); }; dev ? dev.queue.onSubmittedWorkDone().then(done) : setTimeout(done, 0); },
    step() {
      const now = performance.now(); if (now - changed < 1200 || (gaps.length < 30 && !(gaps.length > 5 && gaps.reduce((a, b) => a + b, 0) > gaps.length * 90))) return;       // crawling is seen after a few frames, a small stutter after thirty
      ms = mid(lags, .75); const late = gaps.filter(x => x > 42).length / gaps.length;
      if (late > .10 || (dev && ms > 75)) { if (rung === tried) wait = Math.min(120000, wait * 2.2); set(rung + (mid(gaps, .5) > 90 ? 4 : late > .35 ? 2 : 1)); calm = now; }      // a step up that did not hold is not tried again soon
      else if (late > .034) calm = now; else if (rung > top && now - (calm || (calm = now)) > wait) { set(rung - 1); tried = rung; calm = now; }
    },
  };
}
