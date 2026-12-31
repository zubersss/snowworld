// Watches a run for what is worth writing down.
import { kept, soon } from './store.js';
export function createDeeds({ play, rounds, hours, felled }) {
  const F = kept.feats; let fresh = [], hush = 0, noise = 0, free = 0, cut = 0, glass = 0, last = [];
  const done = id => { if (F[id]) return; F[id] = Date.now(); fresh.push(id); soon(); };
  play.fate.onfree = () => { if (++free >= 10) done('loose'); };
  play.horde.onease = k => { if (k === 'tide' && !play.fate.over) done('tide'); };
  play.onkill = (b, how) => { if (b.trait === 'ice') done('giant'); if (how === 'ice' && ++glass >= 5) done('shatter'); if (b.wet > .5 && b.stun > 0) done('bolted'); const t = play.fate.time; while (last.length && t - last[0] > 2) last.shift(); last.push(t); if (last.length >= 10) done('dozen'); };
  play.onbowl = n => { if (n >= 5) done('thrown'); };
  return {
    get fresh() { return fresh; }, start() { fresh = []; hush = free = glass = 0; last = []; noise = play.powers.noise.casts ?? 0; cut = felled.count ?? 0; },
    given(d) { done('first'); if (d.thin < .25) done('thin'); if (rounds.doors.every(q => q.state === 'well')) { done('round'); if (rounds.round >= 3) done('third'); } }, found() {},
    update(dt) { const P = play.powers, t = play.fate.time; if (t >= 600) done('ten'); if (t >= 3600) done('hour'); if (hours.past >= 1) done('dawn'); if (hours.past >= 2) done('two'); const c = P.noise.casts ?? 0; if (c !== noise) { noise = c; hush = 0; if (Object.keys(P.used).length >= P.list.length) done('all'); } else if (hours.t > .85 && !play.fate.over) { hush += dt; if (hush > 180) done('quiet'); } if ((felled.count ?? 0) > cut) done('fell'); const n = play.horde.tally; if (n >= 50) done('many'); if (n >= 100) done('hundred'); },
  };
}
