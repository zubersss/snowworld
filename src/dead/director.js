// Who comes, from where, and when. There is no clock behind it and there are no waves: the valley leans on him, and lets go again.
// It watches how hard he is pressed at this moment (how many are on him, how near, how he is hurt). While he has it easy, something is owed; it is owed sooner when he is loud, when the
// night is deep, when he has lasted long, and later when he is wounded or has just come through something. When enough is owed, it looks at where he stands and picks what fits: a river
// gives up its drowned, deep snow its buried, a wood its sleepers, mist the ones that only move while he looks away. Afterwards the valley is quiet for a while, and that is part of it.
import { len } from '../len.js';

const R = Math.random, range = (a, b) => a + R() * (b - a), clamp = v => Math.max(0, Math.min(1, v)), TAU = Math.PI * 2;
export const WALKER = 0, HUSK = 1, WRAITH = 2, RUNNER = 3;

export function createDirector({ S, make, hear, spotNear, dry, tree, ground, water, solids, weather, hours, noise, camera, sound, light, LEVEL }) {
  const H = ground.height, D = { mood: 'lull', owed: 0, felt: 0, stay: 0, last: [], count: {}, met: {}, now: null, log: [], hush: 0, packs: [], still: 0, seenAt: [0, 0], hurtAt: -99, life: 1, calls: 0 }, due = [];
  const put = (wait, f) => due.push([S.t + wait, f]);
  /** how many he can be given at this hour, all together */
  const strength = c => { const m = c.m, v = 6 + m * 1.9 + Math.max(0, m - 8) * 1.2 + (c.nights - 1) * 5; return v * (.55 + .5 * c.night) * (.55 + .45 * c.life) * S.hard; };
  const look = s => { const m = S.t / 60, night = hours.t; let woods = 0; for (let i = 0; i < 6; i++) { const a = i * 1.047; if (tree(s.x + Math.sin(a) * 11, s.z + Math.cos(a) * 11)) woods++; }
    return { m, night, day: S.day > .08, nights: hours.nights ?? 1, mist: weather.u.mist.value, storm: weather.u.strength.value, river: ground.riverDist(s.x, s.z), woods: woods / 6, life: S.fate?.life ?? 1, loud: Math.min(1, noise.level), still: D.still, home: S.homeAt?.(s.x, s.z) ?? 99, room: S.room() - S.list.length }; };
  const ahead = s => len(s.vx, s.vz) > .4 ? Math.atan2(s.vx, s.vz) : (() => { const m = camera.matrixWorld.elements; return Math.atan2(-m[8], -m[10]); })();
  const kindOf = c => { const r = R(); return r < .34 + .04 * c.nights ? HUSK : WALKER; };
  /** one of them is made, not in the same picture as the next one: a crowd arrives body by body */
  const bring = (i, s, what) => put(i * .07, () => { if (S.room() <= S.list.length) return; const p = what(); if (p) p.enc = D.now?.id; });
  const omen = (name, v, x, z, o) => sound.omen?.(name, v, x, z, o);

  // --- what can happen. when: does it fit here; much: how gladly; run: does it, and says how many ------------------------------------------------
  const E = {
    /** asleep in the wood ahead of him, lying and standing: he can go round them, or through them */
    sleepers: { rest: 60, when: c => c.woods > .15 && c.m > .3, much: c => c.day ? 3 : c.m > 8 ? .3 : 1, run(c, s, n) { const a = ahead(s) + range(-.5, .5), p = spotNear(s, a, range(27, 40), { woods: true }); if (!p) return 0; n = Math.min(9, n); for (let i = 0; i < n; i++) bring(i, s, () => { const q = dry(p[0], p[1], 7, 1.7); return q && make(kindOf(c), q[0], q[1], R() * TAU, 'sleep'); }); return n; } },
    /** a long walk of them, going somewhere, past him. They have not heard him yet */
    march: { rest: 150, when: c => c.night > .35 && c.m > 2.2 && c.room > 7, much: c => 1.5 + c.mist, run(c, s, n) { n = Math.max(7, Math.round(n * 1.35)); const a = ahead(s) + range(-1.2, 1.2), side = R() < .5 ? 1 : -1, from = spotNear(s, a + side * .9, range(44, 56), {}); if (!from) return 0;
      const pass = range(9, 17), mx = s.x + Math.sin(a) * pass, mz = s.z + Math.cos(a) * pass, dx = mx - from[0], dz = mz - from[1], l = len(dx, dz) || 1, pack = { x: from[0], z: from[1], dx: dx / l, dz: dz / l, left: l + 46, v: .62 + .12 * R(), n: 0, turn: Math.atan2(dx, dz) }; D.packs.push(pack);
      for (let i = 0; i < n; i++) bring(i, s, () => { const back = i * .85 + range(0, 1.4), off = range(-2.6, 2.6), x = pack.x - pack.dx * back - pack.dz * off, z = pack.z - pack.dz * back + pack.dx * off, q = dry(x, z, 1.5, .8); if (!q) return null; const b = make(i === 2 && c.m > 7 && R() < .5 ? RUNNER : kindOf(c), q[0], q[1], pack.turn, 'march'); if (b) { b.pack = pack; b.back = back; b.off = off; pack.n++; } return b; }); omen('bowed', .5, from[0], from[1]); return n; } },
    /** what he did was heard: they break out of the trees on one side, all at once */
    treeline: { rest: 75, when: c => !c.day && (c.loud > .25 || S.alarm > .35 || c.m > 6), much: c => 1 + 3 * c.loud + 1.5 * S.alarm, run(c, s, n) { const a = ahead(s) + (R() < .6 ? range(-.7, .7) : range(1.6, 4.6)), p = spotNear(s, a, range(32, 46), { woods: true }) ?? spotNear(s, a, range(38, 50), {}); if (!p) return 0; const wide = 5 + n * .8, X = Math.cos(a), Z = -Math.sin(a);
      for (let i = 0; i < n; i++) bring(i, s, () => { const o = ((i + R()) / n - .5) * 2 * wide, q = dry(p[0] + X * o, p[1] + Z * o, 3, .9); const b = q && make(c.m > 3 && R() < .07 + .02 * c.m ? RUNNER : kindOf(c), q[0], q[1], a + Math.PI, 'still'); if (b) { b.late = S.t + .4 + R() * 2.2; b.heat = .7; b.goalX = s.x; b.goalZ = s.z; } return b; }); omen('farhowl', 1.2, p[0], p[1]); put(1.4, () => omen('snap', 1, p[0], p[1])); return n; } },
    /** the snow round him stirs */
    graves: { rest: 140, when: c => !c.day && c.m > 3 && c.river > 6 && c.home > 14, much: c => .8 + c.night + c.still * .05, run(c, s, n) { n = Math.max(3, Math.min(9, Math.round(n * .7))); const a0 = R() * TAU; for (let i = 0; i < n; i++) put(.5 + i * .33 + R() * .3, () => { const a = a0 + i * 2.4, m = S.him ?? s, q = dry(m.x + m.vx * 2.2 + Math.sin(a) * range(6, 12), m.z + m.vz * 2.2 + Math.cos(a) * range(6, 12), 2.5, 1, .45); if (!q) return; const b = make(R() < .75 ? HUSK : WALKER, q[0], q[1], Math.atan2(m.x - q[0], m.z - q[1]), 'buried'); if (b) { b.enc = D.now?.id; b.trap = 60; S.emerge(b); } }); omen('dig', 1.1, s.x + Math.sin(a0) * 9, s.z + Math.cos(a0) * 9); return n; } },
    /** the river lets go of its drowned */
    drowned: { rest: 90, when: c => c.river < 15 && !c.day && c.m > 1, much: c => 2.6, run(c, s, n) { n = Math.max(2, Math.min(8, Math.round(n * .8))); let k = 0; for (let i = 0; i < n; i++) { let q = null; for (let j = 0; j < 30 && !q; j++) { const a = R() * TAU, d = range(6, 24), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (LEVEL - H(x, z) > .5 && !S.list.some(o => len(o.fig.x - x, o.fig.z - z) < 1.6)) q = [x, z]; } if (!q) continue; k++; put(i * .4, () => { const b = make(R() < .6 ? HUSK : WALKER, q[0], q[1], Math.atan2(s.x - q[0], s.z - q[1]), 'wet'); if (b) { b.up = true; b.enc = D.now?.id; b.heat = .6; b.goalX = s.x; b.goalZ = s.z; } }); } if (k) omen('wade', .9, s.x, s.z); return k; } },
    /** the mist thickens, and they stand in it. They only come while he looks somewhere else */
    watchers: { rest: 200, when: c => !c.day && c.night > .5 && c.m > 4 && c.storm < 1.1, much: c => .5 + 1.6 * c.mist, run(c, s, n) { n = Math.max(3, Math.min(7, Math.round(n * .5))); weather.brew?.({ mist: .42, strength: -.25, left: 75 }); const a0 = R() * TAU; for (let i = 0; i < n; i++) put(3 + i * .5, () => { const m = S.him ?? s, a = a0 + i / n * TAU + range(-.3, .3), q = dry(m.x + Math.sin(a) * range(17, 25), m.z + Math.cos(a) * range(17, 25), 4, 1); if (!q) return; const b = make(WRAITH, q[0], q[1], Math.atan2(m.x - q[0], m.z - q[1]), 'hunt', 'shy'); if (b) { b.enc = D.now?.id; b.goalX = m.x; b.goalZ = m.z; } }); omen('whisper', 1, s.x + Math.sin(a0) * 6, s.z + Math.cos(a0) * 6); return n; } },
    /** the quick ones hunt together: from different sides, not all at once */
    pack: { rest: 120, when: c => !c.day && c.m > 5, much: c => .7 + .06 * c.m, run(c, s, n) { n = Math.max(2, Math.min(3 + c.nights + Math.floor(c.m / 12), Math.round(n * .3) + 1, 7)); const a0 = ahead(s) + Math.PI * R(); for (let i = 0; i < n; i++) bring(i * 3, s, () => { const p = spotNear(S.him ?? s, a0 + i / n * TAU, range(30, 42), {}); const b = p && make(RUNNER, p[0], p[1], Math.atan2(s.x - p[0], s.z - p[1]), 'still'); if (b) { b.late = S.t + 1 + i * range(1.2, 2.6); b.heat = 1; b.goalX = s.x; b.goalZ = s.z; } return b; }); put(.6, () => omen('shriek', 1.2, s.x + Math.sin(a0) * 34, s.z + Math.cos(a0) * 34)); return n; } },
    /** low in the snow, on their hands: hard to see, and they go for the legs */
    crawlers: { rest: 110, when: c => !c.day && c.m > 2.5 && c.river > 4, much: c => .9, run(c, s, n) { n = Math.max(3, Math.min(9, Math.round(n * .7))); const a = ahead(s) + range(-1, 1), p = spotNear(s, a, range(20, 30), {}); if (!p) return 0; for (let i = 0; i < n; i++) bring(i, s, () => { const q = dry(p[0], p[1], 5, 1); const b = q && make(HUSK, q[0], q[1], a + Math.PI, 'hunt', 'low'); if (b) { b.goalX = s.x; b.goalZ = s.z; b.heat = .5; } return b; }); return n; } },
    /** one that has stood so long that the ice has grown on it like bark. Fire takes the ice off; what is thrown breaks it; the wind hardly moves it */
    giant: { rest: 240, when: c => !c.day && c.m > 8 && c.room > 4 && !S.list.some(b => b.trait === 'ice'), much: c => .5 + .05 * c.m + (D.met.giant ? 0 : 1.5), run(c, s, n) { const a = ahead(s) + range(-.7, .7), p = spotNear(s, a, range(34, 44), {}); if (!p) return 0; const g = c.m > 24 && c.nights > 1 ? 2 : 1; for (let i = 0; i < g; i++) bring(i, s, () => { const q = dry(p[0] + i * 4, p[1], 4, 1.4); const b = q && make(WALKER, q[0], q[1], a + Math.PI, 'hunt', 'ice'); if (b) { b.goalX = s.x; b.goalZ = s.z; } return b; }); const k = Math.min(8, Math.round(n * .5)); for (let i = 0; i < k; i++) bring(g + i, s, () => { const q = dry(p[0], p[1], 7, 1); const b = q && make(kindOf(c), q[0], q[1], a + Math.PI, 'hunt'); if (b) { b.goalX = s.x; b.goalZ = s.z; } return b; }); put(.3, () => omen('slam', 1.1, p[0], p[1])); put(1.5, () => omen('slam', 1.1, p[0], p[1])); return g + k; } },
    /** everything there is, from every side: once or twice in a night, when he has lasted long enough to be worth it */
    tide: { rest: 420, when: c => c.night > .85 && c.m > 11 && c.life > .55 && c.room > 12, much: c => .35 + .03 * c.m, run(c, s, n) { n = Math.round(Math.min(c.room, Math.max(16, n * 2.1))); for (let i = 0; i < 3; i++) put(i * 2.2, () => omen('farhowl', 1.7, s.x + Math.sin(i * 2.1) * 40, s.z + Math.cos(i * 2.1) * 40)); let made = 0; const sides = [0, 1, 2, 3].map(i => i * TAU / 4 + R() * .8); for (let i = 0; i < n; i++) { made++; put(4 + i * .28, () => { const m = S.him ?? s, p = spotNear(m, sides[i % 4] + range(-.35, .35), range(32, 46), {}); if (!p) return; const r = R(), b = make(r < .12 ? RUNNER : r < .16 ? WRAITH : kindOf(c), p[0], p[1], Math.atan2(m.x - p[0], m.z - p[1]), 'hunt'); if (b) { b.enc = D.now?.id; b.heat = .8; b.goalX = m.x; b.goalZ = m.z; } }); } return made; } },
  };
  /** one or two between the trunks: there is always somebody */
  const stray = (c, s) => { const near = S.list.length && S.list.reduce((q, b) => Math.min(q, b.near), 1e9) < 34; if (near && R() < .5) return; S.bring(c.day || R() < .75 ? 'trunk' : 'open', s, near ? 0 : 1) ?? (c.day ? null : S.bring('open', s, 1)); if (!c.day && R() < .10 + .3 * (c.mist > .45) && !S.list.some(b => b.kind === WRAITH)) S.bring('mist', s); };
  let id = 0;
  const choose = (c, s) => {
    const L = Object.entries(E).filter(([k, e]) => (D.count[k] ?? -1e9) + e.rest < S.t && e.when(c)).map(([k, e]) => [k, e, e.much(c) * (D.last[0] === k ? .15 : D.last[1] === k ? .5 : 1) * (D.met[k] ? 1 : 1.6)]); let sum = L.reduce((a, q) => a + q[2], 0);
    for (let tries = 0; tries < 4 && L.length; tries++) { let r = R() * sum, i = 0; while (i < L.length - 1 && (r -= L[i][2]) > 0) i++; const [k, e, w] = L[i]; if (begin(k, c, s)) return k; sum -= w; L.splice(i, 1); } return null;
  };
  const begin = (k, c, s, least = 1) => { const n = Math.max(least, Math.min(c.room, Math.round(strength(c) * range(.75, 1.2)))); D.now = { k, id: ++id, t: S.t, n: 0 }; const got = E[k].run(c, s, n); if (!got) { D.now = null; return false; } D.now.n = got; D.met[k] = (D.met[k] ?? 0) + 1; D.count[k] = S.t; D.last = [k, ...D.last].slice(0, 3); D.mood = 'press'; D.stay = 0; D.idle = 0; D.owed = 0; D.log.push([Math.round(S.t), k, got]); if (D.log.length > 60) D.log.shift(); return true; };

  return Object.assign(D, {
    names: Object.keys(E), look, strength,
    /** for tests: this one, now */
    force(k, s) { return begin(k, { ...look(s), room: S.room() - S.list.length }, s); },
    /** every picture: whoever is due arrives */
    step() { for (let i = 0, n = 0; i < due.length && n < 2; i++) if (due[i][0] <= S.t) { const f = due.splice(i--, 1)[0][1]; n++; f(); } },
    clear() { due.length = 0; Object.assign(D, { mood: 'lull', owed: .5, idle: 0, opened: false, felt: 0, stay: 0, last: [], count: {}, now: null, log: [], still: 0, packs: [], met: {}, hush: 0 }); },
    /** twice a second */
    think(s, dt = .5) {
      const c = look(s), F = S.fate, life = c.life; if (life < D.life - .02) D.hurtAt = S.t; D.life = life; if (len(s.x - D.seenAt[0], s.z - D.seenAt[1]) > 9) { D.seenAt = [s.x, s.z]; D.still = 0; } else D.still += dt;
      let press = 0, left = 0; for (const b of S.list) { if (b.state === 'broken' || b.state === 'buried') continue; const hot = ['hunt', 'blow', 'grab', 'hold', 'leap', 'crouch', 'maul', 'notice'].includes(b.state); if (hot) press += Math.max(0, 1 - b.near / 28) * (b.trait === 'ice' ? 2.5 : b.kind === RUNNER ? 1.5 : 1); if (D.now && b.enc === D.now.id && b.near < 60) left++; }
      const want = clamp(press / (4 + c.m * .35)) * .7 + (1 - life) * .35 + (S.t - D.hurtAt < 6 ? .25 : 0) + (F?.holder ? .3 : 0); D.idle = press < .06 ? D.idle + dt : 0; D.felt += (Math.min(1, want) - D.felt) * (want > D.felt ? .35 : .06); D.stay += dt;
      for (let i = D.packs.length - 1; i >= 0; i--) { const p = D.packs[i]; p.x += p.dx * p.v * dt; p.z += p.dz * p.v * dt; p.left -= p.v * dt; if (p.left < 0 || !S.list.some(b => b.pack === p)) { D.packs.splice(i, 1); for (const b of S.list) if (b.pack === p) b.pack = null; } }
      const few = c.day ? 2 : 2 + Math.round(1.3 * c.night + Math.min(5, c.m * .3)), up = S.list.filter(b => b.state !== 'broken' && b.state !== 'buried' && b.state !== 'wet').length; D.hush -= dt;
      if (D.mood === 'press') { if (c.m > 7 && D.stay > 12 && D.felt < .4 && life > .4 && c.room > 9 && (D.extra = (D.extra ?? 0) + dt * (.018 + .0012 * Math.min(25, c.m)) * S.hard) > 1) { D.extra = 0; choose(c, s); }      /* later in the night two things can happen at once */
        const over = !due.length && (left < Math.max(1, D.now.n * .25) || D.stay > (D.now.k === 'march' || D.now.k === 'sleepers' ? 70 : 110) || (D.idle > 14 && D.stay > 26 && !['march', 'sleepers', 'watchers'].includes(D.now.k))); const slipped = D.idle > 14 && D.now.n > 2; if (over) { D.mood = slipped ? 'lull' : 'ease'; D.stay = 0; if (slipped) D.owed = .55; D.long = (D.now.k === 'tide' ? 45 : Math.max(6, 15 - .6 * c.m)) + 24 * D.felt + 28 * (1 - life); S.onease?.(D.now.k); D.now = null; } }
      else if (D.mood === 'ease') { if (D.stay > D.long && D.felt < .45) { D.mood = 'lull'; D.stay = 0; D.owed = Math.max(D.owed, 0); } }
      else if (!D.opened && !c.day && S.t > 24 && S.t < 240) { D.opened = true; D.now = null; const k = c.river < 12 ? 'drowned' : 'treeline'; begin(k, { ...c, loud: 1, room: Math.max(5, c.room) }, s, Math.round(6 * S.hard)); }      /* the first ones come early, and from one side */
      else if (S.quiet <= 0) { D.owed += dt * (.028 + .0028 * Math.min(20, c.m) + .014 * c.night + .030 * c.loud + .02 * S.alarm + .0006 * Math.min(40, D.still)) * (1 - .8 * D.felt) * (.45 + .55 * life) * (c.day ? .6 : 1) * S.hard; if (D.owed >= 1 && c.room > 2) { if (!choose(c, s)) D.owed = .7; } }
      if (D.hush < 0 && D.mood !== 'ease' && up < few && c.room > 4) { D.hush = range(5, 11); stray(c, s); }
      if (D.hush < 0 && D.mood === 'lull' && R() < .02 && !c.day) { D.hush = 6; S.bring(c.river < 17 && R() < .6 ? 'river' : 'snow', s); }
    },
  });
}
