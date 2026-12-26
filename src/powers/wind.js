// WIND. It is never made, only led. Gust: a blast at once; held, he draws a road through the air with his look, and whatever lies in it is carried along it and thrown off its end.
// The road stays open a while after he lets go. Whirlwind: it keeps what it takes, walks where he looks, and Scatter flings all of it out that way.
// Burst: he draws the air in round him, and gives it back. With the valley's own wind behind him everything is stronger: the vane on the button shows how it blows.
import { len } from '../len.js';
const R = Math.random, range = (a, b) => a + R() * (b - a), N = 24;
export function createWind(P) {
  const { gusts, weather, sound, fx, flood, flames, ground, marks, noise, zones, buzz, shake, gravityFx, strands, loose, blaze, hand, kit, LEVEL } = P, E = gusts.eye.value, K = gusts.lean.value, H = [0, 0, 0], q4 = [0, 0, 0, 0], floor = (x, z) => Math.max(LEVEL, ground.height(x, z));
  let w = null, road = null, breath = null, whirl = 0;
  /** how much the valley's wind helps: .8 against it, 1.35 with it */
  const help = a => { const D = weather.u.dir.value, k = (D.x * a.dx + D.y * a.dz) * Math.min(1, weather.u.strength.value); return 1 + (k > 0 ? .35 : .2) * k; };
  const blow = (x, z, dx, dz, p, wide, reach, soft) => { const g = gusts.cast(x, z, dx, dz, p); g.width = wide; g.reach = reach; g.soft = soft; return g; };

  // --- the road: from his hand through every place his look has rested on ---------------------------------------------------------
  const lay = (a, dt) => {
    const w = road; if (w.held) { hand(1, H); const s = w.from, k = Math.min(1, dt * 14); s[0] += (H[0] + a.dx * .5 - s[0]) * k; s[1] += (H[1] - s[1]) * k; s[2] += (H[2] + a.dz * .5 - s[2]) * k; const e = w.end, q = Math.min(1, dt * 7), far = Math.min(a.far, 26 + w.size * .3), X = a.x + a.dx * far, Z = a.z + a.dz * far; e[0] += (X - e[0]) * q; e[2] += (Z - e[2]) * q; e[1] += (floor(e[0], e[2]) + 1.1 + Math.max(0, a.up) * far * .5 - e[1]) * q;
      const l = w.knots.at(-1) ?? s, d = len(e[0] - l[0], e[2] - l[2]); if (w.t > .3 && d > 3.4 && (w.knots.length === 0 || Math.abs(w.turned) > .3)) { w.knots.push([...e]); w.turned = 0; if (w.knots.length > 7) w.knots.shift(); } w.turned += Math.atan2(a.dx * w.dz - a.dz * w.dx, a.dx * w.dx + a.dz * w.dz); w.dx = a.dx; w.dz = a.dz; }
    const r = w.wide, last = w.knots.at(-1), near = last && len(last[0] - w.end[0], last[2] - w.end[2]) < 2.2, K = [...w.knots.slice(0, near ? -1 : undefined), w.end], Q = [[...w.from, .22]]; if (K.length === 1) { const e = K[0]; Q.push([(w.from[0] + e[0]) / 2, (w.from[1] + e[1]) / 2 + .15, (w.from[2] + e[2]) / 2, r * .7]); } K.forEach((k, i) => Q.push([...k, r * (.7 + .3 * (i + 1) / K.length)])); w.line.to(Q);
    for (let i = 0; i < N; i++) { strands.at(w.line, i / (N - 1), q4); w.S.set(q4, i * 7); } for (let i = 0; i < N; i++) { const o = i * 7, p = Math.max(0, i - 1) * 7, n = Math.min(N - 1, i + 1) * 7, x = w.S[n] - w.S[p], y = w.S[n + 1] - w.S[p + 1], z = w.S[n + 2] - w.S[p + 2], l = len(x, y, z) || 1; w.S[o + 4] = x / l; w.S[o + 5] = y / l; w.S[o + 6] = z / l; }
  };
  const open = (a, p) => { if (road) shut(.25); hand(1, H); const y = floor(a.ax, a.az), far = Math.min(a.far, 26); road = { held: true, t: 0, p, size: a.size, wide: Math.min(3.4, .8 + a.size * .05), from: [H[0] + a.dx * .5, H[1], H[2] + a.dz * .5], end: [a.x + a.dx * far, floor(a.x + a.dx * far, a.z + a.dz * far) + 1.1, a.z + a.dz * far], knots: [], turned: 0, dx: a.dx, dz: a.dz, left: .5, beat: 0, pulse: .5, S: new Float32Array(N * 7), k: 1 }; road.line = strands.add('line', [[H[0], H[1], H[2], .2], [a.ax, y + 1, a.az, 1]]); lay(a, 0);
    road.wisp = strands.wisps(road.line, { k: 1.6, wide: 1.05, speed: 1 }); road.snow = strands.flow(road.line, { much: .38, wide: 1.05, size: .036, streak: 16, mix: .75, dark: [.10, .14, .26] }); road.leaf = strands.flow(road.line, { much: .34, wide: .95, size: .075, streak: 1.6, mix: 1, dark: [.34, .13, .06], spin: 5 }); };
  const shut = (t = .7) => { if (!road) return; road.line.out(t); for (const f of [road.snow, road.leaf]) f.out(); road = null; };
  /** the air along the road: how strongly it holds what is at x, y, z (0 to 1), and how fast it wants it to go */
  const carry = (x, y, z, o) => {
    const w = road; if (!w || w.t < .12) return 0; let b = 1e9, k = 0; for (let i = 0; i < N; i++) { const j = i * 7, X = x - w.S[j], Z = z - w.S[j + 2], d = X * X + Z * Z; if (d < b) { b = d; k = j; } } const S = w.S, r = S[k + 3] * 1.1 + .55, d = Math.sqrt(b); if (d > r || Math.abs(y - S[k + 1]) > r + 1.6) return 0; const e = Math.min(1, 1.5 * (1 - d / r) + .25), v = w.v;
    o[0] = S[k + 4] * v + (S[k] - x) * 1.6; o[1] = S[k + 1] + .3; o[2] = S[k + 6] * v + (S[k + 2] - z) * 1.6; return e;
  };
  const along = (dt, a) => {
    const w = road; w.t += dt; if (!w.held && (w.left -= dt) < 0) return shut(); lay(a, dt); const L = Math.max(4, w.line.long); w.v = (9 + 3.5 * w.p) * (w.held ? 1 : 1.25); w.wisp.speed = w.v * 1.5 / L; w.snow.speed = w.v / L; w.leaf.speed = w.v * .7 / L; w.beat -= dt; w.pulse -= dt; const S = w.S;
    if (w.pulse < 0) { w.pulse = .45; w.n = ((w.n ?? -1) + 1) % 3; const j = Math.floor((w.n + .1) * N / 3) * 7; blow(S[j], S[j + 2], S[j + 4], S[j + 6], 1, S[j + 3] * 1.1, L / 3 + 4, true); if (w.held) sound.blast(.35 + .25 * w.p); }
    if (w.beat < 0) { w.beat = .10; for (let n = 0; n < 2; n++) { const j = Math.floor(R() * N) * 7, y = floor(S[j], S[j + 2]); if (S[j + 1] - y < 2.6 && !n) flames.puff(1, S[j] + (R() - .5) * S[j + 3], y + .25, S[j + 2] + (R() - .5) * S[j + 3], S[j + 4] * w.v * .8, .7 + R(), S[j + 6] * w.v * .8, .5 + S[j + 3] * .36, .8 + R() * .4, .42); if (n) { loose.wake(S[j], S[j + 2], S[j + 3] * 1.2, .35 + w.p * .22, 4); if (blaze.burning) blaze.fan(S[j], S[j + 2], S[j + 4], S[j + 6], S[j + 3], 4, w.p); } } }
    noise.add(dt * .5 * w.p, S[N * 7 - 7], S[N * 7 - 5]);
  };

  // --- all round him ----------------------------------------------------------------------------------------------------------------
  const ring = (a, p, r) => { gusts.burst(a.x, a.z, p, r); const y = ground.height(a.x, a.z); gravityFx.wave(a.x, y, a.z, r * .8, .5 + p * .25); for (let i = 0; i < 16; i++) { const q = i / 16 * 6.283 + R() * .4, X = a.x + Math.sin(q) * 1.4, Z = a.z + Math.cos(q) * 1.4; flames.puff(1, X, ground.height(X, Z) + .3, Z, Math.sin(q) * (9 + p * 6), .6 + R() * (1 + p * .5), Math.cos(q) * (9 + p * 6), 1.1 + p * .7, 1.1 + R() * .5, .9); } loose.wake(a.x, a.z, r * .7, .3 + p * .25, 16); loose.blast(a.x, a.z, r, .3 * p); sound.blast(p * 1.1); noise.add(.7 + p * .6, a.x, a.z); shake(.25 + p * .15); };

  const scatter = { name: 'Scatter', icon: 'scatter', cost: .05, move: 2, wide: a => a.size * .5, down(a) { // everything it has taken goes where he looks
    if (!w) return 0; const X = a.ax - w.x, Z = a.az - w.z, l = len(X, Z) || 1, near = l < 3, dx = near ? a.dx : X / l, dz = near ? a.dz : Z / l, r = w.r * 1.7 + 1, v = 13 + w.force * 2; for (const b of P.crowd?.list ?? []) if (b.state === 'thrown' && len(b.fig.x - w.x, b.fig.z - w.z) < r) { const s = (R() - .5) * .5; b.vx = (dx + dz * s) * v; b.vz = (dz - dx * s) * v; b.vy = 3 + R() * 2.5; b.swirl = 0; b.hp -= .18; }
    for (const p of loose.pool) if (len(p.x - w.x, p.z - w.z) < r) { const s = (R() - .5) * .8, k = v * (.8 + R() * .5); p.vx = (dx + dz * s) * k; p.vz = (dz - dx * s) * k; p.vy = 2 + R() * 4; p.rest = 0; }
    const g = blow(w.x - dx * w.r, w.z - dz * w.r, dx, dz, 2.6, w.r * 1.2, 26 + w.r * 3); if (w.fire > .3) for (let i = 0; i < 5; i++) P.by.fire.hits.push({ x: w.x + dx * (2 + i * 3), z: w.z + dz * (2 + i * 3), r: 1.6 + i * .3, p: .8, t: 0, dx, dz }); for (let i = 0; i < 18; i++) { const s = (R() - .5) * 1.1, k = v * (.6 + R() * .8), y = floor(w.x, w.z) + .4 + R() * w.high * .5; flames.puff(1, w.x + (R() - .5) * w.r, y, w.z + (R() - .5) * w.r, (dx + dz * s) * k, R() * 2, (dz - dx * s) * k, 1.4 + w.r * .3, 1.2 + R() * .6, .9); }
    ring({ x: w.x, z: w.z }, 1.2, w.r * 2); sound.blast(2.4); buzz([30, 20, 110]); shake(.4); noise.add(2, w.x, w.z); w.life = 0; w.walk = false; w.force *= .35; return g ? 2 : 1; } };
  const S = {
    id: 'wind', tint: [.80, .96, 1.10], carry,
    keys: [
      { name: 'Gust', icon: 'gust', cost: .06, drain: .06, wide: a => Math.min(3.4, .8 + a.size * .05) * 1.5, down(a) { const p = (1 + Math.min(1.5, a.size / 14)) * help(a); blow(a.x + a.dx * .5, a.z + a.dz * .5, a.dx, a.dz, p, Math.max(1.3, a.size * .22), 24 + a.size * 1.5); sound.blast(p); sound.leaves(1); noise.add(.5 + p * .4, a.x, a.z); open(a, p); return p; },
        hold(dt, c, a, t) { if (!road) return; road.left = 2.2 + 2.6 * c; road.p = Math.min(3, (1.2 + c * .9) * help(a)); weather.push(a.dx, a.dz, Math.min(1.2, t * .4)); shake(.05 + c * .05); if (R() < dt * 2) buzz(10); },
        up(c, a, t) { if (!road) return 0; road.held = false; if (t < .3) { road.left = .45; return 0; } const j = 0, S = road.S; blow(S[j], S[j + 2], S[j + 4], S[j + 6], 2, road.wide, 30, true); sound.blast(1.2 + c); buzz([20, 20, 50]); return .5 + c; }, off() { if (road) { road.held = false; road.left = .2; } } },
      { name: 'Whirlwind', icon: 'whirl', send: .14, then: () => w?.walk && w.force > 1 ? scatter : null, down(a) { w = { x: a.ax, z: a.az, r: a.size * .12, goal: a.size * .5, vx: 0, vz: 0, force: 0, high: 2, t: 0, free: false, life: 1e9, scar: 0, beat: 0 }; sound.roar(.01); },
        hold(dt, c, a) { if (!w || w.free) return; w.x += (a.ax - w.x) * Math.min(1, dt * 2); w.z += (a.az - w.z) * Math.min(1, dt * 2); w.force = .8 + c * 3.6; w.r = w.goal * (.35 + .5 * c); w.high = 2 + c * (4 + w.goal * 1.9); shake(c * .06); },
        up(c) { if (!w || w.free) return 0; w.free = true; if (c < .25) { w.life = .7; return .5; } w.walk = true; w.life = 6 + 9 * c; w.r = w.goal * (.6 + .3 * c); w.force = 2.4 + 2.2 * c; w.high = 5 + w.goal * 2.3 * (.5 + .5 * c); noise.add(1 + c, w.x, w.z); buzz([30, 40, 60]); return 1.4; }, off() { if (w && !w.free) { w.free = true; w.life = .2; } } },
      { name: 'Burst', icon: 'round', round: true, cost: .08, send: .16, wide: (a, c) => 5 + a.size * .3 * (1 + c), down(a) { breath = { t: 0, c: 0, x: a.x, z: a.z }; gravityFx.wave(a.x, ground.height(a.x, a.z), a.z, 5 + a.size * .15, .8, true); sound.sigh(.9); return .3; }, // the air is drawn in; snow and all that is light comes with it
        hold(dt, c, a) { const b = breath; if (!b) return; b.c = c; b.t += dt; const r = 4 + a.size * .3 * (1 + c); if (R() < dt * (30 + 40 * c)) { const q = R() * 6.283, d = r * (.5 + R() * .6), X = a.x + Math.sin(q) * d, Z = a.z + Math.cos(q) * d, v = d * 1.9; flames.puff(1, X, floor(X, Z) + .2 + R() * .8, Z, (-Math.sin(q) - Math.cos(q) * .5) * v, .3 + R() * .5, (-Math.cos(q) + Math.sin(q) * .5) * v, .5 + R() * .7, .8, .8); } if (R() < dt * 2.2) gravityFx.wave(a.x, ground.height(a.x, a.z), a.z, r, .25 + c * .4, true); if (R() < dt * 8) loose.wake(a.x, a.z, r, .2 + c * .3, 6); for (const p of loose.pool) { const X = a.x - p.x, Z = a.z - p.z, d = len(X, Z); if (d < r && d > 1.6) { p.vx += X / d * dt * 22; p.vz += Z / d * dt * 22; p.vy += dt * 9.4; p.rest = 0; } } for (const o of P.crowd?.list ?? []) { const X = a.x - o.fig.x, Z = a.z - o.fig.z, d = len(X, Z); if (d < r && d > 2.2 && o.state !== 'broken' && !(o.frozen > 0)) { o.fig.x += X / d * dt * 1.1 * c; o.fig.z += Z / d * dt * 1.1 * c; o.fig.twitch = .5; o.breath = .2; } } shake(.03 + c * .06); },
        up(c, a) { const b = breath; breath = null; if (!b) return 0; const p = 1.2 + Math.min(.7, a.size / 26) + c * 2.2; ring(a, p, 7 + a.size * (.35 + .5 * c)); buzz([30, 30, 60 + 60 * c]); return 1 + c; }, off() { breath = null; } },
    ],
    get storm() { return road?.held ? Math.min(1, road.t / 3) : 0; }, get whirl() { return w; }, get road() { return road; },
    wear(on, dt, a) { // a small wind of his own goes round him, and picks up what lies there
      if (!on || !(dt > 0)) return; whirl += dt * 3.1; if (R() < dt * 9) { const q = whirl + R() * 2, r = range(.6, 1.1), y = Math.max(LEVEL, ground.height(a.x, a.z)); kit.mote(a.x + Math.sin(q) * r, y + range(.05, .5), a.z + Math.cos(q) * r, Math.cos(q) * 2.2, range(.5, 1.3), -Math.sin(q) * 2.2, .022, 1.3, ...(R() < .5 ? [.42, .13, .04] : [.9, 1.0, 1.25])); } },
    gauge(a, yaw) { const D = weather.u.dir.value; return { turn: (yaw ?? 0) - Math.atan2(D.x, D.y) }; },
    update(dt0, t, a, dt1) {
      if (road) along(dt0, a);
      if (!w) { if (E.w) { E.w = 0; sound.roar(0); } return; } const dt = dt0 * Math.max(.08, zones.pace(w.x, w.z)); w.t += dt;
      if (w.free) w.life -= dt; if (w.walk) { const X = a.ax - w.x, Z = a.az - w.z, l = len(X, Z) || 1, v = 7.5 * Math.min(1, l / 3), wander = Math.sin(t * .9) * .4; const tx = (X / l - Z / l * wander) * v, tz = (Z / l + X / l * wander) * v; w.vx += (tx - w.vx) * Math.min(1, dt * 1.7); w.vz += (tz - w.vz) * Math.min(1, dt * 1.7); w.x = Math.max(-165, Math.min(165, w.x + w.vx * dt)); w.z = Math.max(-165, Math.min(165, w.z + w.vz * dt)); noise.add(dt * .5, w.x, w.z); w.scar += len(w.vx, w.vz) * dt; if (w.scar > .8) { w.scar = 0; marks.comb(w.x, w.z, Math.atan2(w.vx, w.vz), w.r * .9, 2, .7, w.t); } }
      if (w.force > 1 && (w.beat -= dt) < 0) { w.beat = .35; loose.wake(w.x, w.z, w.r, .3 + w.force * .14, 5); }
      if (w.life <= 0) { w.walk = false; w.force *= Math.exp(-dt * 2.1); w.high *= Math.exp(-dt * .25); w.r += dt * .8; if (w.force < .04) { w = null; E.w = 0; sound.roar(0); fx.wet.value = 0; return; } }
      const near = ground.riverDist(w.x, w.z), wet = Math.max(0, Math.min(1, 1 - near / Math.max(1, w.r))); fx.wet.value += (wet - fx.wet.value) * Math.min(1, dt * 1.5);
      if (wet > .05 && w.force > 1) { const r = w.r * .7, a = t * 5; flood.add(w.x, w.z, r * .8, -1.6 * wet); flood.add(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, r * .6, 1.3 * wet, -Math.sin(a) * 60, Math.cos(a) * 60); w.spray ??= fx.stream(1, w.x, w.z, r, 1); w.spray.move(w.x, w.z, r, 1); } else if (w.spray) { w.spray.stop(); w.spray = null; }
      E.set(w.x, w.z, w.r, w.force); K.set(w.vx * .55, w.vz * .55, w.high, 0); sound.roar(Math.min(1, w.force / 3.8) * (w.walk ? 1 : .6));
    },
    clear() { if (w?.spray) w.spray.stop(); w = road = breath = null; E.w = 0; fx.wet.value = 0; sound.roar(0); },
  }; return S;
}
