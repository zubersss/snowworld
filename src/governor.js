// Holds an even beat and gives everything else the chip can do to the picture. It judges by what is seen: frames that come late.
// Late frames count only when they are the chip's own: a chip that cannot keep up is late again and again, all through two seconds. A hitch of the processor, or of the
// phone, is a few late frames in one place, and a smaller picture would not help it.
// (How long a frame waits in the queue says nothing on a phone: it reads 37 ms while every frame is on time.)
// The only limit is the chip. 30 frames a second is the floor; once the picture is as sharp as the eye can tell, what the chip has left goes into a faster beat, and then into both.
// [picture size (of the full 1080 lines), detail distance, size of the finished picture, frames a second]. The best comes first.
// Detail distance stays high all the way down: a tree drawn from too few boughs looks torn at any picture size, and on the phone sixty thousand more triangles cost less than a tenth more picture.
// The size of the finished picture changes at two steps only: whenever it changes, all that was gathered is thrown away and the picture starts afresh.
const LOW = [[.64, .88, 1, 30], [.58, .86, 1, 30], [.53, .84, 1, 30], [.48, .82, 1, 30], [.44, .80, .9, 30], [.40, .77, .9, 30], [.36, .74, .9, 30], [.32, .70, .8, 30], [.28, .64, .8, 30]];
const TOP = [[1, 1.1, 1, 60], [.84, 1, 1, 60], [.70, .9, 1, 60]];
/** A beat has to fall on the screen's own: 40 a second fits a screen of 120, not one of 60. There the sizes go on growing at 30 instead. */
export const ladder = quick => [...TOP, ...(quick ? [[.84, 1, 1, 40], [.77, .95, 1, 40], [.70, .9, 1, 40], [.64, .85, 1, 40], [.58, .8, 1, 40]] : [[1, 1.1, 1, 30], [.92, 1.05, 1, 30], [.84, 1, 1, 30], [.77, .95, 1, 30], [.70, .9, 1, 30]]), ...LOW];
// What the player may choose instead of leaving it to the phone. Smooth: sixty a second first, and the picture gives way; only a phone that can't hold it at the bottom goes over to an even thirty,
// because an uneven forty-five looks worse than that. Fine: an even thirty, and everything the chip has left goes into the picture.
const SMOOTH = [...TOP, [.62, .88, 1, 60], [.55, .85, 1, 60], [.49, .82, 1, 60], [.44, .80, .9, 60], [.40, .77, .9, 60], [.36, .74, .9, 60], [.33, .72, .9, 60], [.48, .82, 1, 30], [.40, .77, .9, 30], [.32, .70, .8, 30], [.28, .64, .8, 30]];
const FINE = quick => ladder(quick).filter(r => r[3] === 30), listOf = (mode, quick) => mode === 'smooth' ? SMOOTH : mode === 'fine' ? FINE(false) : ladder(quick);
/** where each of them begins on a phone nobody has played on yet */
const FIRST = { auto: 10, smooth: 6, fine: 5 };
export const RUNGS = ladder(false), START = 10;
export function createGovernor({ g, film, things }) {
  const { renderer } = g, dev = g.gpu ? renderer.backend.device : null; let mode = 'auto', heat = 0, saver = false, list = RUNGS, top = 0, rung = START, busy = 0, changed = 0, calm = 0, last = 0, ms = 0, tried = -1, wait = 6000, spent = 0, hitches = 0, falls = 0, beat = 1000 / 30, seen = 0, quick = null; const gaps = [], lags = [], screen = [], LATE = 1.27, OWN = .63;
  // A warm phone slows its own chip down to half within seconds, and then everything stutters. It is better to ask for less before that: from 'serious' on nothing above a middling picture at thirty.
  const roof = () => { const most = heat >= 3 ? .45 : heat >= 2 ? .64 : 9; if (heat < 2 && !saver) return top; const i = list.findIndex(r => r[3] <= 30 && r[0] <= most); return Math.max(top, i < 0 ? list.length - 1 : i); };
  const set = i => { rung = Math.max(roof(), Math.min(list.length - 1, i)); let fps; [film.scale, things.u.lod, film.outScale, fps] = list[rung]; beat = 1000 / fps; things.u.budget = 110e3 + 500e3 * film.scale; changed = performance.now(); gaps.length = lags.length = 0; calm = 0; S?.onset?.(rung); };
  let S = null; set(rung);
  const mid = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))] ?? 0; };
  return S = {
    set, set top(v) { top = v; if (rung < roof()) set(roof()); }, onset: null, get mode() { return mode; }, get list() { return list; },
    /** auto, smooth or fine. from: the step it settled on when it was last played */
    choose(m, from) { mode = m; list = listOf(mode, quick); tried = -1; wait = 6000; set(Number.isInteger(from) ? from : FIRST[mode] ?? START); },
    /** what the phone says of itself: how warm it is (0 to 3), whether it saves power */
    limit(h, s) { const was = roof(); heat = h; saver = s; if (rung < roof()) set(roof()); else if (roof() < was) calm = 0; },
    /** the phone is short of memory: one step down, at once */
    ease() { set(rung + 1); }, quiet() { last = 0; gaps.length = lags.length = 0; calm = 0; changed = performance.now(); }, get rung() { return rung; }, get fps() { return Math.round(1000 / beat); }, get ms() { return ms; }, get behind() { return busy > 2; }, get hitches() { return hitches; }, get falls() { return falls; },
    /** Is it time for the next frame? Keeps an even beat whatever the screen's own rate is. */
    due(now) {
      // the screen's own rate, from the shortest steps between its calls. A phone may change it at any time
      if (now - seen < 40 && now > seen) screen.push(now - seen); seen = now; if (screen.length >= 90) { const q = mid(screen, .25) < 11; screen.length = 0; if (q !== quick) { quick = q; if (mode === 'auto') { list = ladder(q); tried = -1; if (rung >= TOP.length && rung < TOP.length + 5) set(rung); } } }
      if (now - last < beat - 4.3) return false; const d = now - last; if (last && d < 1500) { const own = d > beat * LATE && spent > beat * OWN; if (own) hitches++; gaps.push(own ? beat : d); } if (gaps.length > 60) gaps.shift(); last = now; spent = 0; return busy <= 2;
    },
    /** cpu: how long the processor took for this frame */
    sent(cpu = 0) { spent = cpu; const t = performance.now(); busy++; const done = () => { busy--; lags.push(performance.now() - t); if (lags.length > 60) lags.shift(); }; dev ? dev.queue.onSubmittedWorkDone().then(done) : setTimeout(done, 0); },
    step() {
      const now = performance.now(), late1 = beat * LATE; if (now - changed < 1200 || (gaps.length < 30 && !(gaps.length > 5 && gaps.reduce((a, b) => a + b, 0) > gaps.length * 90))) return;       // crawling is seen after a few frames, a small stutter after thirty
      ms = mid(lags, .75); const n = gaps.length, late = gaps.filter(x => x > late1).length / n, all = gaps.length < 30 ? 1 : [0, 1, 2, 3, 4].filter(i => gaps.slice(Math.floor(i * n / 5), Math.floor((i + 1) * n / 5)).some(x => x > late1)).length / 5;
      if ((late > .10 && all > .75) || (dev && ms > 75)) { if (rung === tried) wait = Math.min(120000, wait * 1.8); falls++; set(rung + (mid(gaps, .5) > 90 ? 4 : late > .35 ? 2 : 1)); calm = now; }      // a step up that did not hold is not tried again soon
      else if (late > .05 && all > .5) calm = now; else if (rung > roof() && now - (calm || (calm = now)) > wait) { if (rung === tried) wait = Math.max(6000, wait * .6); set(rung - 1); tried = rung; calm = now; }
    },
  };
}
