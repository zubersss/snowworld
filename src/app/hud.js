// What stands over the valley while he walks: the way to the door that waits, the doses he has left, one line of words when there is something to say, and the small button that stops time.
import { kept } from './store.js';
import { clock } from './menu.js';
export function createHud({ root, onpause }) {
  const el = document.createElement('div'); el.id = 'over'; el.hidden = true;
  el.innerHTML = '<div id="way"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l6 16-6-4-6 4z"/></svg><span></span><i class="doses"></i><b><u></u></b></div><p id="word" role="status"></p><button id="stop" aria-label="Pause"><i></i><i></i></button><output id="rate" hidden></output><output id="tally"><b></b><span></span></output>'; root.append(el);
  const way = el.firstChild, arrow = way.querySelector('svg'), text = way.querySelector('span'), pips = way.querySelector('.doses'), bar = way.querySelector('b'), fill = bar.firstChild, word = el.querySelector('#word'), rate = el.querySelector('#rate'), tally = el.querySelector('#tally'), lived = tally.firstChild, felled = tally.lastChild;
  el.querySelector('#stop').addEventListener('click', () => onpause()); let line = '', turn = 99, doses = -1, part = -1, until = 0, seen = 0, said = 0, n = 0, from = 0, k = -1, hold = null, second = -1, count = -1; const queue = [];
  const speak = (t, s) => { word.textContent = t; word.classList.add('on'); until = said + s; };
  return {
    el, show(v) { el.hidden = !v; if (!v) { queue.length = 0; hold = null; until = 0; word.classList.remove('on'); } },
    /** one line for some seconds, after the ones before it */
    say(t, s = 5.5) { if (queue.length < 4) queue.push([t, s]); },
    /** a line that stays until it is taken away: hold(null) */
    hold(t) { if (t === hold) return; hold = t; if (t) speak(t, 1e9); else { until = Math.min(until, said + .1); } }, get held() { return hold; },
    /** t: rounds.target; yaw: where he looks; him: where he stands */
    update(dt, { target, doses: d, part: p, yaw, him, fighting, time, dead }) {
      if (tally.hidden === kept.set.tally) tally.hidden = !kept.set.tally; if (Math.floor(time) !== second) { second = Math.floor(time); lived.textContent = clock(time); } if (dead !== count) { count = dead; felled.textContent = dead ? `${dead} defeated` : ''; }
      said += dt; if (said > until) { if (word.classList.contains('on')) { word.classList.remove('on'); until = said + .35; } else if (queue.length && !hold) speak(...queue.shift()); }
      const mode = kept.set.way; if (him.speed > .4) seen = Math.max(0, seen - dt); else seen = Math.min(4, seen + dt * 3); const want = !target || mode === 'never' ? 0 : fighting ? .25 : mode === 'still' ? Math.min(1, seen / 2) : target.far < 3 ? 1 : .86; if (Math.abs(want - k) > .04) { k = want; way.style.opacity = want; }
      if (target) { const m = target.far > 20 ? Math.round(target.far / 5) * 5 : Math.round(target.far), t = p > 0 ? 'Stand still. They are coming to the door' : target.far < 2.6 ? 'Stand still at the door' : `${target.name}, ${m} m`; if (t !== line) { line = t; text.textContent = t; } const a = Math.atan2(target.x - him.x, target.z - him.z) - yaw, q = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(q - turn) > .03) { turn = q; arrow.style.transform = `rotate(${(-q).toFixed(2)}rad)`; } way.classList.toggle('late', target.left < .25); way.classList.toggle('here', target.far < 2.6); }
      if (d !== doses) { doses = d; pips.innerHTML = '<u></u>'.repeat(Math.max(0, d)); } if (Math.abs(p - part) > .015 || (!p && part)) { part = p; bar.style.opacity = p > 0 ? 1 : 0; fill.style.transform = `scaleX(${p.toFixed(3)})`; }
    },
    /** one more picture was shown */
    frame(now) { if (!kept.set.rate) { if (!rate.hidden) rate.hidden = true; return; } n++; if (now - from > 1000) { rate.hidden = false; rate.textContent = Math.round(n * 1000 / (now - from)); from = now; n = 0; } },
  };
}
