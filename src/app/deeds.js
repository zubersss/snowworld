// Watches a run for what is worth writing down.
import { kept, soon } from './store.js';
export function createDeeds({ play, rounds, hours, felled }) {
  const F = kept.feats; let fresh = [], hush = 0, noise = 0, free = 0, used = new Set(), cut = 0;
  const done = id => { if (F[id]) return; F[id] = Date.now(); fresh.push(id); soon(); };
  play.fate.onfree = () => { if (++free >= 10) done('loose'); };
  return {
    get fresh() { return fresh; }, start() { fresh = []; hush = free = 0; used = new Set(); noise = play.powers.noise.casts ?? 0; cut = felled.count ?? 0; },
    given(d) { done('first'); if (hours.t < .5 && hours.nights === 1 && hours.clock < 260) done('early'); if (d.thin < .25) done('thin'); if (rounds.doors.every(q => q.state === 'well')) { done('round'); if (rounds.round >= 3) done('third'); } }, found() { done('second'); if (rounds.round >= 3 && !rounds.lost) done('nobody'); },
    update(dt) { const P = play.powers; if (hours.nights >= 2) done('dawn'); if (hours.nights >= 3) done('two'); const c = P.noise.casts ?? 0; if (c !== noise) { noise = c; hush = 0; used.add(P.power.id); if (used.size >= 7) done('all'); } else if (hours.t > .85 && !play.fate.over) { hush += dt; if (hush > 180) done('quiet'); } if ((felled.count ?? 0) > cut) done('fell'); if (play.horde.tally >= 50) done('many'); },
  };
}
