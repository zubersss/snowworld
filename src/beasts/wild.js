// What goes on four legs. Two herds of red deer graze under the snow, watch, take fright and run; rats live along the walls of the hamlet.
// Nothing is played back: every hoof is set down on the ground and stays there until the body has passed over it. A deer that snorts in the dark has heard something, and is heard itself.
import { len } from '../len.js';
import { pose, shapeOf } from './beastrig.js';
const { sin, cos, min, max, abs, atan2, exp, PI, floor, sqrt, random: R } = Math, range = (a, b) => a + (b - a) * R(), pick = a => a[floor(R() * a.length)], wrap = a => a - 2 * PI * Math.round(a / (2 * PI)), smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, to = (a, b, k) => a + (b - a) * min(1, k), mix = (a, b, k) => a + (b - a) * k, part = x => x - floor(x);
const KIND = {
  stag: { size: 1.02, run: 10.5, trot: 3.4, walk: 1.05, mass: 1.6, ink: .66, gloss: .10, turn: 2.6 }, hind: { size: .86, run: 11.2, trot: 3.2, walk: 1.0, mass: 1.2, ink: .60, gloss: .10, turn: 3 },
  rat: { size: .92, run: 2.9, trot: 1.1, walk: .34, mass: .12, ink: 1, gloss: .22, turn: 9, small: true },
};
// when in the round of a stride each foot comes down (left fore, right fore, left hind, right hind), and for how much of it the foot stays down: walk, trot, gallop
const FALL = [[.23, .73, 0, .5], [.5, 1, 0, .5], [.42, .53, 0, .10]], DOWN = [.63, .44, .27], ROUND = [1.12, .66, .50];
const ZERO6 = () => [0, 0, 0, 0, 0, 0];

export function createWild(o) {
  const { hides, set, ground, weather, gusts, solids, powers, horde, powder, marks, water, sound, camera, hours, blaze, LEVEL } = o, info = hides.info[set], shapes = Object.fromEntries(Object.keys(info.kinds).map(k => [k, shapeOf(info, k)])), noise = powers.noise, zones = powers.zones, all = [], herds = [], out = [0, 0, 0, 1, 0, null, 0, null], blow = [0, 0], air = [0, 0];
  let him = { x: 0, z: 0, speed: 0 }, night = 0, clock = 0, look = 0;
  const clear = (x, z) => solids.free(x, z) && ground.height(x, z) > LEVEL - .38, inView = (x, z) => { const m = camera.matrixWorld.elements, l = len(m[8], m[10]) || 1, X = x - camera.position.x, Z = z - camera.position.z, d = len(X, Z) || 1; return (-X * m[8] - Z * m[10]) / (l * d) > .52; };
  // open ground, where a herd grazes and is seen: level, dry, away from the houses, with nothing standing close by
  const MEADOWS = []; for (let x = -118; x <= 118; x += 5) for (let z = -118; z <= 118; z += 5) { const y = ground.height(x, z); if (y < LEVEL + .25 || len(x - 92, z - 43) < 24 || !solids.free(x, z)) continue; let n = 0, tilt = 0; for (let i = 0; i < 8; i++) { const a = i * PI / 4, s = sin(a), c = cos(a); if (solids.free(x + s * 3.5, z + c * 3.5)) n++; if (solids.free(x + s * 8, z + c * 8)) n++; tilt = max(tilt, abs(ground.height(x + s * 3.5, z + c * 3.5) - y)); } if (n > 13 && tilt < 1.5) MEADOWS.push({ x, z, n: n / 16 - tilt * .2 }); }
  /** open ground between r0 and r1 from a place, the best of a few by the given taste */
  const meadow = (x, z, r0, r1, taste = () => 0) => { let best = null, v = -1e9; for (const m of MEADOWS) { const d = len(m.x - x, m.z - z); if (d < r0 || d > r1) continue; const q = m.n * 2 + R() * 1.6 + taste(m, d); if (q > v) { v = q; best = m; } } return best && { x: best.x + range(-2, 2), z: best.z + range(-2, 2), r: 6 }; };
  const say = (b, what, v = 1) => sound.animal(b.k.small ? 'rat' : 'deer', what, b.x, b.y + .8, b.z, v);

  function make(kind) {
    const k = KIND[kind], K = shapes[kind], size = k.size * range(.95, 1.05), b = { kind, k, K, row: all.length, seed: R(), size, q: sqrt(K.legs[0].reach * size / .95), leg: K.legs[0].reach * size / .73, mass: k.mass, r: k.small ? .15 : .55, life: 9, burnt: 0, wx: 0, wz: 0, x: 0, y: -50, z: 0, yaw: 0, pitch: 0, roll: 0, low: 0, heave: 0, bend: 0, arch: 0, neck: 0, neck2: 0, nod: 0, turn: 0, tilt: 0, ears: [[.2, .2], [.2, .2]], limp: 0, tail: ZERO6(), feet: K.legs.map(() => ({ x: 0, y: 0, z: 0, yaw: 0, bend: 0, lx: 0, ly: 0, lz: 0, on: true, u: 0, x0: 0, y0: 0, z0: 0 })), v: 0, want: 0, w: 0, head: 0, gait: 0, phase: R(), mode: 'gone', act: 'graze', at: 0, for: 3, t: 0, wait: 0, spot: null, aim: 0, gaze: null, off: 0, steer: 0, flick: [range(0, 4), range(0, 4)], fright: 0, slope: 0, tone: range(.92, 1.08), mx: 0, my: 0, mz: 0, vx: 0, vy: 0, vz: 0, calm: 0, spin: 3, lie: 0, step: 0, near: 99, dig: 0, bed: 0, breath: R() * 3 };
    all.push(b); return b;
  }
  /** stands here, all four feet on the ground */
  function plant(b, x, z, yaw) { b.x = x; b.z = z; b.yaw = b.head = yaw; b.v = b.want = b.w = b.heave = b.limp = b.low = b.roll = b.bend = b.arch = b.lie = b.bed = b.off = 0; b.y = ground.height(x, z); b.gait = 0; b.mode = 'calm'; b.fright = 0; b.drawn = false; b.spot = null; b.near = len(x - him.x, z - him.z); b.stir = 0; const s = sin(yaw), c = cos(yaw); b.K.legs.forEach((L, i) => { const f = b.feet[i], X = (L.home[0]) * b.size, Z = L.home[1] * b.size + range(-.10, .10) * b.leg; f.x = x + c * X + s * Z; f.z = z - s * X + c * Z; f.y = ground.height(f.x, f.z); f.yaw = yaw; f.bend = 0; f.on = true; f.u = 1; }); stand(b, 1); choose(b, true); }
  /** the trunk rides on the ground between its fore and hind feet */
  function stand(b, k) { const s = b.size, a = sin(b.yaw), c = cos(b.yaw), F = b.K.fore * s, H = b.K.hind * s, hf = max(ground.height(b.x + a * F, b.z + c * F), LEVEL - .7), hh = max(ground.height(b.x + a * H, b.z + c * H), LEVEL - .7), t = -H / (F - H); b.y = to(b.y, hh + (hf - hh) * t, k); b.slope = to(b.slope, -atan2(hf - hh, F - H) * .82, k); }

  // --- going ------------------------------------------------------------------------------------------------------
  function goes(b, dt) {
    const { k, K } = b, s = b.size, q = b.q, moving = b.v > .04 || b.want > .04 || abs(wrap(b.head - b.yaw)) > .22, fast = b.v / q; b.v += max(-dt * (k.small ? 14 : 6.5), min(dt * (b.mode === 'flee' ? 8.5 : k.small ? 9 : 1.6 + b.want * .5), b.want - b.v)); if (b.v < 0) b.v = 0;
    const off = wrap(b.head - b.yaw), lim = k.turn * (fast < 1.6 ? .55 : abs(off) > .5 ? 1.7 : 1), w = max(-lim, min(lim, off * 3.2)); b.w = to(b.w, moving ? w : 0, dt * 7); b.yaw = wrap(b.yaw + b.w * dt); const slowed = 1 - .55 * smooth(.5, 1.6, abs(off)) * (fast > 1.6 ? 1 : .6), v = b.v * slowed, vx = sin(b.yaw) * v, vz = cos(b.yaw) * v;
    if (v > .01) { const [x, z] = solids.block(b.x, b.z, b.x + vx * dt, b.z + vz * dt), went = len(x - b.x, z - b.z) / (v * dt); if (went < .8) { b.v *= max(.3, 1 - dt * 9 * (1 - went)); b.steer = min(b.steer, 0); } b.x = x; b.z = z; }
    const g = fast < 1.9 ? smooth(1.45, 1.9, fast) * .5 : fast < 4.6 ? 1 : 1 + smooth(4.6, 6, fast); b.gait = to(b.gait, g > .25 && g < .75 ? 1 : g, dt * 5 / q); const G = b.gait, i0 = min(1, floor(G)), e = G - i0, down = mix(DOWN[i0], DOWN[i0 + 1], e), T = mix(ROUND[i0], ROUND[i0 + 1], e) * q * (G < .5 ? max(.8, min(1.35, 1.35 - .32 * fast)) : 1), busy = v > .05 || abs(b.w) > .12; if (busy) b.phase = part(b.phase + dt / T);
    let air = 0; for (const f of b.feet) if (!f.on) air++; const sn = sin(b.yaw), cs = cos(b.yaw);
    for (let i = 0; i < 4; i++) {
      const f = b.feet[i], L = K.legs[i], hx = L.home[0] * s * (G > 1.5 ? .8 : 1), hz = L.home[1] * s, p = part(b.phase - mix(FALL[i0][i], FALL[i0 + 1][i], e)), high = (L.fore ? 1 : .85) * mix([.10, .19, .34][i0], [.10, .19, .34][i0 + 1], e) * b.leg; let u = -1, left = 0;
      if (busy) { if (p >= down) { u = (p - down) / (1 - down); left = (1 - u) * (1 - down) * T; } else if (f.on) { const far = len(b.x + cs * hx + sn * hz - f.x, b.z - sn * hx + cs * hz - f.z); if (far > .78 * b.leg) { f.x = b.x + cs * hx + sn * hz; f.z = b.z - sn * hx + cs * hz; f.y = ground.height(f.x, f.z); } } }
      else if (!f.on) { u = min(1, f.u + dt / (.30 * q)); left = 0; } else { const far = len(b.x + cs * hx + sn * hz - f.x, b.z - sn * hx + cs * hz - f.z); if (far > .15 * b.leg && !air) { u = 0; air++; } }
      if (u >= 0 && u < 1) {
        if (f.on) { f.on = false; f.x0 = f.x; f.z0 = f.z; f.y0 = f.y; if (G > 1.4 && !k.small && b.near < 40) powder.kick(f.x, f.y, f.z, vx * -.10, vz * -.10, 4); } const a = b.yaw + b.w * left, S = sin(a), C = cos(a), lead = v * down * T * .5, tx = b.x + vx * left + C * hx + S * (hz + lead), tz = b.z + vz * left - S * hx + C * (hz + lead), m = u * u * (3 - 2 * u), h = ground.height(tx, tz);
        f.u = u; f.x = f.x0 + (tx - f.x0) * m; f.z = f.z0 + (tz - f.z0) * m; f.y = max(f.y0 + (h - f.y0) * m, ground.height(f.x, f.z)) + sin(PI * u ** .82) * high * (busy ? 1 : .6); f.yaw = a; f.bend = sin(PI * min(1, u * 1.25) ** .7) * mix([.75, 1.05, 1.35][i0], [.75, 1.05, 1.35][i0 + 1], e) * (busy ? 1 : .6) - .18 * smooth(.75, 1, u);
      } else { if (!f.on) { f.on = true; f.u = 1; f.y = ground.height(f.x, f.z); f.bend = 0; lands(b, f, i, G); } f.bend = busy ? smooth(down * .70, down, p) * (.30 + .22 * G) : to(f.bend, 0, dt * 9); }
    }
    // how the trunk answers its legs
    const c = b.phase * 2 * PI, on = smooth(.05, .8 * q, v), W = max(0, 1 - G) * on, tr = max(0, 1 - abs(G - 1)) * on, ga = max(0, G - 1) * on, small = k.small ? .5 : 1; stand(b, dt * 14 / q);
    b.heave = b.leg * small * (W * .012 * cos(c * 2 + .6) - tr * .042 * cos(c * 2 - 1.1) + ga * (.05 + .13 * cos(c - .92 * 2 * PI))); b.pitch = to(b.pitch, b.slope + W * .012 * sin(c * 2) + ga * .15 * sin(c - .40 * 2 * PI), dt * 24 / q); b.arch = to(b.arch, ga * .30 * cos(c - .93 * 2 * PI), dt * 24 / q); b.bend = to(b.bend, max(-.5, min(.5, b.w * .20 / (k.small ? 3 : 1))), dt * 5); b.roll = to(b.roll, W * .018 * sin(c) - max(-.22, min(.22, b.w * v * .022)), dt * 8);
    b.stir = W * .05 * sin(c * 2 + 1.2) + ga * .10 * sin(c - .55 * 2 * PI);
  }
  function lands(b, f, i, G) {
    if (b.near > 46) return; const wet = LEVEL - f.y, S = b.size; if (wet > .02) { water.flood.add(f.x, f.z, .3, .12 + .12 * G); return; } if (b.k.small) { if (b.near < 7) marks?.hoof?.(f.x, f.z, f.yaw, .035, .5); return; }
    marks?.hoof?.(f.x, f.z, f.yaw, .15 * S * (1 + .25 * G), 1); if (G > .6) powder.kick(f.x, f.y, f.z, sin(b.yaw) * b.v * .22, cos(b.yaw) * b.v * .22, G > 1.4 ? 7 : 3); if (b.near < 26) sound.hoof(f.x, f.z, min(1, .15 + .45 * G));
  }
  /** which way to go to get there: the straight way, or the nearest to it that is free */
  const TRY = [0, .28, -.28, .58, -.58, .95, -.95, 1.4, -1.4, 1.95, -1.95, 2.6, -2.6];
  function steers(b, x, z, dt) {
    if ((b.steer -= dt) > 0) return; b.steer = b.k.small || b.v > 5 ? .07 : .13; const a = atan2(x - b.x, z - b.z), far = len(x - b.x, z - b.z), S = b.k.small ? .18 : 1, reach = [.9, 2, 3.6, 6.2].slice(0, b.v > 6 ? 4 : b.v > 2.4 ? 3 : 2); let best = 0, cost = 1e9;
    for (const t of TRY) { let c = abs(t) + abs(t - b.off) * .35; if (c >= cost) continue; let h = b.y, was = 0; for (const r0 of reach) { const r = r0 * S; if (r > far + .5 * S) break; const X = b.x + sin(a + t) * r, Z = b.z + cos(a + t) * r, y = ground.height(X, Z); if (!clear(X, Z)) { c += 6 / (r0 + .4); break; } if (abs(y - h) / (r - was) > .85) { c += 4 / (r0 + .4); break; } for (const q of all) if (q !== b && q.mode !== 'gone' && len(q.x - X, q.z - Z) < 1.1 * S) { c += .7; break; } h = y; was = r; } if (c < cost) { cost = c; best = t; } }
    b.off = best; b.head = wrap(a + best); b.stuck = cost > 3 ? (b.stuck ?? 0) + b.steer : 0;
  }

  // --- what one of them does when nothing is wrong ----------------------------------------------------------------
  const begin = (b, act, t) => { b.act = act; b.at = 0; b.for = t; b.did = false; b.side = R() < .5 ? 1 : -1; };
  function choose(b, first) {
    const h = b.herd, r = R(); if (b.k.small) { begin(b, r < .55 ? 'sniff' : r < .8 ? 'gnaw' : 'dart', range(.8, 4)); if (b.act === 'dart') b.spot = null; return; }
    if (b.lie > .5 && r < .7) return begin(b, 'lie', range(12, 40)); if (r < .56) return begin(b, 'graze', range(6, 17)); if (r < .76) return begin(b, 'look', range(1.6, 5)); if (r < .81) return begin(b, 'shake', 1.1); if (r < .87) return begin(b, 'groom', range(2.4, 5)); if (r < .92 && !first && h?.calm > 12) return begin(b, 'lie', range(24, 60)); if (r < .95 && b.kind === 'stag' && h?.calm > 6) return begin(b, 'call', 3.2); begin(b, 'graze', range(5, 12)); b.spot = null;
  }
  /** a wish for neck and head: neck, second half of the neck, where the face points (0 straight ahead, 1 at the ground), turned to the side */
  const G = { neck: 0, neck2: 0, face: 0, turn: 0, tilt: 0, fast: 3, ear: .15, lift: .25, low: 0 };
  const sees = (b, x, z, y = 1.2) => { const a = wrap(atan2(x - b.x, z - b.z) - b.yaw); G.turn = max(-2.1, min(2.1, a)); G.face = .10 + max(-.3, min(.4, (b.y + 1.5 * b.size - y - ground.height(x, z)) / (len(x - b.x, z - b.z) + 1))); };
  function calms(b, dt) {
    b.at += dt; const A = b.act, u = b.at / b.for, s = b.spot; let go = false;
    if (s) { const d = len(s.x - b.x, s.z - b.z); if (d < .5 * (b.k.small ? .25 : 1.2) || b.stuck > 1.5) { b.spot = null; b.stuck = 0; b.want = 0; b.at = b.for; } else { go = true; steers(b, s.x, s.z, dt); b.want = min(s.v ?? b.k.walk, .25 + d * (b.k.small ? 6 : .9)); } } else { b.want = 0; b.head = b.yaw; }
    if (b.k.small) { ratty(b, dt, go); if (!go && u >= 1) choose(b); return; }
    if (go) { const f = smooth(.8, 2.4, b.v); G.neck = .46 - .26 * f; G.neck2 = .16 - .10 * f; G.face = .30 - .12 * f; if (b.lie > .02) { b.want = 0; } }
    else if (A === 'graze') { // the muzzle works along the snow, a forefoot scrapes, a step now and then
      const deep = smooth(0, .07, u) * smooth(1, .93, u); G.neck = 1.12 * deep; G.neck2 = .72 * deep; G.face = 1.0 * deep; G.turn = sin(b.t * .55 + b.seed * 9) * .32 * deep; b.dig = deep > .9 ? b.dig + dt : 0; G.low = .06 * deep; if (deep > .9 && b.near < 34 && R() < dt * 1.6) powder.kick(b.mx, b.my, b.mz, 0, 0, 2); if (b.dig > b.next) { b.dig = 0; b.next = range(2.5, 6); if (R() < .6) b.spot = ahead(b, range(.5, 1.3), .7); } }
    else if (A === 'look') { G.neck = .06; if (b.at < dt * 1.5 || R() < dt * .5) b.gaze = [b.yaw + range(-1.5, 1.5)]; G.turn = wrap((b.gaze?.[0] ?? b.yaw) - b.yaw) * .9; G.face = .10; G.ear = .5; G.lift = .45; }
    else if (A === 'shake') { const m = smooth(0, .15, u) * smooth(1, .7, u); G.tilt = sin(b.t * 34) * .34 * m; G.neck = .30 * m; G.fast = 30; b.roll += sin(b.t * 34 + 1) * .05 * m; if (u > .3 && !b.did) { b.did = true; for (let i = 0; i < 4; i++) powder.kick(b.x + sin(b.yaw) * (i * .28 - .42), b.y + 1.12 * b.size, b.z + cos(b.yaw) * (i * .28 - .42), 0, 0, 5); } }
    else if (A === 'groom') { const m = smooth(0, .18, u) * smooth(1, .85, u); G.turn = b.side * 2.3 * m; G.neck = .78 * m; G.neck2 = .34 * m; G.face = (.86 + .10 * sin(b.t * 9)) * m; G.fast = 4; }
    else if (A === 'call') { const m = smooth(0, .25, u) * smooth(1, .8, u); G.neck = -.05 * m; G.neck2 = -.22 * m; G.face = -.62 * m; G.ear = -.5 * m; if (u > .28 && !b.did) { b.did = true; say(b, 'call', .55); if (night > .5) noise.add(.35, b.x, b.z); } }
    else if (A === 'lie') { G.neck = .10; G.turn = sin(b.t * .23 + b.seed * 9) * .7; G.face = .06; G.lift = .15; }
    b.lie = go || A !== 'lie' ? max(0, b.lie - dt / 1.3) : min(1, b.lie + dt / 2.2); if (u >= 1 && !go && b.lie < .01 || A === 'lie' && u >= 1) choose(b);
  }
  const ahead = (b, d, wide) => { for (let i = 0; i < 6; i++) { const a = b.yaw + range(-wide, wide), x = b.x + sin(a) * d, z = b.z + cos(a) * d; if (clear(x, z) && ground.height(x, z) > LEVEL + .05 && abs(ground.height(x, z) - b.y) < d * .5) return { x, z, v: .42 }; } return null; };

  // --- rats: short runs along the walls, then quite still ------------------------------------------------------------
  const WALLS = solids.boxes.flatMap(h => { const l = [], P = 2 * (h.w + h.d) * 2; for (let i = 0, n = floor(P / 1.1); i < n; i++) { let t = i / n * P; const a = h.w * 2, d = h.d * 2; let u, v; if (t < a) { u = t - h.w; v = h.d + .36; } else if ((t -= a) < d) { u = h.w + .36; v = h.d - t; } else if ((t -= d) < a) { u = h.w - t; v = -h.d - .36; } else { t -= a; u = -h.w - .36; v = t - h.d; } l.push({ x: h.x + u * h.c - v * h.s, z: h.z + u * h.s + v * h.c, h }); } return l; });
  function ratty(b, dt, go) {
    G.ear = .3; G.lift = .1; G.fast = 9; if (go) { G.neck = .05; } else if (b.act === 'sniff') { const m = sin(b.t * 2.1 + b.seed * 9); G.neck = -.28 - .16 * m; G.neck2 = -.12; G.face = -.10 + sin(b.t * 21) * .05; G.turn = sin(b.t * 1.3 + b.seed * 7) * .5; } else { G.neck = .22; G.face = .4 + sin(b.t * 26) * .06; if (R() < dt * .9) say(b, 'gnaw', .5); }
    if (!go && b.act === 'dart' && !b.spot) { const near = WALLS.filter(w => len(w.x - b.x, w.z - b.z) < 5 && len(w.x - b.x, w.z - b.z) > .8 && clear(w.x, w.z)); if (near.length) { const w = pick(near); b.spot = { x: w.x, z: w.z, v: range(.9, 2.4) }; } b.act = 'sniff'; b.at = 0; b.for = range(.5, 3); if (R() < .16) say(b, 'call', .6); }
    const T = b.tail, a = b.v > .3 ? .16 : .07; for (let i = 0; i < 3; i++) { T[i * 2] = to(T[i * 2], sin(b.t * (b.v > .3 ? 9 : 1.6) - i * .9 + b.seed * 9) * a * (1 + i * .5) - b.w * .06, dt * 9); T[i * 2 + 1] = to(T[i * 2 + 1], i ? .02 : (b.v > .3 ? .16 + .16 * b.gait : .02) + b.arch + b.pitch * .6, dt * 14); }
  }

  // --- something is wrong ------------------------------------------------------------------------------------------------
  /** all heads up: they stand like wood and look at it */
  function alarm(h, x, z, b) { if (h.mode === 'flee') return; if (h.mode !== 'alert') { h.mode = 'alert'; h.t = range(5, 9); h.first = b; h.snort = range(.9, 2.2); h.stamps = 0; for (const q of h.list) if (q.mode === 'calm') { q.delay = q === b ? .05 : range(.15, .8); } } h.x = x; h.z = z; }
  function flees(h, x, z, b) {
    if (h.mode === 'flee' && clock - h.fled < 2.2) return; h.mode = 'flee'; h.fled = clock; h.x = x; h.z = z; let best = null, v = -1e9; const cx = h.cx, cz = h.cz, a0 = atan2(cx - x, cz - z); for (let i = 0; i < 16; i++) { const a = a0 + range(-1.25, 1.25), d = range(38, 74), X = max(-122, min(122, cx + sin(a) * d)), Z = max(-122, min(122, cz + cos(a) * d)), y = ground.height(X, Z); if (!clear(X, Z) || y < LEVEL + .15 || abs(ground.height(X + 2, Z) - y) > 1 || abs(ground.height(X, Z + 2) - y) > 1) continue; let c = len(X - x, Z - z) * .05 - abs(wrap(a - a0)) - abs(y - h.cy) * .08; if (len(X - 92, Z - 43) < 26) c -= 3; for (let r = .2; r < 1; r += .16) { const px = mix(cx, X, r), pz = mix(cz, Z, r); if (ground.height(px, pz) < LEVEL - .5) c -= 1.2; } for (const q of horde.list) if (len(q.fig.x - X, q.fig.z - Z) < 18) c -= 1.5; if (c > v) { v = c; best = { x: X, z: Z }; } }
    h.place = best ?? { x: cx + sin(a0) * 40, z: cz + cos(a0) * 40 }; h.place.r = 5; if (b) { say(b, 'alarm', 1); if (night > .5) { noise.add(.42, b.x, b.z); h.told = noise.last; } }
    for (const q of h.list) if (/calm|alert|flee/.test(q.mode)) { q.mode = 'flee'; q.delay = q === b ? 0 : .05 + len(q.x - (b ?? q).x, q.z - (b ?? q).z) * .03 + R() * .25; const a = R() * 6.28, r = R() * 5; q.spot = { x: h.place.x + sin(a) * r, z: h.place.z + cos(a) * r }; q.stuck = 0; q.t0 = clock; q.pace = q.k.run * range(.88, 1.04); }
  }
  function alerts(b, dt) { const h = b.herd; if ((b.delay -= dt) > 0) return calms(b, dt); b.want = 0; b.spot = null; b.lie = max(0, b.lie - dt / .8); sees(b, h.x, h.z); G.neck = -.06; G.neck2 = -.06; G.fast = 7; G.ear = .95; G.lift = .7; const a = wrap(atan2(h.x - b.x, h.z - b.z) - b.yaw); if (abs(a) > 1.5 && b.lie < .1) b.head = b.yaw + a * .6; else b.head = b.yaw;
    if (h.first === b) { if ((h.snort -= dt) < 0) { h.snort = range(1.6, 3.4); say(b, h.stamps++ ? 'alarm' : 'blow', .75); if (night > .5) { noise.add(.22, b.x, b.z); h.told = noise.last; } const f = b.feet[R() < .5 ? 0 : 1]; if (f.on) { f.on = false; f.u = 0; f.x0 = f.x; f.y0 = f.y; f.z0 = f.z; } } } }
  function runs(b, dt) {
    if ((b.delay -= dt) > 0) { G.neck = -.1; G.ear = .9; sees(b, b.herd.x, b.herd.z); G.fast = 10; b.want = 0; return; } b.lie = max(0, b.lie - dt / .45); const s = b.spot; if (!s) { b.mode = 'calm'; return begin(b, 'look', range(2, 5)); } const d = len(s.x - b.x, s.z - b.z), T = len(b.herd.x - b.x, b.herd.z - b.z); steers(b, s.x, s.z, dt);
    b.want = d < 3 ? b.k.walk * 1.4 : d < 10 && T > 24 ? b.k.trot : T > 48 ? b.k.run * .62 : b.pace; if (b.lie > .3) b.want = 0; G.neck = b.gait > 1.4 ? .50 : .10; G.neck2 = b.gait > 1.4 ? .20 : .0; G.face = b.gait > 1.4 ? .22 : .14; G.ear = b.gait > 1.4 ? -.55 : .5; G.lift = b.gait > 1.4 ? -.1 : .5; G.fast = 6;
    if (d < 1.8 || b.stuck > 1.2 || clock - b.t0 > 16) { b.spot = null; b.stuck = 0; b.want = 0; b.mode = 'calm'; begin(b, 'back', range(3, 7)); b.back = [b.herd.x, b.herd.z]; }
  }

  // --- thrown, lying, getting up ---------------------------------------------------------------------------------------------
  function tossed(b, vx, vy, vz) { if (b.mode === 'toss' || b.mode === 'gone') return; if (b.mode !== 'rise') powder.kick(b.x, b.y, b.z, vx * .3, vz * .3, b.k.small ? 3 : 12); b.mode = 'toss'; b.vx = vx + sin(b.yaw) * b.v * .6; b.vy = vy; b.vz = vz + cos(b.yaw) * b.v * .6; b.calm = 0; b.t1 = 0; b.spin = range(1.2, 3) * (R() < .5 ? 1 : -1); b.fall = R() < .5 ? 1 : -1; b.v = b.want = 0; b.lie = 0; b.spot = null; say(b, 'alarm', 1); }
  function tumbles(b, dt) {
    b.t1 += dt; out[4] = 0; out[3] = 1; o.force(b, out); if (b.eaten) return gone(b, 60); gusts.at(b.x, b.z, blow); hold(blow, 2.4); const S = b.size, m = b.K.mid[1] * S, lies = b.K.wide * S * 1.35 + (b.k.small ? .02 : .10), drag = exp(-dt * (.25 + out[4])), pull = len(out[0], out[1], out[2]) + len(blow[0], blow[1]) * 9; b.vx = (b.vx + (out[0] + blow[0] * 13) * dt) * drag; b.vy = (b.vy + (out[1] - 9.8 * out[3]) * dt) * drag; b.vz = (b.vz + (out[2] + blow[1] * 13) * dt) * drag; { const up = b.y - ground.height(b.x, b.z), l = len(b.vx, b.vz), q = min(1, 20 / (l + 1e-6)), top = 11 * (1 - smooth(5, 12, up)) + .5; b.vx *= q; b.vz *= q; if (b.vy > top) b.vy = max(top, b.vy - 60 * dt); } const [x, z] = solids.block(b.x, b.z, b.x + b.vx * dt, b.z + b.vz * dt); if (abs(x - b.x - b.vx * dt) + abs(z - b.z - b.vz * dt) > .02) { b.vx *= .5; b.vz *= .5; } b.x = x; b.z = z; b.y += b.vy * dt; b.limp = to(b.limp, 1, dt * 9); b.low = to(b.low, 0, dt * 6); b.heave = to(b.heave, 0, dt * 6); b.arch = to(b.arch, .15, dt * 4); b.bend = to(b.bend, 0, dt * 4);
    const g = max(ground.height(b.x, b.z), LEVEL - .3), low = g + lies - m, down = b.y < low + .02; b.yaw += b.spin * dt * (down ? .1 : .5); b.roll = to(b.roll, down ? b.fall * 1.42 : b.fall * (.7 + .5 * sin(b.t1 * abs(b.spin))), dt * (down ? 9 : 2.4)); b.pitch = to(b.pitch, down ? 0 : .35 * sin(b.t1 * 1.7 + b.seed * 6), dt * 5); if (b.y < low) { b.y = low; if (b.vy < -2.2) { for (let i = 0; i < 3; i++) powder.kick(b.x + range(-.5, .5), g, b.z + range(-.5, .5), b.vx * .3, b.vz * .3, b.k.small ? 1 : 9); if (!b.k.small) sound.hoof(b.x, b.z, 1); } b.vy = max(0, -b.vy * .12); const f = exp(-dt * 3.2); b.vx *= f; b.vz *= f; } b.calm = down && pull < 3 && len(b.vx, b.vz) < 1.2 ? b.calm + dt : 0;
    kicks(b, dt, down ? .35 : 1); G.neck = .25; G.neck2 = .1; G.face = .15 + .2 * sin(b.t1 * 4); G.tilt = .2 * sin(b.t1 * 3.1); G.ear = -.4; G.fast = 5; if (b.calm > (b.k.small ? .15 : .7)) { b.mode = 'rise'; b.t1 = 0; b.low = m - lies; b.y = g; b.from = b.roll; for (const f of b.feet) f.on = true; }
  }
  /** legs that find no ground run on air */
  function kicks(b, dt, k) { b.K.legs.forEach((L, i) => { const f = b.feet[i], a = b.t * 9 + [0, PI, PI * .8, PI * 1.8][i]; f.lx = L.home[0] * 1.15; f.ly = to(f.ly, (.20 + .10 * sin(a + 1)) * L.reach, dt * 12); f.lz = to(f.lz, L.home[1] + sin(a) * .26 * L.reach * k + (L.fore ? .05 : .02), dt * 12); f.bend = to(f.bend, .7, dt * 8); }); }
  function rises(b, dt) { const T = b.k.small ? .35 : 1.25; b.t1 += dt; const u = min(1, b.t1 / T), e = smooth(.05, .75, u); b.roll = b.from * (1 - smooth(0, .55, u)); b.low = (b.K.mid[1] * b.size - b.K.wide * b.size * 1.35 - (b.k.small ? .02 : .10)) * (1 - smooth(.25, 1, u)); b.pitch = to(b.pitch, b.slope + .16 * sin(PI * e), dt * 9); b.arch = to(b.arch, 0, dt * 4); G.neck = -.1 + .4 * sin(PI * u); G.fast = 6; G.ear = .3; if (b.limp > .5) { const s = sin(b.yaw), c = cos(b.yaw); b.K.legs.forEach((L, i) => { const f = b.feet[i], X = L.home[0] * b.size * 1.2, Z = L.home[1] * b.size; f.x = b.x + c * X + s * Z; f.z = b.z - s * X + c * Z; f.y = ground.height(f.x, f.z); f.yaw = b.yaw; f.bend = 0; }); } b.limp = 1 - smooth(.15, .6, u); stand(b, dt * 6); if (u >= 1) { b.limp = b.low = 0; b.head = b.yaw; b.mode = 'calm'; if (b.k.small) { b.spot = null; hole(b); } else { b.herd.mode = 'calm'; b.herd.fled = -9; for (let i = 0; i < 4; i++) powder.kick(b.x + range(-.5, .5), b.y + 1, b.z + range(-.5, .5), 0, 0, 6); flees(b.herd, him.x, him.z, b); } } }
  function gone(b, t = 30) { b.mode = 'gone'; b.wait = t; b.eaten = false; b.drawn = false; b.spot = null; b.held = null; }
  const hold = (v, most) => { const l = len(v[0], v[1]); if (l > most) { v[0] *= most / l; v[1] *= most / l; } return min(l, most); };
  function feels(b, dt) {
    gusts.at(b.x, b.z, blow); const w = hold(blow, 2.4); if (w > (b.k.small ? .8 : 1.15)) return tossed(b, blow[0] * (b.k.small ? 5 : 4), 1.6 + w * 1.5, blow[1] * (b.k.small ? 5 : 4)); if ((b.feelT = (b.feelT ?? R() * .15) - dt) > 0) return; b.feelT = .1; out[4] = 0; out[3] = 1; o.force(b, out); if (b.eaten) return gone(b, 60); if (out[3] < .7 || len(out[0], out[1], out[2]) > (b.k.small ? 6 : 9)) return tossed(b, out[0] * .1, 1.4 + max(0, out[1] * .1), out[2] * .1); if (w > .25 || blaze.heatAt(b.x, b.z) > .3) scare(b, b.x - blow[0] * 4, b.z - blow[1] * 4);
  }
  const scare = (b, x, z) => { if (b.k.small) hole(b); else flees(b.herd, x === b.x && z === b.z ? him.x : x, x === b.x && z === b.z ? him.z : z, b); };
  /** a rat makes for the nearest wall away from him, and is gone under it */
  function hole(b) { if (b.hole) return; let best = null, v = 1e9; for (const w of WALLS) { const d = len(w.x - b.x, w.z - b.z); if (d > 14) continue; const c = d - len(w.x - him.x, w.z - him.z) * .8; if (c < v) { v = c; best = w; } } if (R() < .6) say(b, 'alarm', .8); b.hole = best ? { x: best.x, z: best.z, h: best.h } : { x: b.x + sin(b.yaw) * 9, z: b.z + cos(b.yaw) * 9 }; b.spot = { ...b.hole, v: b.k.run }; b.stuck = 0; b.t0 = clock; }

  // --- the herds -------------------------------------------------------------------------------------------------------------------
  const herd = (kinds, at, far) => { const h = { list: [], at, far, mode: 'calm', t: 20, calm: 0, place: null, x: 0, z: 0, cx: at.x, cz: at.z, cy: 0, fled: -9, told: null }; for (const k of kinds) { const b = make(k); b.herd = h; h.list.push(b); } herds.push(h); return h; };
  const settle = (h, p) => { h.place = p; h.mode = 'calm'; h.calm = 0; h.t = range(16, 40); h.fled = -9; h.list.forEach((b, i) => { for (let n = 0; n < 24; n++) { const a = R() * 6.28, r = i ? range(1.6, p.r) : range(0, 2), x = p.x + sin(a) * r, z = p.z + cos(a) * r; if (!clear(x, z) || ground.height(x, z) < LEVEL + .1 || abs(ground.height(x, z) - ground.height(p.x, p.z)) > r * .45 + .6) continue; if (h.list.some((q, j) => j < i && q.mode !== 'gone' && len(q.x - x, q.z - z) < 1.7)) continue; plant(b, x, z, p.yaw === undefined ? R() * 6.28 : p.yaw + range(-.6, .6)); if (b.act === 'graze') b.at = b.for * range(.1, .6); return; } gone(b, 20); }); };
  const apart = (h, m) => herds.some(q => q !== h && len(q.cx - m.x, q.cz - m.z) < 34) ? -3 : 0;
  function arrive(h, unseen) { const p = unseen ? meadow(him.x, him.z, 36, 85, m => (inView(m.x, m.z) ? -9 : 0) + apart(h, m)) : meadow(him.x, him.z, 17, 48, m => (inView(m.x, m.z) ? 1.5 : 0) + apart(h, m)); if (p && !(unseen && inView(p.x, p.z))) settle(h, p); return !!p; }
  function plan(h, dt) {
    const live = h.list.filter(b => b.mode !== 'gone'); if (!live.length) { if ((h.back = (h.back ?? 15) - dt) < 0) { h.back = 15; arrive(h, true); } return; } let x = 0, z = 0, y = 0; for (const b of live) { x += b.x; z += b.z; y += b.y; } h.cx = x / live.length; h.cz = z / live.length; h.cy = y / live.length; const far = len(h.cx - him.x, h.cz - him.z); if (far > h.far && !live.some(b => inView(b.x, b.z)) && h.mode !== 'flee') { if ((h.lost = (h.lost ?? 0) + dt) > 8) { h.lost = 0; arrive(h, true); return; } } else h.lost = 0;
    h.t -= dt; if (h.mode === 'calm') h.calm += dt; else h.calm = 0; if (h.mode === 'flee' && !live.some(b => b.mode === 'flee')) { h.mode = 'calm'; h.t = range(14, 30); } if (h.mode === 'alert') { for (const b of live) if (b.mode === 'calm') { b.mode = 'alert'; } if (h.t < 0) { h.mode = 'calm'; h.t = range(12, 24); for (const b of live) if (b.mode === 'alert') { b.mode = 'calm'; choose(b); } if (len(h.x - h.cx, h.z - h.cz) < 30) moves(h, atan2(h.cx - h.x, h.cz - h.z), range(14, 26)); } } else if (h.mode === 'calm' && h.t < 0) { h.t = range(24, 60); const wild = meadow(h.cx, h.cz, 0, 9); moves(h, R() * 6.28, wild ? range(8, 20) : range(20, 40)); }
    // what they notice
    if (!h.see) return; h.see = false; const e = noise.last, fast = him.speed > 2.6, walk = him.speed > .4, dim = 1 - .25 * night; if (e && e.t < .4 && h.told !== e) { h.told = e; const d = len(h.cx - e.x, h.cz - e.z); if (d < e.reach * .55 || (e.reach > 20 && d < e.reach * .8)) return flees(h, e.x, e.z, near(h, e.x, e.z)); if (d < e.reach * 1.5) alarm(h, e.x, e.z, near(h, e.x, e.z)); }
    const b = near(h, him.x, him.z), d = len(b.x - him.x, b.z - him.z); if (d < (fast ? 17 : walk ? 8.5 : 4.5) * dim) return flees(h, him.x, him.z, b); if (d < (fast ? 32 : walk ? 19 : 9) * dim) alarm(h, him.x, him.z, b);
    for (const q of horde.list) { if (/sleep|buried|broken|wet/.test(q.state)) continue; const c = near(h, q.fig.x, q.fig.z), l = len(c.x - q.fig.x, c.z - q.fig.z); if (l < 11) return flees(h, q.fig.x, q.fig.z, c); if (l < 24) alarm(h, q.fig.x, q.fig.z, c); }
  }
  const near = (h, x, z) => { let best = h.list[0], v = 1e9; for (const b of h.list) if (b.mode !== 'gone') { const d = len(b.x - x, b.z - z); if (d < v) { v = d; best = b; } } return best; };
  /** on to another place, one after the other */
  function moves(h, a0, d) { const p = meadow(h.cx, h.cz, d * .6, d * 1.6, m => -abs(wrap(atan2(m.x - h.cx, m.z - h.cz) - a0)) * .8 + apart(h, m) - (len(m.x - him.x, m.z - him.z) < 11 ? 2 : 0) - abs(ground.height(m.x, m.z) - h.cy) * .12); if (p) { const { x, z } = p; h.place = p; for (const b of h.list) if (b.mode === 'calm' && b.lie < .1) { const q = R() * 6.28, r = R() * 6; b.spot = { x: x + sin(q) * r, z: z + cos(q) * r, v: b.k.walk * range(.85, 1.1) }; b.stuck = 0; b.wait = R() * 5; } } }

  const rats = []; for (let i = 0; i < 7; i++) { const b = make('rat'); b.herd = { mode: 'calm', x: 0, z: 0 }; rats.push(b); }
  function vermin(dt) { const many = night > .55 ? 7 : 3; rats.forEach((b, i) => { if (b.mode === 'gone') { if ((b.wait -= dt) > 0 || i >= many) return; b.wait = range(4, 14); if (len(him.x - 92, him.z - 43) > 75) return; for (let n = 0; n < 12; n++) { const w = pick(WALLS), d = len(w.x - him.x, w.z - him.z); if (d < 5 || d > 34 || (d < 12 && inView(w.x, w.z)) || !clear(w.x, w.z)) continue; plant(b, w.x, w.z, R() * 6.28); b.hole = null; return; } return; } if (b.near > 48 || (i >= many && !b.hole && R() < dt * .2)) { if (b.near > 48) return gone(b, range(3, 10)); hole(b); }
    if (b.hole && b.mode === 'calm') { if (len(b.hole.x - b.x, b.hole.z - b.z) < .3 || clock - b.t0 > 6) { b.hole = null; gone(b, range(12, 40)); } else if (!b.spot) b.spot = { ...b.hole, v: b.k.run }; } else if (b.mode === 'calm' && b.near < (him.speed > 2.6 ? 6.5 : him.speed > .4 ? 3.8 : 1.6)) hole(b); }); }

  function heads(b, dt) {
    const c = dt * G.fast, K = b.K; if (b.act === 'back' && b.mode === 'calm') { sees(b, ...(b.back ?? [him.x, him.z])); G.neck = -.05; G.ear = .9; G.lift = .65; G.fast = 5; const a = wrap(atan2(b.back[0] - b.x, b.back[1] - b.z) - b.yaw); if (abs(a) > 1.4) b.head = b.yaw + a * .5; }
    b.turn = to(b.turn, G.turn, c); b.tilt = to(b.tilt, G.tilt, c); b.neck = to(b.neck, G.neck + (b.stir ?? 0) * .5, c); b.neck2 = to(b.neck2, G.neck2 - (b.stir ?? 0) * .3, c); b.aim = to(b.aim, G.face, c * 1.2); b.nod = b.aim - (b.neck + b.neck2 + b.pitch * .85 + b.arch); if (b.mode !== 'toss') b.low = to(b.low, G.low + b.lie * b.K.mid[1] * b.size * .615, b.mode === 'rise' ? 0 : dt * 8);
    // the muzzle goes down to the snow and no further
    if (!b.k.small && G.neck > .6 && b.neck > .5) { const g = ground.height(b.mx, b.mz) + .015, e = b.my - g; b.reach = max(-.5, min(.45, (b.reach ?? 0) + e * dt * 3.2)); } else b.reach = to(b.reach ?? 0, 0, dt * 3); b.neck += b.reach * min(1, c) * .9;
    if (b.lie > 0 && b.mode !== 'toss' && b.mode !== 'rise') { b.limp = smooth(.1, .75, b.lie); b.K.legs.forEach((L, i) => { const f = b.feet[i], k = b.lie, drop = b.K.mid[1] * .615 * k; f.lx = L.home[0] * (1 + (L.fore ? .15 : .35) * k); f.ly = drop + (L.fore ? .05 : .015) * k; f.lz = L.fore ? L.home[1] - (i ? .10 : .02) * k : L.home[1] + .26 * k; f.bend = L.fore ? 1.25 * k : .25 * k; }); } else if (b.mode === 'calm' || b.mode === 'flee' || b.mode === 'alert') { if (b.limp > 0) b.limp = max(0, b.limp - dt * 3); }
    for (let i = 0; i < 2; i++) { const e = b.ears[i]; b.flick[i] -= dt; const f = b.flick[i] < 0 ? sin(min(1, -b.flick[i] / .22) * PI) : 0; if (b.flick[i] < -.22) b.flick[i] = R() < .3 ? .05 : range(.8, 6); e[0] = to(e[0], G.ear + (G.ear > .8 ? 0 : sin(b.t * .4 + b.seed * 20 + i * 2) * .3) - f * .8, dt * (f ? 30 : 9)); e[1] = to(e[1], G.lift + f * .3, dt * 12); }
    // breath in the cold
    if (!b.k.small && b.near < 22 && (b.breath -= dt * (b.mode === 'flee' ? 2.4 : 1)) < 0) { b.breath = range(2.2, 3.2); const a = b.yaw + b.turn, v = b.mode === 'flee' ? b.v * .7 : 0; o.flames.puff(0, b.mx + sin(a) * .06, b.my, b.mz + cos(a) * .06, sin(a) * (.55 + v), .10, cos(a) * (.55 + v), .20 * b.size, 1.3, .22); }
  }

  herd(['stag', 'hind', 'hind', 'hind', 'hind'], { x: -90.5, z: 1.5, r: 4, yaw: .1 }, 95); herd(['hind', 'hind', 'hind'], { x: 34, z: 56, r: 6 }, 120);
  const P = {
    all, herds, rats, KIND, set, on: true, still: false, tossed, flees, plant, begin, gone,
    home(x, z) { him = { x, z, speed: 0 }; night = hours.t; for (const h of herds) settle(h, h.at); for (const b of rats) gone(b, range(0, 6)); },
    near(x, z) { him = { x, z, speed: 0 }; night = hours.t; for (const h of herds) if (len(h.cx - x, h.cz - z) > 70) arrive(h, false); else if (len(h.cx - x, h.cz - z) < 14) arrive(h, false); },
    update(dt, s) {
      if (!P.on || P.still || dt <= 0) return; him = s; night = hours.t; clock += dt; if ((look -= dt) < 0) { look = .2; for (const h of herds) h.see = true; } for (const h of herds) plan(h, dt); vermin(dt);
      for (const b of all) {
        if (b.mode === 'gone') { if (!b.k.small && (b.wait -= dt) < 0) { b.wait = 9; const h = b.herd, p = h.place; if (p && h.mode === 'calm') { const a = R() * 6.28, x = h.cx + sin(a) * 9, z = h.cz + cos(a) * 9; if (clear(x, z) && !inView(x, z) && ground.height(x, z) > LEVEL + .1) plant(b, x, z, a + PI); } } continue; }
        const t = dt * zones.pace(b.x, b.z); b.near = len(b.x - him.x, b.z - him.z); if (t < 1e-5) continue; b.t += t; G.neck = G.neck2 = G.face = G.turn = G.tilt = G.low = 0; G.fast = 3.4; G.ear = .15; G.lift = .25; b.next ??= range(2, 5);
        if (b.mode === 'toss') tumbles(b, t); else if (b.mode === 'rise') rises(b, t); else { if (b.wait > 0 && !b.k.small && b.mode === 'calm') { b.wait -= t; const s = b.spot; b.spot = null; calms(b, t); b.spot ??= s; } else if (b.mode === 'calm') calms(b, t); else if (b.mode === 'alert') alerts(b, t); else runs(b, t); if (b.mode === 'gone') continue; if (b.lie < .02) goes(b, t); else { b.v = 0; stand(b, t * 8); b.pitch = to(b.pitch, b.slope, t * 6); b.heave = to(b.heave, 0, t * 6); } feels(b, t); }
        if (b.mode !== 'gone') heads(b, t);
      }
    },
    show(x, z) { P.shows = [x, z]; },
    draw() {
      const E = info.bones.length * 12; if (P.shows) { const [x, z] = P.shows; P.shows = null; let n = 0; for (const kind of Object.keys(KIND)) { const b = all.find(q => q.kind === kind), at = hides.place(set, b.row), old = [b.x, b.y, b.z]; b.x = x + n++ * 1.2 - 1.2; b.z = z; b.y = ground.height(b.x, z); pose(b, b.K, at.m); [b.x, b.y, b.z] = old; at.m.set([0, 0, 0, 0, 1, 1, 1, .1, 0, 0, 1, 0], E); hides.same(set, b.row); b.drawn = false; for (let l = 0; l < 4; l++) hides.add(set, kind, l, at.row, true, false); } return; }
      if (!P.on) return; const c = camera.position, m = camera.matrixWorldInverse.elements, ty = Math.tan(camera.fov * PI / 360), tx = ty * camera.aspect;
      for (const b of all) {
        if (b.mode === 'gone' || b.hidden) { b.drawn = false; continue; } const big = b.k.small ? .4 : 2.1 * b.size, X = b.x, Y = b.y + big * .4, Z = b.z, d = len(X - c.x, Y - c.y, Z - c.z), q = big / d; if (q < .006 || d < .3) { b.drawn = false; continue; } const vx = m[0] * X + m[4] * Y + m[8] * Z + m[12], vy = m[1] * X + m[5] * Y + m[9] * Z + m[13], vz = -(m[2] * X + m[6] * Y + m[10] * Z + m[14]), cast = d < (b.k.small ? 12 : 34), seen = vz > -big && abs(vx) < vz * tx + big * .8 && abs(vy) < vz * ty + big * .8; if (!seen && !cast) { b.drawn = false; continue; }
        const at = hides.place(set, b.row), M = at.m; pose(b, b.K, M); const g = max(ground.height(X, Z), LEVEL), face = sin(b.yaw + b.turn) * (c.x - X) + cos(b.yaw + b.turn) * (c.z - Z); M[E] = 0; M[E + 1] = b.mode === 'toss' ? g : min(g, b.y); M[E + 2] = 0; M[E + 3] = b.seed; M[E + 4] = M[E + 5] = M[E + 6] = 1; M[E + 7] = b.k.gloss; M[E + 8] = M[E + 9] = 0; M[E + 10] = b.k.ink * b.tone; M[E + 11] = smooth(.4, .9, night) * smooth(-.1, .6, face / d) * smooth(3, 9, d) * .9; if (!b.drawn) hides.same(set, b.row); b.drawn = true;
        hides.add(set, b.kind, q > .19 ? 0 : q > .072 ? 1 : q > .026 ? 2 : 3, at.row, cast, false, seen);
      }
    },
  };
  return P;
}
