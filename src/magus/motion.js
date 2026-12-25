// How he moves: a library of real motion capture, searched several times a second for the moment that best continues
// what the body is doing now towards where the thumb wants it to go (motion matching). Every jump is smoothed out.
import { len as dist3 } from '../len.js';
import { mul, rot, norm, blend, wrap } from './quat.js';

const AHEAD = [10, 20, 30], DIM = 26, WEIGHT = [.75, .75, .75, .75, .75, .75, 1, .6, 1, 1, .6, 1, 1.4, 1.4, 1, 1, 1, 1, 1, 1, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3];
export async function loadMotion(g, bones) {
  const [m, buf] = await Promise.all([g.json('assets/magus/motion.json'), g.bin('assets/magus/motion.bin')]), kind = { int16: Int16Array, float32: Float32Array, uint8: Uint8Array };
  const part = k => { const [at, n, t] = m.parts[k]; return new kind[t](buf, at, n); }, N = m.frames, B = m.bones, turns = part('turns'), hip = part('hip'), root = part('root'), yaw = part('yaw'), contact = part('contact');
  const name = bones.map(b => b.name), idx = n => name.indexOf(n), par = bones.map(b => b.parent), at = bones.flatMap(b => b.at), other = Int32Array.from(name.slice(0, B), n => idx(n.endsWith('_l') ? n.slice(0, -1) + 'r' : n.endsWith('_r') ? n.slice(0, -1) + 'l' : n));
  const read = (f, b, o, i) => { // one bone's own turn at a stored frame; frames past N are the mirror image
    const flip = f >= N, k = ((flip ? f - N : f) * B + (flip ? other[b] : b)) * 3, s = 1 / 32767, x = turns[k] * s, y = turns[k + 1] * s, z = turns[k + 2] * s; o[i] = x; o[i + 1] = flip ? -y : y; o[i + 2] = flip ? -z : z; o[i + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
  };
  const hips = (f, o) => { const flip = f >= N, k = (flip ? f - N : f) * 3; o[0] = hip[k] / 16384 * (flip ? -1 : 1); o[1] = hip[k + 1] / 16384; o[2] = hip[k + 2] / 16384; };
  const touch = f => { const c = contact[f >= N ? f - N : f]; return f >= N ? (c & 1) << 1 | c >> 1 : c; };

  // --- what each moment looks like: feet, their speed, the body's speed, and the path ahead ---------
  const F = new Float32Array(2 * N * DIM), ok = new Uint8Array(N), end = new Int32Array(N), speed = new Float32Array(N), feet = new Float32Array(N * 6), W = new Float32Array(16 * 4), P = new Float32Array(48), h = [0, 0, 0];
  const legs = ['_l', '_r'].map(s => ['pelvis', 'thigh' + s, 'calf' + s, 'foot' + s].map(idx));
  for (let f = 0; f < N; f++) for (let s = 0; s < 2; s++) {
    hips(f, h); read(f, 0, W, 0); let px = h[0], py = h[1], pz = h[2];
    for (let j = 1; j < 4; j++) { const b = legs[s][j], p = legs[s][j - 1]; rot(P, 0, W, (j - 1) * 4, at[b * 3] - at[p * 3], at[b * 3 + 1] - at[p * 3 + 1], at[b * 3 + 2] - at[p * 3 + 2]); px += P[0]; py += P[1]; pz += P[2]; read(f, b, W, 60); mul(W, j * 4, W, (j - 1) * 4, W, 60); }
    const b = idx(s ? 'ball_r' : 'ball_l'), p = legs[s][3]; rot(P, 0, W, 12, at[b * 3] - at[p * 3], at[b * 3 + 1] - at[p * 3 + 1], at[b * 3 + 2] - at[p * 3 + 2]); feet.set([px + P[0] * .5, py + P[1] * .5, pz + P[2] * .5], (f * 2 + s) * 3);
  }
  for (const [n, a, len] of m.clips) {
    const z = a + len - 1, cast = m.gestures.includes(n), fps = m.fps;
    for (let f = a; f <= z; f++) {
      end[f] = z; ok[f] = cast || f > z - 8 ? 0 : 1; const i = Math.max(a, f - 1), j = Math.min(z, f + 1), dt = fps / (j - i), c = Math.cos(yaw[f]), s = Math.sin(yaw[f]), local = (x, y) => [x * c - y * s, x * s + y * c], o = f * DIM;     // the way he faces is (sin yaw, cos yaw)
      for (let k = 0; k < 6; k++) { F[o + k] = feet[f * 6 + k]; F[o + 6 + k] = (feet[j * 6 + k] - feet[i * 6 + k]) * dt; }
      const v = local((root[j * 2] - root[i * 2]) * dt, (root[j * 2 + 1] - root[i * 2 + 1]) * dt); F[o + 12] = v[0]; F[o + 13] = v[1]; speed[f] = Math.hypot(...v);
      AHEAD.forEach((t, q) => { const e = Math.min(z, f + t), over = f + t - e, e0 = Math.max(a, e - 3), k = over / Math.max(1, e - e0), p = local(root[e * 2] - root[f * 2] + (root[e * 2] - root[e0 * 2]) * k, root[e * 2 + 1] - root[f * 2 + 1] + (root[e * 2 + 1] - root[e0 * 2 + 1]) * k), y = yaw[e] - yaw[f]; F[o + 14 + q * 2] = p[0]; F[o + 15 + q * 2] = p[1]; F[o + 20 + q * 2] = Math.sin(y); F[o + 21 + q * 2] = Math.cos(y); });
    }
  }
  for (let f = 0; f < N; f++) { const a = f * DIM, o = (f + N) * DIM; for (let k = 0; k < 12; k += 6) for (let c = 0; c < 3; c++) { const s = c ? 1 : -1; F[o + k + c] = F[a + k + 3 + c] * s; F[o + k + 3 + c] = F[a + k + c] * s; } for (let k = 12; k < DIM; k += 2) { F[o + k] = -F[a + k]; F[o + k + 1] = F[a + k + 1]; } }
  const scale = new Float32Array(DIM); { // each group of numbers counts by how much it usually varies
    for (const [a, b] of [[0, 6], [6, 12], [12, 14], [14, 20], [20, 26]]) { let v = 0; for (let k = a; k < b; k++) { let m1 = 0, m2 = 0; for (let f = 0; f < 2 * N; f++) { const x = F[f * DIM + k]; m1 += x; m2 += x * x; } m1 /= 2 * N; v += m2 / (2 * N) - m1 * m1; } v = Math.sqrt(v / (b - a)) || 1; for (let k = a; k < b; k++) scale[k] = WEIGHT[k] / v; }
    for (let f = 0; f < 2 * N; f++) for (let k = 0; k < DIM; k++) F[f * DIM + k] *= scale[k]; }
  const slots = []; for (let f = 0; f < N; f++) if (ok[f]) slots.push(f, f + N); slots.sort((x, y) => x - y); const list = Int32Array.from(slots);
  // calm: standing on both feet, and staying so for a second and a half
  const calm = new Uint8Array(N), still = f => contact[f] === 3 && speed[f] < .12; for (let f = 0; f < N; f++) { let k = 0; while (k < 45 && f + k < end[f] && still(f + k)) k++; calm[f] = ok[f] && k === 45 ? 2 : ok[f] && still(f) ? 1 : 0; } const rests = Int32Array.from(slots.filter(f => calm[f % N] === 2));

  /** The stored moment closest to q (already scaled). Order puts the most telling numbers first so most moments are dropped early. */
  const ORDER = Int32Array.from([19, 18, 13, 25, 24, 12, 15, 0, 2, 3, 5, 6, 8, 9, 11, 17, 16, 14, 21, 20, 23, 22, 1, 4, 7, 10]);
  const cost = (f, q) => { let s = 0; const o = f * DIM; for (let k = 0; k < DIM; k++) { const d = F[o + k] - q[k]; s += d * d; } return s; };
  const search = (q, best, from, quiet) => { const all = quiet ? rests : list; let hit = from; for (let i = 0; i < all.length; i++) { const f = all[i], o = f * DIM; let s = 0; for (let k = 0; k < DIM; k++) { const j = ORDER[k], d = F[o + j] - q[j]; s += d * d; if (s >= best) break; } if (s < best) { best = s; hit = f; } } return [hit, best]; };
  return { N, B, DIM, AHEAD, F, scale, end: f => f >= N ? end[f - N] + N : end[f], speed: f => speed[f >= N ? f - N : f], read, hips, touch, search, cost, clips: m.clips, calm: f => calm[f % N], rests, gesture: n => { const c = m.clips.find(c => c[0] === n); return { from: c[1], n: c[2], fps: m.fps }; } };
}

const LN = Math.LN2 * 4;
/** Where the feet should carry him: a heavy, eased body that follows the thumb. */
export function createWalker(db) {
  const { N, B, DIM, AHEAD, F, scale } = db, s = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, ax: 0, az: 0, turn: 0, frame: 0, clock: 0, speed: 0, rate: 1 };
  const L = new Float32Array(B * 4), hip = new Float32Array(3), off = new Float32Array(B * 3), vel = new Float32Array(B * 3), hOff = new Float32Array(3), hVel = new Float32Array(3), q = new Float32Array(DIM), A = new Float32Array(4), C = new Float32Array(4), D = new Float32Array(4), h0 = [0, 0, 0], h1 = [0, 0, 0], Last = new Float32Array(B * 4), Prev = new Float32Array(B * 4), lastHip = new Float32Array(3), prevHip = new Float32Array(3); let t0 = 1 / 30, since = 9, goalYaw = 0, wasGoal = [0, 0], fromCount = 0;
  const HALF = .24, TURN = .22;
  const log = (o, i, x, y, z, w) => { if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const l = dist3(x, y, z), k = l < 1e-6 ? 2 : 2 * Math.atan2(l, w) / l; o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k; };
  const pose = (f, part, o, hipO) => { const g = Math.min(db.end(f), f + 1); for (let b = 0; b < B; b++) { db.read(f, b, A, 0); if (part > 0 && g !== f) { db.read(g, b, C, 0); blend(o, b * 4, A, 0, C, 0, part); } else o.set(A, b * 4); } db.hips(f, h0); db.hips(g, h1); for (let k = 0; k < 3; k++) hipO[k] = h0[k] + (h1[k] - h0[k]) * part; };
  const jump = f => { // keep the old pose as an offset that melts away
    const T = new Float32Array(B * 4), H = new Float32Array(3), T2 = new Float32Array(B * 4), H2 = new Float32Array(3); pose(f, 0, T, H); pose(Math.min(db.end(f), f + 1), 0, T2, H2);
    for (let b = 0; b < B; b++) { const i = b * 4, j = b * 3; D[0] = -T[i]; D[1] = -T[i + 1]; D[2] = -T[i + 2]; D[3] = T[i + 3]; mul(A, 0, Last, i, D, 0); log(off, j, A[0], A[1], A[2], A[3]);
      D[0] = -Prev[i]; D[1] = -Prev[i + 1]; D[2] = -Prev[i + 2]; D[3] = Prev[i + 3]; mul(A, 0, Last, i, D, 0); const v = [0, 0, 0]; log(v, 0, A[0], A[1], A[2], A[3]); D[0] = -T[i]; D[1] = -T[i + 1]; D[2] = -T[i + 2]; D[3] = T[i + 3]; mul(A, 0, T2, i, D, 0); const w = [0, 0, 0]; log(w, 0, A[0], A[1], A[2], A[3]); for (let k = 0; k < 3; k++) vel[j + k] = Math.max(-12, Math.min(12, v[k] / t0 - w[k] * 30)); }
    for (let k = 0; k < 3; k++) { hOff[k] = lastHip[k] - H[k]; hVel[k] = Math.max(-2, Math.min(2, (lastHip[k] - prevHip[k]) / t0 - (H2[k] - H[k]) * 30)); } s.frame = f; s.clock = 0;
  };
  const spring = (x, v, a, goal, t, half) => { const y = LN / half / 2, j0 = v - goal, j1 = a + j0 * y, e = Math.exp(-y * t); return [e * (-j1 / (y * y) + (-j0 - j1 * t) / y) + j1 / (y * y) + j0 / y + goal * t + x, e * (j0 + j1 * t) + goal, e * (a - j1 * y * t)]; };
  const yawAt = (t, goal) => { const y = LN / TURN / 2, j0 = -wrap(goal - s.yaw), j1 = s.turn + j0 * y, e = Math.exp(-y * t); return [goal + e * (j0 + j1 * t), e * (s.turn - j1 * y * t)]; };
  return {
    s, L, hip, set(x, z, yaw, f) { Object.assign(s, { x, z, yaw, vx: 0, vz: 0, ax: 0, az: 0, turn: 0 }); goalYaw = yaw; if (f != null) s.frame = f; pose(s.frame, 0, L, hip); Last.set(L); Prev.set(L); lastHip.set(hip); prevHip.set(hip); off.fill(0); vel.fill(0); hOff.fill(0); hVel.fill(0); since = 9; },
    /** gx, gz: speed wanted on the ground; face: which way to look when standing (or null); block(x0, z0, x, z) → where he can really go */
    update(dt, gx, gz, face, block) {
      const want = dist3(gx, gz); if (want > .15) goalYaw = Math.atan2(gx, gz); else if (face != null) goalYaw = face;
      const [x, vx, ax] = spring(s.x, s.vx, s.ax, gx, dt, HALF), [z, vz, az] = spring(s.z, s.vz, s.az, gz, dt, HALF), [yw, tn] = yawAt(dt, s.yaw + wrap(goalYaw - s.yaw)); const [nx, nz] = block ? block(s.x, s.z, x, z) : [x, z], hit = dist3(nx - x, nz - z) > 1e-5; if (hit) { s.vx = (nx - s.x) / dt; s.vz = (nz - s.z) / dt; s.ax = s.az = 0; const l = dist3(s.vx, s.vz), m = Math.max(want, .3); if (l > m) { s.vx *= m / l; s.vz *= m / l; } } else { s.vx = vx; s.vz = vz; s.ax = ax; s.az = az; } s.x = nx; s.z = nz; s.yaw = yw; s.turn = tn; s.speed = dist3(s.vx, s.vz);
      // --- search ---
      since += dt; const turned = dist3(gx - wasGoal[0], gz - wasGoal[1]) > .7, left = db.end(s.frame) - s.frame, slow = want < .1 && s.speed < .16 && Math.abs(wrap(goalYaw - s.yaw)) < .25, rest = slow && db.calm(s.frame) > 0; if (rest && left > 2) since = Math.min(since, 0); if (since > .16 || (turned && since > .05 && !rest) || left < 2) {
        since = 0; wasGoal = [gx, gz]; const o = s.frame * DIM, c = Math.cos(s.yaw), n = Math.sin(s.yaw), G = s.yaw + wrap(goalYaw - s.yaw); for (let k = 0; k < 14; k++) q[k] = F[o + k];
        q[12] = (s.vx * c - s.vz * n) * scale[12]; q[13] = (s.vx * n + s.vz * c) * scale[13];
        AHEAD.forEach((f, i) => { const t = f / 30, px = spring(0, s.vx, s.ax, gx, t, HALF)[0], pz = spring(0, s.vz, s.az, gz, t, HALF)[0], y = yawAt(t, G)[0] - s.yaw, k = 14 + i * 2; q[k] = (px * c - pz * n) * scale[k]; q[k + 1] = (px * n + pz * c) * scale[k + 1]; q[k + 6] = Math.sin(y) * scale[k + 6]; q[k + 7] = Math.cos(y) * scale[k + 7]; });
        const quiet = slow && !rest || rest && left < 3, stay = left < 2 || quiet ? 1e9 : db.cost(s.frame, q) * .92 - .02, [f] = db.search(q, stay, s.frame, quiet); if (f !== s.frame && (Math.abs(f - s.frame) > 6 || left < 2)) { jump(f); s.jumps = (s.jumps ?? 0) + 1; }
      }
      // --- play on, at the pace of the ground ---
      const own = db.speed(s.frame); s.rate += ((own > .35 && s.speed > .2 ? Math.max(.75, Math.min(1.3, s.speed / own)) : 1) - s.rate) * Math.min(1, dt * 10); s.clock += dt * 30 * s.rate; while (s.clock >= 1) { s.clock--; if (s.frame < db.end(s.frame)) s.frame++; }
      pose(s.frame, s.clock, L, hip); const y = LN / .13 / 2, e = Math.exp(-y * dt);
      for (let b = 0; b < B; b++) { const j = b * 3; for (let k = j; k < j + 3; k++) { const j1 = vel[k] + off[k] * y; vel[k] = e * (vel[k] - j1 * y * dt); off[k] = e * (off[k] + j1 * dt); } const a = dist3(off[j], off[j + 1], off[j + 2]); if (a > 1e-5) { const m = Math.sin(a / 2) / a; A[0] = off[j] * m; A[1] = off[j + 1] * m; A[2] = off[j + 2] * m; A[3] = Math.cos(a / 2); C.set(L.subarray(b * 4, b * 4 + 4)); mul(L, b * 4, A, 0, C, 0); norm(L, b * 4); } }
      for (let k = 0; k < 3; k++) { const j1 = hVel[k] + hOff[k] * y; hVel[k] = e * (hVel[k] - j1 * y * dt); hOff[k] = e * (hOff[k] + j1 * dt); hip[k] += hOff[k]; }
      Prev.set(Last); Last.set(L); prevHip.set(lastHip); lastHip.set(hip); t0 = dt; s.touch = db.touch(s.frame);
    },
  };
}
