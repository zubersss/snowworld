// Bodies that move by playing recorded clips: every change of clip melts into the next, feet keep their place on the real ground,
// and hands, head and shoulders can be led somewhere. One of these runs each of the dead; the magus uses the clips too when he is struck.
import { len } from '../len.js';
import { mul, rot, norm, blend, axis, between, smooth } from '../magus/quat.js';

const KIND = { int16: Int16Array, float32: Float32Array, uint8: Uint8Array };
export async function loadClips(g, path) {
  const [m, buf] = await Promise.all([g.json(path + '.json'), g.bin(path + '.bin')]), part = k => { const [at, n, t] = m.parts[k]; return new KIND[t](buf, at, n); }, turns = part('turns'), hip = part('hip'), path2 = part('path'), contact = part('contact'), B = m.bones, clips = {};
  for (const [name, from, n, loop, pace] of m.clips) clips[name] = { name, from, n, loop: !!loop, pace, time: n / m.fps };
  return {
    clips, B, contact, fps: m.fps,
    read(f, o) { for (let b = 0, i = f * B * 3, j = 0; b < B; b++, i += 3, j += 4) { const x = turns[i] / 32767, y = turns[i + 1] / 32767, z = turns[i + 2] / 32767; o[j] = x; o[j + 1] = y; o[j + 2] = z; o[j + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)); } },
    hips(f, o) { o[0] = hip[f * 3] / 16384; o[1] = hip[f * 3 + 1] / 16384; o[2] = hip[f * 3 + 2] / 16384; }, side: f => path2[f * 2], ahead: f => path2[f * 2 + 1],
  };
}
const log = (o, i, x, y, z, w) => { if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const l = len(x, y, z), k = l < 1e-6 ? 2 : 2 * Math.atan2(l, w) / l; o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k; };

/** A clip player: what is being played, and how the pose before it melts away. */
export function createPlayer(lib) {
  const B = lib.B, L = new Float32Array(B * 4), hip = new Float32Array(3), off = new Float32Array(B * 3), hOff = new Float32Array(3), a = new Float32Array(B * 4), c = new Float32Array(B * 4), h0 = new Float32Array(3), h1 = new Float32Array(3), q = new Float32Array(8);
  const p = {
    L, hip, clip: null, t: 0, rate: 1, melt: 0, over: .3, done: false, side: 0, ahead: 0, touch: 3,
    sample() { const k = p.clip, i = Math.min(k.n - 1, Math.floor(p.t)), j = k.loop ? (i + 1) % k.n : Math.min(k.n - 1, i + 1), f = p.t - i; lib.read(k.from + i, a); lib.read(k.from + j, c); lib.hips(k.from + i, h0); lib.hips(k.from + j, h1); for (let b = 0; b < B; b++) blend(L, b * 4, a, b * 4, c, b * 4, f); for (let x = 0; x < 3; x++) hip[x] = h0[x] + (h1[x] - h0[x]) * f; p.touch = lib.contact[k.from + i]; },
    /** over: seconds the old pose takes to melt into the new one; at: where in the clip to begin, 0..1 */
    play(name, { at = 0, rate = 1, over = .3, again = false } = {}) {
      const k = lib.clips[name]; if (!k || (p.clip === k && !again && !p.done)) { p.rate = rate; return p; } const old = p.clip ? [L.slice(), hip.slice()] : null; p.clip = k; p.t = at * (k.n - 1); p.rate = rate; p.done = false; p.sample();
      if (old) { for (let b = 0; b < B; b++) { const i = b * 4; q[4] = -L[i]; q[5] = -L[i + 1]; q[6] = -L[i + 2]; q[7] = L[i + 3]; mul(q, 0, old[0], i, q, 4); log(off, b * 3, q[0], q[1], q[2], q[3]); } for (let x = 0; x < 3; x++) hOff[x] = old[1][x] - hip[x]; p.over = over; p.melt = 1; L.set(old[0]); hip.set(old[1]); } return p;
    },
    /** One step in time. side and ahead then hold how far the feet carried him, in his own direction. */
    step(dt) {
      const k = p.clip, d = dt * lib.fps * p.rate, f = k.from + Math.min(k.n - 1, Math.floor(p.t)); p.side = lib.side(f) * d; p.ahead = lib.ahead(f) * d; p.t += d; if (k.loop) p.t = ((p.t % k.n) + k.n) % k.n; else if (p.t >= k.n - 1) { p.t = k.n - 1; p.done = true; p.side = p.ahead = 0; } else if (p.t < 0) p.t = 0; p.sample();
      if (p.melt > 0) { p.melt = Math.max(0, p.melt - dt / p.over); const w = p.melt * p.melt * (3 - 2 * p.melt); for (let b = 0; b < B; b++) { const j = b * 3, l = len(off[j], off[j + 1], off[j + 2]) * w; if (l < 1e-5) continue; const m = Math.sin(l / 2) / l * w; q[0] = off[j] * m; q[1] = off[j + 1] * m; q[2] = off[j + 2] * m; q[3] = Math.cos(l / 2); mul(L, b * 4, q, 0, L, b * 4); } for (let x = 0; x < 3; x++) hip[x] += hOff[x] * w; }
    },
    get part() { return p.t / Math.max(1, p.clip.n - 1); },
  };
  return p;
}

/** What all bodies of one skeleton share. */
export function createRig(bones) {
  const n = bones.length, name = bones.map(b => b.name), I = k => name.indexOf(k), par = Int32Array.from(bones, b => b.parent), at = Float32Array.from(bones.flatMap(b => b.at)), unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, sub = (a, b) => [0, 1, 2].map(k => a[k] - b[k]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], A = i => bones[i].at, gap = (a, b) => Math.hypot(...sub(A(a), A(b)));
  const below = c => { const o = []; for (let j = c + 1; j < n; j++) { let p = j; while (p > c) p = par[p]; if (p === c) o.push(j); } return Int32Array.from(o); };
  const legs = ['_l', '_r'].map(s => { const a = I('thigh' + s), b = I('calf' + s), c = I('foot' + s); return { a, b, c, d: I('ball' + s), la: gap(a, b), lb: gap(b, c), kids: below(c) }; }), arms = ['_l', '_r'].map(s => { const a = I('upperarm' + s), b = I('lowerarm' + s), c = I('hand' + s); return { a, b, c, la: gap(a, b), lb: gap(b, c), kids: below(c) }; });
  const fingers = ['_l', '_r'].flatMap((s, side) => { const palm = unit(cross(unit(sub(A(I('middle_01' + s)), A(I('hand' + s)))), unit(sub(A(I('index_01' + s)), A(I('pinky_01' + s)))))).map(x => side ? -x : x); return ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f, k) => [1, 2, 3].map(j => { const i = I(`${f}_0${j}${s}`), d = unit(sub(bones[i].end, bones[i].at)); return { i, j: j - 1, thumb: f === 'thumb', fan: (2 - k) * (side ? -1 : 1), hinge: unit(cross(d, palm)).map(x => -x), palm, more: 1 + (k - 2) * .16, side }; })); });
  return { n, name, I, par, at, legs, arms, fingers, ankle: A(legs[0].c)[1], spine: ['spine_01', 'spine_02', 'spine_03'].map(I), neck: I('neck_01'), head: I('head') };
}
const CLAW = { curl: [.12, .62, .52], spread: .16, thumb: [-.05, .30, .38] }, CLUTCH = { curl: [.62, .95, .70], spread: .05, thumb: [.30, .45, .45] }, WIDE = { curl: [-.08, .34, .30], spread: .28, thumb: [-.35, .12, .22] };
export const HANDS = { claw: CLAW, clutch: CLUTCH, wide: WIDE };

export function createFigure(rig, lib, height) {
  const { n, par, at, legs, arms, fingers } = rig, player = createPlayer(lib), L = new Float32Array(n * 4), W = new Float32Array(n * 4), P = new Float32Array(n * 3), t = new Float32Array(12), q = new Float32Array(20), feet = legs.map(() => ({ on: false, x: 0, z: 0, ox: 0, oz: 0, gx: 0, gy: 0, gz: 0, lx: 0, lz: 0 })); for (let i = 0; i < n; i++) L[i * 4 + 3] = 1;
  const pre = (b, x, y, z, a) => { axis(q, 0, x, y, z, a); mul(L, b * 4, q, 0, L, b * 4); }, hang = i => { const p = par[i]; mul(W, i * 4, W, p * 4, L, i * 4); rot(t, 0, W, p * 4, at[i * 3] - at[p * 3], at[i * 3 + 1] - at[p * 3 + 1], at[i * 3 + 2] - at[p * 3 + 2]); P[i * 3] = P[p * 3] + t[0]; P[i * 3 + 1] = P[p * 3 + 1] + t[1]; P[i * 3 + 2] = P[p * 3 + 2] + t[2]; };
  /** Brings the end of a two-part limb to a place; the joint between keeps to the side it was on, or towards s. */
  const bend = (g, gx, gy, gz, sx0, sy0, sz0) => {
    const a = g.a * 3, b = g.b * 3, c = g.c * 3; let dx = gx - P[a], dy = gy - P[a + 1], dz = gz - P[a + 2]; const l = len(dx, dy, dz) || 1, m = Math.max(Math.abs(g.la - g.lb) + .02, Math.min(l, (g.la + g.lb) * .998)); dx /= l; dy /= l; dz /= l; const kx = P[b] - P[a], ky = P[b + 1] - P[a + 1], kz = P[b + 2] - P[a + 2], ex0 = P[c] - P[b], ey0 = P[c + 1] - P[b + 1], ez0 = P[c + 2] - P[b + 2];
    let k = kx * dx + ky * dy + kz * dz, sx = kx - dx * k + sx0, sy = ky - dy * k + sy0, sz = kz - dz * k + sz0; k = sx * dx + sy * dy + sz * dz; sx -= dx * k; sy -= dy * k; sz -= dz * k; k = len(sx, sy, sz) || 1; const x = (g.la * g.la + m * m - g.lb * g.lb) / (2 * m), h = Math.sqrt(Math.max(0, g.la * g.la - x * x)) / k, Kx = dx * x + sx * h, Ky = dy * x + sy * h, Kz = dz * x + sz * h, fx = dx * m - Kx, fy = dy * m - Ky, fz = dz * m - Kz, l1 = len(kx, ky, kz), l2 = len(ex0, ey0, ez0), l3 = len(fx, fy, fz), l0 = len(Kx, Ky, Kz);
    between(t, 0, kx / l1, ky / l1, kz / l1, Kx / l0, Ky / l0, Kz / l0); mul(W, g.a * 4, t, 0, W, g.a * 4); between(t, 0, ex0 / l2, ey0 / l2, ez0 / l2, fx / l3, fy / l3, fz / l3); mul(W, g.b * 4, t, 0, W, g.b * 4); mul(W, g.c * 4, t, 0, W, g.c * 4); P[b] = P[a] + Kx; P[b + 1] = P[a + 1] + Ky; P[b + 2] = P[a + 2] + Kz; P[c] = P[b] + fx; P[c + 1] = P[b + 1] + fy; P[c + 2] = P[b + 2] + fz;
  };
  const hand = [0, 1].map(() => ({ curl: [...CLAW.curl], spread: CLAW.spread, thumb: [...CLAW.thumb], to: CLAW })), f = {
    player, W, P, L, feet, x: 0, y: 0, z: 0, yaw: 0, scale: 1, sink: 0, low: 0, seed: 0, wide: 0, look: 0, nod: 0, lookK: 0, lean: 0, roll: 0, plant: 1, twitch: 0, tilt: new Float32Array([0, 0, 0, 1]), reach: arms.map(() => ({ k: 0, x: 0, y: 0, z: 0 })), hands: hand, first: true, onstep: null,
    reset() { f.first = true; f.low = 0; player.clip = null; player.melt = 0; for (const g of feet) { g.on = false; g.ox = g.oz = 0; } for (const r of f.reach) r.k = 0; },
    /** From the clip to bones in the world. fine: feet on the ground and fingers one by one. */
    solve(dt, time, fine) {
      L.set(player.L); const y0 = height(f.x, f.z), S = f.scale;
      if (f.lookK > .01) { const a = f.look * f.lookK; for (const b of rig.spine) pre(b, 0, 1, 0, a * .16); pre(rig.neck, 0, 1, 0, a * .24); pre(rig.head, 0, 1, 0, a * .28); pre(rig.neck, 1, 0, 0, -f.nod * f.lookK * .5); pre(rig.head, 1, 0, 0, -f.nod * f.lookK * .5); }
      if (f.lean) { pre(rig.spine[0], 1, 0, 0, f.lean * .5); pre(rig.spine[2], 1, 0, 0, f.lean * .5); } if (f.twitch > 0) { const k = f.twitch, s = time * 23 + f.seed * 40; pre(rig.neck, Math.sin(s), 0, Math.cos(s * 1.3), k * .5 * Math.sin(s * .7)); pre(rig.spine[2], 0, 1, 0, k * .25 * Math.sin(s * 1.7)); }
      if (f.wide) { pre(arms[0].a, 0, 0, 1, f.wide); pre(arms[1].a, 0, 0, 1, -f.wide); pre(arms[0].b, 0, 1, 0, -f.wide * .5); pre(arms[1].b, 0, 1, 0, f.wide * .5); }
      const e = Math.min(1, dt * 10); for (const h of hand) { for (let j = 0; j < 3; j++) { h.curl[j] += (h.to.curl[j] - h.curl[j]) * e; h.thumb[j] += (h.to.thumb[j] - h.thumb[j]) * e; } h.spread += (h.to.spread - h.spread) * e; }
      for (const g of fingers) { const h = hand[g.side], a = (g.thumb ? h.thumb[g.j] : h.curl[g.j] * g.more) + (fine ? Math.sin(time * 1.9 + g.i * 2.3 + f.seed * 9) * .09 : 0); axis(L, g.i * 4, g.hinge[0], g.hinge[1], g.hinge[2], a); if (g.j === 0 && !g.thumb) pre(g.i, g.palm[0], g.palm[1], g.palm[2], g.fan * h.spread * .62); }
      axis(q, 0, 0, 1, 0, f.yaw); mul(q, 4, f.tilt, 0, q, 0); if (f.roll) { axis(q, 8, Math.cos(f.yaw), 0, -Math.sin(f.yaw), f.roll); mul(q, 4, q, 8, q, 4); } mul(W, 0, q, 4, L, 0); const hp = player.hip; rot(t, 0, q, 4, hp[0], hp[1], hp[2]); P[0] = f.x + t[0]; P[1] = y0 + f.sink + t[1]; P[2] = f.z + t[2]; for (let i = 1; i < n; i++) hang(i);
      if (fine && f.plant > .01) { // feet: held where they came down, and laid on the slope
        let low = 0; for (let i = 0; i < 2; i++) { const g = legs[i], w = feet[i], c = g.c * 3, d = g.d * 3, on = (player.touch >> i & 1) === 1, bx = P[d], bz = P[d + 2];
          if (on && !w.on) { w.on = true; w.x = bx + w.ox; w.z = bz + w.oz; if (!f.first) f.onstep?.(f, i, w.x, w.z); } if (w.on) { const ox = w.x - bx, oz = w.z - bz; if (!on || len(ox, oz) > .26) w.on = false; else { w.ox = ox; w.oz = oz; } } if (!w.on) { const k = Math.exp(-dt * 10); w.ox *= k; w.oz *= k; }
          const ax = P[c] + w.ox * f.plant, az = P[c + 2] + w.oz * f.plant, tx = bx + w.ox * f.plant, tz = bz + w.oz * f.plant, hy = height(ax, az) * .5 + height(tx, tz) * .5 - y0; w.gx = ax; w.gz = az; w.gy = P[c + 1] + hy * f.plant; const hx = height(tx + .12, tz) - height(tx - .12, tz), hz = height(tx, tz + .12) - height(tx, tz - .12), near = f.plant * smooth(.24, .03, P[c + 1] - y0 - f.sink - rig.ankle); w.lx += (-hx / .24 * near - w.lx) * Math.min(1, dt * 14); w.lz += (-hz / .24 * near - w.lz) * Math.min(1, dt * 14); low = Math.min(low, w.gy - P[c + 1]); }
        f.low += ((f.first ? low : Math.max(-.45, low)) - f.low) * (f.first ? 1 : 1 - Math.exp(-dt * 11)); if (f.low < -.002) for (let i = 0; i < n; i++) P[i * 3 + 1] += f.low;
        for (let i = 0; i < 2; i++) { const g = legs[i], w = feet[i]; rot(t, 0, W, g.a * 4, 0, 0, .04); bend(g, w.gx, w.gy, w.gz, t[0], t[1], t[2]); const l = len(w.lx, 1, w.lz); between(t, 0, 0, 1, 0, w.lx / l, 1 / l, w.lz / l); mul(W, g.c * 4, t, 0, W, g.c * 4); for (const j of g.kids) hang(j); }
      } else f.low *= .8; f.first = false;
      for (let i = 0; i < 2; i++) { const r = f.reach[i]; if (r.k <= .01) continue; const g = arms[i], c = g.c * 3, s = i ? -1 : 1; rot(t, 0, q, 4, s * .10, -.10, -.02); bend(g, P[c] + (r.x - P[c]) * r.k, P[c + 1] + (r.y - P[c + 1]) * r.k, P[c + 2] + (r.z - P[c + 2]) * r.k, t[0], t[1], t[2]); for (const j of g.kids) hang(j); }
    },
    /** Writes the bones as three rows of numbers each, ready for the graphics chip. */
    write(o, i) { const S = f.scale, by = height(f.x, f.z) + f.sink; for (let b = 0; b < n; b++, i += 12) { const k = b * 4, x = W[k], y = W[k + 1], z = W[k + 2], w = W[k + 3], a = at[b * 3], e = at[b * 3 + 1], c = at[b * 3 + 2]; const m0 = S * (1 - 2 * (y * y + z * z)), m1 = S * 2 * (x * y - z * w), m2 = S * 2 * (x * z + y * w), m4 = S * 2 * (x * y + z * w), m5 = S * (1 - 2 * (x * x + z * z)), m6 = S * 2 * (y * z - x * w), m8 = S * 2 * (x * z - y * w), m9 = S * 2 * (y * z + x * w), m10 = S * (1 - 2 * (x * x + y * y)), px = f.x + (P[b * 3] - f.x) * S, py = by + (P[b * 3 + 1] - by) * S, pz = f.z + (P[b * 3 + 2] - f.z) * S; o[i] = m0; o[i + 1] = m1; o[i + 2] = m2; o[i + 3] = px - m0 * a - m1 * e - m2 * c; o[i + 4] = m4; o[i + 5] = m5; o[i + 6] = m6; o[i + 7] = py - m4 * a - m5 * e - m6 * c; o[i + 8] = m8; o[i + 9] = m9; o[i + 10] = m10; o[i + 11] = pz - m8 * a - m9 * e - m10 * c; } return i; },
  };
  return f;
}
