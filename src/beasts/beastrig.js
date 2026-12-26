// The skeleton of an animal on four legs. The trunk is put where it belongs, the feet are given, and the legs find their own way between the two, whichever way up the animal is.
import { make, turned, times, about, point } from './birdrig.js';
const { sin, cos, sqrt, min, max, abs, atan2, hypot } = Math;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const LEGS = [['arm_l', 'fore_l', 'shin_l', 'toe_l'], ['arm_r', 'fore_r', 'shin_r', 'toe_r'], ['thigh_l', 'calf_l', 'hock_l', 'htoe_l'], ['thigh_r', 'calf_r', 'hock_r', 'htoe_r']];

/** what this animal measures. The legs come in the order left fore, right fore, left hind, right hind. */
export function shapeOf(info, k) {
  const J = info.kinds[k].joints, ix = Object.fromEntries(info.bones.map((n, i) => [n, i])), piece = n => { const [q, r] = J[n], v = sub(r, q), d = norm(v), x = d[0], s = norm([1 - d[0] * x, -d[1] * x, -d[2] * x]); return { i: ix[n], q, r, long: hypot(...v), d, s, t: cross(d, s) }; };
  const legs = LEGS.map((names, n) => {
    const p = names.map(piece), hip = p[0].q, ankle = p[3].q, sole = [p[3].r[0], 0, p[3].r[2]], v = sub(ankle, hip); return { p, hip, sole, home: [sole[0], sole[2]], toe: sub(sole, ankle), rest: atan2(v[2], -v[1]), reach: hypot(v[1], v[2]), first: sub(p[0].r, p[0].q), last: sub(p[2].q, p[2].r), fore: n < 2 };
  });
  const mid = [0, J.chest[0][1], J.chest[0][2]], fore = legs[0].home[1], hind = legs[2].home[1];
  return { ix, J, legs, mid, fore, hind, long: fore - hind, bones: info.bones.length, tail: J.tail1 ? [1, 2, 3].map(i => J['tail' + i][0]) : null, muzzle: J.head[1], wide: legs[0].home[0] };
}
const B = make(), H = make(), C = make(), N = make(), E = make(), D = make(), M = make(), X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], h0 = [0, 0, 0], ank = [0, 0, 0], a = [0, 0, 0], b1 = [0, 0, 0], k1 = [0, 0, 0], fw = [0, 0, 0], up = [0, 0, 0], v = [0, 0, 0];
/** b: x, y, z of the ground under its middle; yaw, pitch (front down), roll (left side up); size; low (how far the trunk is let down, m); heave; bend (into a turn), arch (rounded back);
    neck, neck2, nod: pitch of neck and head; turn, tilt: where the head looks; ears [[yaw, roll], [yaw, roll]]; limp 0 to 1: legs belong to the body and not to the ground;
    feet: four of { x, y, z (sole), yaw, bend (toe down), lx, ly, lz (sole as the body carries it) }; tail [yaw, pitch] three times */
export function pose(b, K, out) {
  const s = b.size, put = (i, m) => { for (let j = 0; j < 12; j++) out[i * 12 + j] = m[j]; }, child = (m, parent, q, yaw, pitch, roll) => times(m, parent, about(turned(D, yaw, pitch, roll), q, q)), I = K.ix, J = K.J;
  about(turned(B, b.yaw, b.pitch, b.roll, s), K.mid, [b.x + sin(b.yaw) * K.mid[2] * s, b.y + (K.mid[1] * s - b.low) + b.heave, b.z + cos(b.yaw) * K.mid[2] * s]);
  child(H, B, K.mid, -b.bend * .5, -b.arch, 0); put(I.hips, H); child(C, B, K.mid, b.bend * .5, b.arch, 0); put(I.chest, C);
  child(N, C, J.neck1[0], b.turn * .26, b.neck, 0); put(I.neck1, N); child(E, N, J.neck2[0], b.turn * .32, b.neck2, b.tilt * .3); put(I.neck2, E); child(N, E, J.head[0], b.turn * .42, b.nod, b.tilt * .7); put(I.head, N); point(N, K.muzzle, v); b.mx = v[0]; b.my = v[1]; b.mz = v[2];
  for (let i = 0; i < 2; i++) { child(E, N, J[i ? 'ear_r' : 'ear_l'][0], (i ? 1 : -1) * b.ears[i][0], 0, (i ? -1 : 1) * b.ears[i][1]); put(i ? I.ear_r : I.ear_l, E); }
  if (K.tail) { let from = H; for (let i = 0; i < 3; i++) { child(i & 1 ? E : N, from, K.tail[i], b.tail[i * 2], b.tail[i * 2 + 1], 0); from = i & 1 ? E : N; put(I['tail' + (i + 1)], from); } } else for (const n of ['tail1', 'tail2', 'tail3']) put(I[n], H);
  for (let n = 0; n < 4; n++) {
    const L = K.legs[n], f = b.feet[n], T = n < 2 ? C : H, p = L.p, l = b.limp; for (let i = 0; i < 3; i++) { X[i] = T[i * 4] / s; Y[i] = T[i * 4 + 1] / s; Z[i] = T[i * 4 + 2] / s; } point(T, L.hip, h0);
    // the foot: on the ground it is level with the ground, off it it goes with the body
    let fx = f.x, fy = f.y, fz = f.z; if (l > 0) { k1[0] = f.lx; k1[1] = f.ly; k1[2] = f.lz; point(T, k1, v); fx += (v[0] - fx) * l; fy += (v[1] - fy) * l; fz += (v[2] - fz) * l; }
    fw[0] = sin(f.yaw) * (1 - l) + Z[0] * l; fw[1] = Z[1] * l; fw[2] = cos(f.yaw) * (1 - l) + Z[2] * l; up[0] = Y[0] * l; up[1] = 1 - l + Y[1] * l; up[2] = Y[2] * l; { const m = hypot(...fw) || 1, d = (fw[0] * up[0] + fw[1] * up[1] + fw[2] * up[2]) / m; for (let i = 0; i < 3; i++) { fw[i] /= m; up[i] -= fw[i] * d; } const u = hypot(...up) || 1; for (let i = 0; i < 3; i++) up[i] /= u; }
    const cb = cos(f.bend), sb = sin(f.bend), sx = up[1] * fw[2] - up[2] * fw[1], sy = up[2] * fw[0] - up[0] * fw[2], sz = up[0] * fw[1] - up[1] * fw[0], t = L.toe; for (let i = 0; i < 3; i++) { const u = up[i], w = fw[i]; up[i] = u * cb + w * sb; fw[i] = w * cb - u * sb; }
    ank[0] = fx - (sx * t[0] + up[0] * t[1] + fw[0] * t[2]) * s; ank[1] = fy - (sy * t[0] + up[1] * t[1] + fw[1] * t[2]) * s; ank[2] = fz - (sz * t[0] + up[2] * t[1] + fw[2] * t[2]) * s;
    // how far the whole leg is swung forward or back, and how much it is drawn up
    const dx = ank[0] - h0[0], dy = ank[1] - h0[1], dz = ank[2] - h0[2], y = dx * Y[0] + dy * Y[1] + dz * Y[2], z = dx * Z[0] + dy * Z[1] + dz * Z[2], swing = max(-1.5, min(1.5, atan2(z, -y) - L.rest)), fold = max(0, 1 - hypot(y, z) / (L.reach * s));
    const arc = (q, w, o) => { const c = cos(w), e = sin(w), qy = q[1] * c + q[2] * e, qz = q[2] * c - q[1] * e; for (let i = 0; i < 3; i++) o[i] = (X[i] * q[0] + Y[i] * qy + Z[i] * qz) * s; };
    if (L.fore) { arc(L.first, (swing * .62 - fold * .55) * (1 - b.lie) + .5 * b.lie, a); for (let i = 0; i < 3; i++) a[i] += h0[i]; for (let i = 0; i < 3; i++) v[i] = Z[i] - Y[i] * .4 * b.lie; two(a, ank, p[1].long * s, p[2].long * s, v, k1); seg(p[0], h0, a, X, s, out); seg(p[1], a, k1, X, s, out); seg(p[2], k1, ank, X, s, out); }
    else { arc(L.last, swing * .72 + fold * 1.9, a); for (let i = 0; i < 3; i++) a[i] += ank[i]; two(h0, a, p[0].long * s, p[1].long * s, Z, k1); seg(p[0], h0, k1, X, s, out); seg(p[1], k1, a, X, s, out); seg(p[2], a, ank, X, s, out); }
    k1[0] = ank[0] + (sx * t[0] + up[0] * t[1] + fw[0] * t[2]) * s; k1[1] = ank[1] + (sy * t[0] + up[1] * t[1] + fw[1] * t[2]) * s; k1[2] = ank[2] + (sz * t[0] + up[2] * t[1] + fw[2] * t[2]) * s;
    { const m = M; for (let i = 0; i < 3; i++) { const sd = i === 0 ? sx : i === 1 ? sy : sz; m[i * 4] = sd * s; m[i * 4 + 1] = up[i] * s; m[i * 4 + 2] = fw[i] * s; } about(m, p[3].q, ank); put(p[3].i, m); }
  }
}
/** the joint between two pieces of a limb: it stands out towards w. If the end is out of reach the end stays and the start is let out a little. */
function two(A, C, L1, L2, w, o) {
  let dx = C[0] - A[0], dy = C[1] - A[1], dz = C[2] - A[2], d = hypot(dx, dy, dz) || 1e-4; const most = (L1 + L2) * .998; if (d > most) { const k = (d - most) / d; A[0] += dx * k; A[1] += dy * k; A[2] += dz * k; dx *= 1 - k; dy *= 1 - k; dz *= 1 - k; d = most; } const least = abs(L1 - L2) * 1.05 + 1e-4, D0 = max(d, least), q = (L1 * L1 - L2 * L2 + D0 * D0) / (2 * D0), h = sqrt(max(0, L1 * L1 - q * q)); dx /= d; dy /= d; dz /= d;
  const e = w[0] * dx + w[1] * dy + w[2] * dz; let bx = w[0] - dx * e, by = w[1] - dy * e, bz = w[2] - dz * e; const l = hypot(bx, by, bz) || 1; o[0] = A[0] + dx * q + bx / l * h; o[1] = A[1] + dy * q + by / l * h; o[2] = A[2] + dz * q + bz / l * h;
}
/** one piece of a limb from A to C, its side kept to the side of the body */
function seg(p, A, C, side, s, out) {
  let dx = C[0] - A[0], dy = C[1] - A[1], dz = C[2] - A[2]; const l = hypot(dx, dy, dz) || 1e-4; dx /= l; dy /= l; dz /= l; const e = side[0] * dx + side[1] * dy + side[2] * dz; let sx = side[0] - dx * e, sy = side[1] - dy * e, sz = side[2] - dz * e; const m = hypot(sx, sy, sz) || 1; sx /= m; sy /= m; sz /= m; const tx = dy * sz - dz * sy, ty = dz * sx - dx * sz, tz = dx * sy - dy * sx, long = max(.7, min(1.35, l / p.long)), i = p.i * 12, { d, s: u, t, q } = p;
  for (let c = 0; c < 3; c++) { out[i + c] = dx * d[c] * long + (sx * u[c] + tx * t[c]) * s; out[i + 4 + c] = dy * d[c] * long + (sy * u[c] + ty * t[c]) * s; out[i + 8 + c] = dz * d[c] * long + (sz * u[c] + tz * t[c]) * s; }
  for (let r = 0; r < 3; r++) out[i + r * 4 + 3] = A[r] - (out[i + r * 4] * q[0] + out[i + r * 4 + 1] * q[1] + out[i + r * 4 + 2] * q[2]);
}
