// His clothes: coarse nets of cloth points that hang from the body, swing, meet the legs and arms, and take the wind.
// The game draws a smooth surface through these points and lays the finely draped folds back on top of it (magus.js).
import { len } from '../len.js';
export function createCloth(info, read, body, height, LEVEL = -99) {
  const names = Object.keys(info.sheets), { width, height: rows } = info, tex = new Float32Array(width * rows * 4), sheets = []; let total = 0;
  for (const k of names) { const s = info.sheets[k]; sheets.push({ k, ...s, from: total, n: s.nu * s.nv, d: read('net_' + k) }); total += s.nu * s.nv; }
  const X = new Float32Array(total * 3), O = new Float32Array(total * 3), T = new Float32Array(total * 3), hold = new Float32Array(total), far = new Float32Array(total), rest = new Float32Array(total * 3), hang = new Float32Array(total * 3), bone = new Uint8Array(total * 4), wt = new Float32Array(total * 4), low = [];
  for (const s of sheets) for (let i = 0; i < s.n; i++) { const o = i * 16, j = s.from + i, d = s.d; for (let c = 0; c < 3; c++) { rest[j * 3 + c] = d[o + c]; hang[j * 3 + c] = d[o + 13 + c]; } for (let c = 0; c < 4; c++) { bone[j * 4 + c] = d[o + 3 + c]; wt[j * 4 + c] = d[o + 7 + c]; } hold[j] = d[o + 11]; far[j] = d[o + 12]; if ((s.k === 'coat' || s.k === 'gown') && hang[j * 3 + 1] < .5) low.push(j); }
  // threads: along, across, on the slant (soft), and over two points (against sharp bends)
  const ea = [], eb = [], el = [], ek = [], link = (a, b, k) => { const x = hang[a * 3] - hang[b * 3], y = hang[a * 3 + 1] - hang[b * 3 + 1], z = hang[a * 3 + 2] - hang[b * 3 + 2]; if (hold[a] && hold[b]) return; ea.push(a); eb.push(b); el.push(len(x, y, z)); ek.push(k); et.push(tall); }; let tall = 0; const et = [];
  for (const s of sheets) { const at = (i, j) => s.from + j * s.nu + (s.closed ? (i + s.nu) % s.nu : i), last = s.closed ? s.nu : s.nu - 1; for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) { tall = s.k === 'gown' && j > 2 ? .20 : s.k === 'coat' && j > 5 ? .07 : 0; if (j < s.nv - 1) link(at(i, j), at(i, j + 1), 1); if (i < last) link(at(i, j), at(i + 1, j), .9); if (i < last && j < s.nv - 1) { link(at(i, j), at(i + 1, j + 1), .35); link(at(i + 1, j), at(i, j + 1), .35); } if (j < s.nv - 2) link(at(i, j), at(i, j + 2), s.k === 'beard' ? .5 : .16); if (s.closed || i < s.nu - 2) link(at(i, j), at(i + 2, j), .12); } }
  const EA = Uint32Array.from(ea), EB = Uint32Array.from(eb), EL = Float32Array.from(el), EK = Float32Array.from(ek), E = EA.length, ET = Float32Array.from(et), E0 = EL.slice(); let hitched = 0;
  // the body as a few round limbs, thick enough for what is worn under each layer
  const I = body.I, limb = (a, b, r0, r1, ea = 0) => ({ a: I(a), b: I(b), r0, r1, ext: ea }), LEGS = ['_l', '_r'].flatMap(s => [limb('thigh' + s, 'calf' + s, .098, .070), limb('calf' + s, 'foot' + s, .075, .058), limb('foot' + s, 'ball' + s, .060, .055, .08)]), ARMS = ['_l', '_r'].flatMap(s => [limb('upperarm' + s, 'lowerarm' + s, .066, .050), limb('lowerarm' + s, 'hand' + s, .050, .036)]), CORE = [limb('pelvis', 'spine_02', .150, .140), limb('spine_02', 'neck_01', .150, .080), limb('neck_01', 'head', .065, .085, .09)];
  const USE = { coat: [...LEGS, ...CORE.slice(0, 2)], gown: [...LEGS, ...CORE.slice(0, 1)], sleeve_l: [...ARMS.slice(0, 2), ...CORE.slice(0, 2), LEGS[0]], sleeve_r: [...ARMS.slice(2), ...CORE.slice(0, 2), LEGS[3]], mantle: [...ARMS, CORE[1]], hood: [CORE[2]], beard: [CORE[1], CORE[2]] }, extra = { coat: .022, gown: .018, sleeve_l: .004, sleeve_r: .004, mantle: .018, hood: 0, beard: .035 };
  // nobody is pushed further out than he hung when dressed
  const at = body.at, hits = []; { const HP = hangPose(body, info); for (const s of sheets) for (const L of USE[s.k]) { const f = new Float32Array(s.n); for (let i = 0; i < s.n; i++) { const j = (s.from + i) * 3, d = near(HP, L, hang[j], hang[j + 1], hang[j + 2]); f[i] = Math.min(d[0] * .96, d[1] + extra[s.k]) - d[1]; } const own = s.k === 'gown' && LEGS.includes(L) ? 1 : s.k.startsWith('sleeve') && ARMS.includes(L) ? 2 : 0, home = new Float32Array(s.n * 3); if (own === 1) for (let i = 0; i < s.n; i++) { const j = (s.from + i) * 3, q = axisOf(HP, L, hang[j], hang[j + 1], hang[j + 2]), x = hang[j] - q[0], z = hang[j + 2] - q[2], l = len(x, z) || 1; home[i * 3] = x / l; home[i * 3 + 2] = z / l; } hits.push({ s, L, f, own, home }); } }
  // Endpoints and anchors never change. Keep the original link order and
  // Float32 writes, since each correction depends on all preceding ones.
  const pinned = new Uint8Array(E);
  for (let e = 0; e < E; e++) {
    pinned[e] = hold[EA[e]] ? 1 : hold[EB[e]] ? 2 : 0;
    EA[e] *= 3; EB[e] *= 3;
  }
  function threads() {
    for (let e = 0; e < E; e++) {
      const a = EA[e], b = EB[e], fixed = pinned[e];
      const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const k = (l - EL[e]) / l * EK[e] * (fixed ? 1 : .5);
      if (fixed !== 1) { X[a] += dx * k; X[a + 1] += dy * k; X[a + 2] += dz * k; }
      if (fixed !== 2) { X[b] -= dx * k; X[b + 1] -= dy * k; X[b + 2] -= dz * k; }
    }
  }

  // Body pose, target positions and yaw stay fixed for all eight constraint
  // passes. Cache only those inputs. Cloth positions are read again every pass.
  for (const hit of hits) {
    const { s, own } = hit;
    if (own) hit.normal = new Float64Array(s.n * 3);
    hit.free = [];
    for (let i = 0; i < s.n; i++) if (!hold[i + s.from]) hit.free.push(i);
  }
  const sleeves = hits.filter(h => h.own === 2);
  function prepare(P, cy, sy) {
    for (const hit of hits) {
      const { s, L, own, home, normal, free } = hit;
      const a = L.a * 3, b = L.b * 3, ax = P[a], ay = P[a + 1], az = P[a + 2];
      const bx = P[b] - ax, by = P[b + 1] - ay, bz = P[b + 2] - az;
      const bb = bx * bx + by * by + bz * bz;
      hit.ax = ax; hit.ay = ay; hit.az = az; hit.bx = bx; hit.by = by; hit.bz = bz;
      hit.bb = bb; hit.top = 1 + L.ext / Math.sqrt(bb);
      if (!own) continue;
      for (let j = 0; j < free.length; j++) {
        const i = free[j] * 3, o = s.from * 3 + i;
        if (own === 1) {
          normal[i] = home[i] * cy + home[i + 2] * sy;
          normal[i + 2] = home[i + 2] * cy - home[i] * sy;
        } else {
          const qx = T[o] - ax, qy = T[o + 1] - ay, qz = T[o + 2] - az;
          const k = Math.max(0, Math.min(1.1, (qx * bx + qy * by + qz * bz) / bb));
          const hx = qx - bx * k, hy = qy - by * k, hz = qz - bz * k;
          const l = len(hx, hy, hz) || 1;
          normal[i] = hx / l; normal[i + 1] = hy / l; normal[i + 2] = hz / l;
        }
      }
    }
  }
  function collide({ s, L, own, normal, f, free, ax, ay, az, bx, by, bz, bb, top }) {
    for (let j = 0; j < free.length; j++) {
      const i = free[j], o = (s.from + i) * 3, x = X[o] - ax, y = X[o + 1] - ay, z = X[o + 2] - az;
      let t = (x * bx + y * by + z * bz) / bb;
      t = t < 0 ? 0 : t > top ? top : t;
      const dx = x - bx * t, dy = y - by * t, dz = z - bz * t;
      const r = L.r0 + (L.r1 - L.r0) * Math.min(t, 1) + f[i];
      if (own && t > .02 && t < 1.15) {
        const hx = normal[i * 3], hy = normal[i * 3 + 1], hz = normal[i * 3 + 2];
        const side = dx * hx + dy * hy + dz * hz, need = own === 1 ? r * .55 : r;
        if (side < need && side > -.45) {
          const k = (need - side) * (own === 1 ? .7 : 1);
          X[o] += hx * k; X[o + 1] += hy * k; X[o + 2] += hz * k;
          O[o] += hx * k * .8; O[o + 1] += hy * k * .8; O[o + 2] += hz * k * .8;
          continue;
        }
      }
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r * r && d2 > 1e-10) {
        const d = Math.sqrt(d2), k = (r - d) / d;
        X[o] += dx * k; X[o + 1] += dy * k; X[o + 2] += dz * k;
        O[o] += (X[o] - O[o]) * .25 * .5; O[o + 2] += (X[o + 2] - O[o + 2]) * .25 * .5;
      }
    }
  }
  // coat over gown: which coat points cover each gown point
  const S = Object.fromEntries(sheets.map(s => [s.k, s])), cover = []; for (const [inner, outer, gap] of [['gown', 'coat', .012], ['coat', 'mantle', .012], ['sleeve_l', 'mantle', .010], ['sleeve_r', 'mantle', .010]]) { const a = S[inner], b = S[outer]; for (let i = 0; i < a.n; i++) { const j = a.from + i; if (hold[j]) continue; let best = .055 ** 2, hit = -1; for (let k = 0; k < b.n; k++) { const c = b.from + k, d = (hang[j * 3] - hang[c * 3]) ** 2 + (hang[j * 3 + 1] - hang[c * 3 + 1]) ** 2 + (hang[j * 3 + 2] - hang[c * 3 + 2]) ** 2; if (d < best) { best = d; hit = c; } } if (hit >= 0) { const col = (hit - b.from) % b.nu, row = (hit - b.from) / b.nu | 0, c0 = b.from + row * b.nu + Math.max(0, col - 1), c1 = b.from + row * b.nu + Math.min(b.nu - 1, col + 1), r0 = b.from + Math.max(0, row - 1) * b.nu + col, r1 = b.from + Math.min(b.nv - 1, row + 1) * b.nu + col; let q = facing(hang, c0, c1, r0, r1), out = q[0] * hang[hit * 3] + q[2] * (hang[hit * 3 + 2] - .0) > 0 ? 1 : -1; if (inner[0] === 's') { const cx = inner === 'sleeve_l' ? 1 : -1; out = q[0] * cx + q[1] > 0 ? 1 : -1; } const dd = (hang[j * 3] - hang[hit * 3]) * q[0] * out + (hang[j * 3 + 1] - hang[hit * 3 + 1]) * q[1] * out + (hang[j * 3 + 2] - hang[hit * 3 + 2]) * q[2] * out; cover.push([j, hit, c0, c1, r0, r1, out, Math.max(-gap, dd)]); } } }
  function facing(A, c0, c1, r0, r1) { const ax = A[c1 * 3] - A[c0 * 3], ay = A[c1 * 3 + 1] - A[c0 * 3 + 1], az = A[c1 * 3 + 2] - A[c0 * 3 + 2], bx = A[r1 * 3] - A[r0 * 3], by = A[r1 * 3 + 1] - A[r0 * 3 + 1], bz = A[r1 * 3 + 2] - A[r0 * 3 + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = len(x, y, z) || 1; N3[0] = x / l; N3[1] = y / l; N3[2] = z / l; return N3; }
  const wind = [0, 0, 0]; let clock = 0, fresh = true;
  const aim = () => { const M = body.M; for (let j = 0; j < total; j++) { let x = 0, y = 0, z = 0; const a = rest[j * 3], b = rest[j * 3 + 1], c = rest[j * 3 + 2]; for (let k = j * 4; k < j * 4 + 4; k++) { const w = wt[k]; if (!w) continue; const m = bone[k] * 12; x += w * (M[m] * a + M[m + 1] * b + M[m + 2] * c + M[m + 3]); y += w * (M[m + 4] * a + M[m + 5] * b + M[m + 6] * c + M[m + 7]); z += w * (M[m + 8] * a + M[m + 9] * b + M[m + 10] * c + M[m + 11]); } T[j * 3] = x; T[j * 3 + 1] = y; T[j * 3 + 2] = z; } };
  const write = () => {
    for (const s of sheets) { const { nu, nv, closed, x: x0, y: y0, from } = s, put = (px, py, a, b, c) => { const o = ((y0 + py) * width + x0 + px) * 4; if (b == null) { tex[o] = X[a]; tex[o + 1] = X[a + 1]; tex[o + 2] = X[a + 2]; } else { tex[o] = 2 * tex[b] - tex[c]; tex[o + 1] = 2 * tex[b + 1] - tex[c + 1]; tex[o + 2] = 2 * tex[b + 2] - tex[c + 2]; } }, T4 = (px, py) => ((y0 + py) * width + x0 + px) * 4;
      for (let j = 0; j < nv; j++) { for (let i = 0; i < nu; i++) put(i + 1, j + 1, (from + j * nu + i) * 3); if (closed) { put(0, j + 1, (from + j * nu + nu - 1) * 3); put(nu + 1, j + 1, (from + j * nu) * 3); put(nu + 2, j + 1, (from + j * nu + 1) * 3); } else { put(0, j + 1, 0, T4(1, j + 1), T4(2, j + 1)); put(nu + 1, j + 1, 0, T4(nu, j + 1), T4(nu - 1, j + 1)); } }
      const w = closed ? nu + 3 : nu + 2; for (let i = 0; i < w; i++) { put(i, 0, 0, T4(i, 1), T4(i, 2)); put(i, nv + 1, 0, T4(i, nv), T4(i, nv - 1)); } }
    const M = body.M; for (let i = 0; i < body.n; i++) for (let r = 0; r < 3; r++) { const o = ((rows - 3 + r) * width + i) * 4, m = i * 12 + r * 4; tex[o] = M[m]; tex[o + 1] = M[m + 1]; tex[o + 2] = M[m + 2]; tex[o + 3] = M[m + 3]; }
  };
  const stream = [0, 0];      // how the water runs where he is: wet cloth hangs in it and trails after him
  return {
    tex, X, T, total, sheets, wind, stream, threads: E, reset() { fresh = true; },
    /** air: the wind's speed here, m/s; push: a sudden blast (vector) */
    update(dt, air, push, yaw = 0, speed = 0) {
      { const k = Math.max(0, Math.min(1, (speed - 1.8) / 1.6)), n = hitched + (k - hitched) * Math.min(1, dt * 4); if (Math.abs(n - hitched) > 1e-4) { hitched = n; for (let e = 0; e < E; e++) if (ET[e]) EL[e] = E0[e] * (1 - ET[e] * n); } }      // to run in a gown he hitches it up, and his boots show
      const cy = Math.cos(yaw), sy = Math.sin(yaw); aim(); if (fresh) { X.set(T); O.set(T); fresh = false; } const steps = 2, h = Math.min(dt, 1 / 24) / steps, P = body.P, gy = -9.81 * h * h; clock += dt;
      prepare(P, cy, sy);
      for (let s = 0; s < steps; s++) {
        const damp = Math.exp(-h * 1.6);
        for (const c of sheets) { const { nu, nv, closed, from } = c, light = { coat: .52, gown: .16, sleeve_l: .45, sleeve_r: .45, mantle: .55, hood: .3, beard: 1.1 }[c.k], pull = light * .3;
          for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = from + j * nu + i, o = p * 3; if (hold[p]) { const k = (s + 1) / steps; X[o] = O[o] + (T[o] - O[o]) * k; X[o + 1] = O[o + 1] + (T[o + 1] - O[o + 1]) * k; X[o + 2] = O[o + 2] + (T[o + 2] - O[o + 2]) * k; if (s === steps - 1) { O[o] = T[o]; O[o + 1] = T[o + 1]; O[o + 2] = T[o + 2]; } continue; }
            const x = X[o], y = X[o + 1], z = X[o + 2]; let vx = (x - O[o]) * damp, vy = (y - O[o + 1]) * damp, vz = (z - O[o + 2]) * damp;
            // the air presses on the cloth's face
            const l = closed ? from + j * nu + (i + nu - 1) % nu : i ? p - 1 : p, r = closed ? from + j * nu + (i + 1) % nu : i < nu - 1 ? p + 1 : p, u = j ? p - nu : p, d = j < nv - 1 ? p + nu : p, q = facing(X, l, r, u, d), t = clock * 3.1 + x * 2.3 + z * 1.7 + y * 1.9, g = 1 + .55 * Math.sin(t) + .35 * Math.sin(t * 2.7 + 1), wx = air[0] * g + push[0] - vx / h, wy = air[1] + push[1] - vy / h, wz = air[2] * g + push[2] - vz / h, face = wx * q[0] + wy * q[1] + wz * q[2], sp = Math.min(6, Math.abs(face)), F = face * (1.4 + sp * .45) * light * h * h;
            if (y < LEVEL) { const w = Math.min(1, (LEVEL - y) * 9), d = 1 - w * Math.min(.5, h * 9); vx = vx * d + stream[0] * h * (1 - d); vz = vz * d + stream[1] * h * (1 - d); vy = vy * d - gy * w * (y < LEVEL - .10 ? 1.04 : .9) + gy; } else { vx += q[0] * F + wx * pull * h * h; vy += q[1] * F + gy + wy * pull * h * h; vz += q[2] * F + wz * pull * h * h; } O[o] = x; O[o + 1] = y; O[o + 2] = z; X[o] = x + vx; X[o + 1] = y + vy; X[o + 2] = z + vz; } }
        for (let it = 0; it < 4; it++) {
          threads();
          const bodyHits = it & 1 ? hits : sleeves;
          for (let j = 0; j < bodyHits.length; j++) collide(bodyHits[j]);
        }
        for (const [j, c, c0, c1, r0, r1, out, gap] of cover) { const q = facing(X, c0, c1, r0, r1), o = j * 3, k = c * 3, d = ((X[o] - X[k]) * q[0] + (X[o + 1] - X[k + 1]) * q[1] + (X[o + 2] - X[k + 2]) * q[2]) * out - gap; if (d > 0 && d < .25) { const a = d * out * .6, b = hold[c] ? 0 : d * out * .4; X[o] -= q[0] * a; X[o + 1] -= q[1] * a; X[o + 2] -= q[2] * a; X[k] += q[0] * b; X[k + 1] += q[1] * b; X[k + 2] += q[2] * b; } }
        for (let p = 0; p < total; p++) { if (hold[p]) continue; const o = p * 3, dx = X[o] - T[o], dy = X[o + 1] - T[o + 1], dz = X[o + 2] - T[o + 2], d = dx * dx + dy * dy + dz * dz, r = far[p]; if (d > r * r) { const k = r / Math.sqrt(d); X[o] = T[o] + dx * k; X[o + 1] = T[o + 1] + dy * k; X[o + 2] = T[o + 2] + dz * k; } }
        for (const p of low) { const o = p * 3, y = height(X[o], X[o + 2]) + .022; if (X[o + 1] < y) { X[o + 1] = y; O[o] += (X[o] - O[o]) * .5; O[o + 2] += (X[o + 2] - O[o + 2]) * .5; } }
      }
      write();
    },
  };
}
const N3 = [0, 0, 0];
/** Where the bones were when the clothes were draped: arms hanging a little away from the body. */
function hangPose(body, info) {
  const bones = info.skeleton.bones, P = [], Q = [], q = (z, d) => [0, 0, Math.sin(d * Math.PI / 360) * z, Math.cos(d * Math.PI / 360)], turn = { upperarm_l: q(1, -21), upperarm_r: q(1, 21), lowerarm_l: q(1, -8), lowerarm_r: q(1, 8) }, mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], rot = (q, v) => { const c = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], t = c(q, v).map(x => x * 2), u = c(q, t); return v.map((x, i) => x + q[3] * t[i] + u[i]); };
  for (const b of bones) { const t = turn[b.name] ?? [0, 0, 0, 1], p = b.parent; if (p < 0) { Q.push(t); P.push(b.at); } else { Q.push(mul(Q[p], t)); P.push(rot(Q[p], b.at.map((x, i) => x - bones[p].at[i])).map((x, i) => x + P[p][i])); } } return P;
}
function axisOf(P, L, x, y, z) { const a = P[L.a], b = P[L.b], d = b.map((v, i) => v - a[i]), t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return a.map((v, i) => v + d[i] * t); }
function near(P, L, x, y, z) { const a = P[L.a], b = P[L.b], d = b.map((v, i) => v - a[i]), bb = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, top = 1 + L.ext / Math.sqrt(bb), t = Math.max(0, Math.min(top, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / bb)); return [len(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t), L.r0 + (L.r1 - L.r0) * Math.min(t, 1)]; }
