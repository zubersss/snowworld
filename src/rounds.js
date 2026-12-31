// What he is here for. He carries a case of medicine down to the last people of the valley. A farmhouse whose windows are dark waits for its share: he stands at the door, it is
// opened, and the lamps are lit again. When the case is empty, another courier's case still lies somewhere in the snow; and by the time he has it, the fever is back.
// A house that waits too long falls silent and stays dark for the rest of the run. Nothing of this ends the run and nothing wins it: it is what the time he lasts is good for.
import { len } from './len.js';

export const HOMES = [{ name: 'the long house' }, { name: 'the river house' }, { name: 'the upper house' }, { name: 'the lower house' }];
// where couriers were lost: x, z, how the place is called
const LOST = [[-92.6, 7.4, 'by the old stone idol'], [120.5, 60.5, 'at the landing'], [105, -27, 'on the wood road'], [-71, -11.5, 'at the bend of the path'], [4.5, 27.5, 'by the lantern on the cart road'], [-26, 11, 'where the path meets the cart road'], [42, 38, 'below the cart road'], [126.5, -92, 'far up the wood road']];
const PATIENCE = [900, 660, 540, 450, 390], NEAR = 2.6, STAY = 2.2;      // seconds a house can wait, by round; how near the door; how long until it is opened
export function createRounds({ things, ground, solids, satchel, sound, buzz, fate, horde, hours }) {
  // the way to each door: a place before the middle of the house's lit side where he can stand
  const doors = HOMES.map((home, i) => { const h = things.place.houses[i], a = -h.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = d => { const X = 1.4 * h.scale[0], Z = 4.6 * h.scale[2] + d; return [h.at[0] + X * c + Z * s, h.at[1] + Z * c - X * s]; }; let d = 1.0; while (d < 4 && !solids.free(...at(d))) d += .2; const [x, z] = at(d); return { ...home, i, x, z, wait: 0, glow: 1 }; });
  const N = doors.length, SAFE = 7.5, S = { doses: N, round: 1, given: 0, lost: 0, phase: 'carry', site: -1, part: 0, on: false, event: null, target: null };
  const all = () => doors.every(d => d.state !== 'waits'), tell = (what, d) => S.event?.(what, d);
  const seek = him => { const far = LOST.map((p, i) => [i, len(p[0] - him.x, p[1] - him.z)]).filter(([i, d]) => i !== S.site && d > 55), near = far.filter(([, d]) => d < 90 + 50 * S.round), L = near.length ? near : far; S.site = L[Math.floor(Math.random() * L.length)][0]; S.phase = 'seek'; lay(); };
  const lay = () => { let [x, z] = LOST[S.site]; for (let k = 0; k < 24 && !solids.free(x, z); k++) { const a = k * 2.4, r = .4 + k * .12; x = LOST[S.site][0] + Math.sin(a) * r; z = LOST[S.site][1] + Math.cos(a) * r; } satchel.put(x, z, S.site * 1.7); };
  const glow = (d, v) => { d.glow = v; const h = things.homes[d.i]; h.lit.value = v; for (const l of h.lamps ?? []) l.k = v; };
  const start = () => { for (const d of doors) Object.assign(d, { state: 'waits', wait: 0, hold: 1, out: false, told: false }); Object.assign(S, { doses: N, round: 1, given: 0, lost: 0, phase: 'carry', site: -1, part: 0, target: null }); satchel.away(); for (const d of doors) glow(d, .06); };
  return Object.assign(S, {
    doors, start,
    /** the run as plain numbers, and back */
    keep: () => ({ doses: S.doses, round: S.round, given: S.given, lost: S.lost, phase: S.phase, site: S.site, homes: doors.map(d => [d.state, Math.round(d.wait)]) }),
    take(k) { start(); if (!k?.homes) return; Object.assign(S, { doses: k.doses, round: k.round, given: k.given, lost: k.lost, phase: k.phase, site: k.site }); doors.forEach((d, i) => { [d.state, d.wait] = k.homes[i] ?? ['waits', 0]; glow(d, d.state === 'well' ? 1 : d.state === 'silent' ? 0 : .06); }); if (S.phase === 'seek') { if (LOST[S.site]) lay(); else S.phase = 'carry'; } },
    /** everybody's lamps burn: how the valley looks behind the menu */
    rest() { S.on = false; satchel.away(); for (const d of doors) glow(d, 1); },
    get sites() { return LOST; },
    /** how safe a place is from the dead, 0 to 1; how far the nearest lit door is */
    refuge(x, z) { if (!S.on) return 0; for (const d of doors) if (d.state === 'well' && !d.out && len(d.x - x, d.z - z) < SAFE) return d.hold; return 0; }, homeAt(x, z) { let q = 99; for (const d of doors) q = Math.min(q, len(d.x - x, d.z - z)); return q; },
    update(dt, him) {
      // a lit door keeps the dead off, but not for ever: its lamps burn down while they press against the light, and need a while to come back
      for (const d of doors) { d.hold ??= 1; if (S.on && dt > 0) { const r = len(d.x - him.x, d.z - him.z); let n = 0; if (r < SAFE + 3) for (const b of horde.list) if (b.state === 'balk' && len(b.fig.x - d.x, b.fig.z - d.z) < SAFE + 6) n++; if (n) { d.hold = Math.max(0, d.hold - dt / 26 * Math.min(2, .5 + n * .15)); if (d.hold < .35 && !d.told) { d.told = true; tell('burns', d); } } else d.hold = Math.min(1, d.hold + dt / 90); if (d.hold <= 0) d.out = true; if (d.hold > .5) d.out = d.told = false; } const want = d.state === 'well' ? (d.out ? .12 : .35 + .65 * d.hold) : d.state === 'silent' ? 0 : .06; if (S.on && d.glow !== want) glow(d, Math.abs(want - d.glow) < .01 ? want : d.glow + (want - d.glow) * Math.min(1, dt * 1.4)); }
      if (!S.on || fate.over) return; S.target = null;
      if (S.phase === 'carry') {
        const patience = PATIENCE[Math.min(PATIENCE.length, S.round) - 1]; let best = 1e9, at = null;
        for (const d of doors) if (d.state === 'waits') { d.wait += dt; const r = len(d.x - him.x, d.z - him.z); if (d.wait > patience && r > 12) { d.state = 'silent'; S.lost++; sound.silent(); tell('silent', d); continue; } if (!d.warned && d.wait > patience * .75) { d.warned = true; tell('fading', d); } if (r < best) { best = r; at = d; } }
        if (at) { S.target = { x: at.x, z: at.z, name: at.name, far: best, left: 1 - at.wait / patience }; const still = him.speed < .5 && !fate.busy; if (best < NEAR && still) { if (!S.part) sound.knock(); S.part = Math.min(1, S.part + dt / STAY); if (S.part >= 1) { S.part = 0; at.state = 'well'; at.wait = 0; at.warned = false; S.doses--; S.given++; const thin = fate.life; fate.cap = Math.min(1, fate.cap + .35); fate.life = Math.max(fate.life, fate.cap); horde.quiet = Math.max(horde.quiet, 14); sound.door(); buzz([18, 60, 26]); tell('given', { ...at, thin }); } } else S.part = Math.max(0, S.part - dt); }
        if (all()) { if (doors.some(d => d.state === 'well')) { seek(him); tell('empty', { place: LOST[S.site][2] }); } else { S.phase = 'alone'; tell('alone'); } }
      } else if (S.phase === 'seek') {
        const r = len(satchel.x - him.x, satchel.z - him.z); S.target = { x: satchel.x, z: satchel.z, name: LOST[S.site][2], far: r, left: 1 };
        if (r < 1.7) { satchel.away(); S.round++; S.phase = 'carry'; let n = 0; for (const d of doors) if (d.state === 'well') { d.state = 'waits'; d.wait = 0; d.warned = false; n++; } S.doses = n; sound.lift(); buzz([14, 40, 14]); tell('found', { n }); }
      }
    },
  });
}
