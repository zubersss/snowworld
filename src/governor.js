// Holds 30 frames a second: a smaller picture first, then simpler shapes sooner. Slow to climb back, so nothing flickers.
export const RUNGS = [[.62, 1.15], [.58, 1.1], [.54, 1], [.50, .95], [.46, .9], [.42, .82], [.38, .72], [.34, .6], [.30, .5]]; // picture size, detail distance
export function createGovernor({ g, film, things }) {
  const { renderer } = g, dev = g.gpu ? renderer.backend.device : null; let rung = 3, busy = 0, changed = 0, calm = 0, last = 0, ms = 0; const gaps = [], lags = [];
  const set = i => { rung = Math.max(0, Math.min(RUNGS.length - 1, i)); [film.scale, things.u.lod] = RUNGS[rung]; changed = performance.now(); gaps.length = lags.length = 0; calm = 0; };
  set(rung);
  const mid = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))] ?? 0; };
  return {
    set, get rung() { return rung; }, get ms() { return ms; }, get behind() { return busy > 2; },
    /** Is it time for the next frame? Keeps an even beat whatever the screen's own rate is. */
    due(now) { if (now - last < 1000 / 30 - 4.3) return false; if (last && now - last < 200) gaps.push(now - last); if (gaps.length > 60) gaps.shift(); last = now; return busy <= 2; },
    sent() { const t = performance.now(); busy++; const done = () => { busy--; lags.push(performance.now() - t); if (lags.length > 60) lags.shift(); }; dev ? dev.queue.onSubmittedWorkDone().then(done) : setTimeout(done, 0); },
    step() {
      const now = performance.now(); if (now - changed < 1500 || gaps.length < 40) return; ms = dev ? mid(lags, .75) : mid(gaps, .75); const late = gaps.filter(x => x > 45).length / gaps.length;
      if (ms > 30 || late > .12) set(rung + (ms > 45 || late > .4 ? 2 : 1)); else if (ms < 20 && late < .02) { if (++calm > 240 && rung) set(rung - 1); } else calm = 0;
    },
  };
}
