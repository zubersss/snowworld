// Holds 30 frames a second and gives everything else the chip can do to the picture. It judges by what is seen: frames that come late.
// Late frames count only when they are the chip's own: a chip that cannot keep up is late again and again, all through two seconds. A hitch of the processor, or of the
// phone, is a few late frames in one place, and a smaller picture would not help it.
// (How long a frame waits in the queue says nothing on a phone: it reads 37 ms while every frame is on time.)
// The only limit is the chip: the top step is every pixel of the phone's own screen, and it climbs as high as it can hold.
// [picture size (of the full 1080 lines), detail distance, size of the finished picture]
export const RUNGS = [[1, 1.1, 1], [.92, 1.05, 1], [.84, 1, 1], [.77, .95, 1], [.70, .9, 1], [.64, .85, 1], [.58, .8, .9], [.53, .75, .9], [.48, .7, .84], [.44, .65, .78], [.40, .6, .72], [.36, .55, .72], [.32, .5, .66], [.28, .45, .6]], START = 7;
export function createGovernor({ g, film, things }) {
  const { renderer } = g, dev = g.gpu ? renderer.backend.device : null; let top = 0, rung = START, busy = 0, changed = 0, calm = 0, last = 0, ms = 0, tried = -1, wait = 6000, spent = 0, hitches = 0, falls = 0; const gaps = [], lags = [], LATE = 42, OWN = 21;
  const set = i => { rung = Math.max(top, Math.min(RUNGS.length - 1, i)); [film.scale, things.u.lod, film.outScale] = RUNGS[rung]; things.u.budget = 120e3 + 620e3 * film.scale; changed = performance.now(); gaps.length = lags.length = 0; calm = 0; S?.onset?.(rung); };
  let S = null; set(rung);
  const mid = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))] ?? 0; };
  return S = {
    set, set top(v) { top = v; if (rung < top) set(top); }, onset: null, get rung() { return rung; }, get ms() { return ms; }, get behind() { return busy > 2; }, get hitches() { return hitches; }, get falls() { return falls; },
    /** Is it time for the next frame? Keeps an even beat whatever the screen's own rate is. */
    due(now) { if (now - last < 1000 / 30 - 4.3) return false; const d = now - last; if (last && d < 1500) { const own = d > LATE && spent > OWN; if (own) hitches++; gaps.push(own ? 33 : d); } if (gaps.length > 60) gaps.shift(); last = now; spent = 0; return busy <= 2; },
    /** cpu: how long the processor took for this frame */
    sent(cpu = 0) { spent = cpu; const t = performance.now(); busy++; const done = () => { busy--; lags.push(performance.now() - t); if (lags.length > 60) lags.shift(); }; dev ? dev.queue.onSubmittedWorkDone().then(done) : setTimeout(done, 0); },
    step() {
      const now = performance.now(); if (now - changed < 1200 || (gaps.length < 30 && !(gaps.length > 5 && gaps.reduce((a, b) => a + b, 0) > gaps.length * 90))) return;       // crawling is seen after a few frames, a small stutter after thirty
      ms = mid(lags, .75); const n = gaps.length, late = gaps.filter(x => x > LATE).length / n, all = gaps.length < 30 ? 1 : [0, 1, 2, 3, 4].filter(i => gaps.slice(Math.floor(i * n / 5), Math.floor((i + 1) * n / 5)).some(x => x > LATE)).length / 5;
      if ((late > .10 && all > .75) || (dev && ms > 75)) { if (rung === tried) wait = Math.min(60000, wait * 1.8); falls++; set(rung + (mid(gaps, .5) > 90 ? 4 : late > .35 ? 2 : 1)); calm = now; }      // a step up that did not hold is not tried again soon
      else if (late > .05 && all > .5) calm = now; else if (rung > top && now - (calm || (calm = now)) > wait) { if (rung === tried) wait = Math.max(6000, wait * .6); set(rung - 1); tried = rung; calm = now; }
    },
  };
}
