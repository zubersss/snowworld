// The skeleton of a bird. From a few plain numbers (where its middle is, how it is turned, how far its wings are open, where its feet stand) come the places of all its bones.
const { sin, cos, sqrt, min, max, abs, atan2 } = Math;
const make = () => new Float64Array(12);
/** turn: yaw about y, then pitch about the wing line (positive: bill down), then roll about the body (positive: left side up), then size */
const turned = (o, yaw, pitch, roll, x = 1, y = x, z = x) => {
  const a = sin(yaw), b = cos(yaw), c = sin(pitch), d = cos(pitch), e = sin(roll), f = cos(roll);
  o[0] = (b * f + a * c * e) * x; o[1] = (a * c * f - b * e) * y; o[2] = a * d * z; o[4] = d * e * x; o[5] = d * f * y; o[6] = -c * z; o[8] = (b * c * e - a * f) * x; o[9] = (a * e + b * c * f) * y; o[10] = b * d * z; o[3] = o[7] = o[11] = 0; return o;
};
/** o = a b */
const times = (o, a, b) => { for (let r = 0; r < 12; r += 4) { const x = a[r], y = a[r + 1], z = a[r + 2]; for (let c = 0; c < 4; c++) T[r + c] = x * b[c] + y * b[c + 4] + z * b[c + 8]; T[r + 3] += a[r + 3]; } o.set(T); return o; }, T = make();
/** turns about the point q instead of the middle, and then sits at p */
const about = (o, q, p) => { for (let r = 0, i = 0; r < 12; r += 4, i++) o[r + 3] = p[i] - (o[r] * q[0] + o[r + 1] * q[1] + o[r + 2] * q[2]); return o; };
const point = (m, q, o) => { const x = q[0], y = q[1], z = q[2]; o[0] = m[0] * x + m[1] * y + m[2] * z + m[3]; o[1] = m[4] * x + m[5] * y + m[6] * z + m[7]; o[2] = m[8] * x + m[9] * y + m[10] * z + m[11]; return o; };
const ZERO = [0, 0, 0], flip = q => [-q[0], q[1], q[2]];
export { make, turned, times, about, point };

/** what a bird of this kind measures, in the bones' own terms */
export function shapeOf(info, k) {
  const d = info.kinds[k], w = info.wings, mid = [0, 1, 2].map(i => (d.neck[i] + d.tail[i]) / 2), hip = d.hip, base = [d.ankle[0], 0, hip[2] + .0], up = [d.ankle[0] - base[0], d.ankle[1], d.ankle[2] - base[2]];
  return { ...d, mid, hips: [hip, flip(hip)], ankles: [d.ankle, flip(d.ankle)], bases: [base, flip(base)], shin: Math.hypot(d.ankle[0] - hip[0], d.ankle[1] - hip[1], d.ankle[2] - hip[2]), foot: Math.hypot(...up), shoulders: [d.shoulder, flip(d.shoulder)], wrist: [w.wrist, flip(w.wrist)], midJoint: [w.mid, flip(w.mid)], long: w.long };
}
const B = make(), W = make(), A = make(), C = make(), D = make(), p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0];
/** b: the bird. K: its shape (shapeOf). out: rows of the picture of bones. The bones come in the order of the file:
    body neck head jaw tail fold_l fold_r shank_l foot_l shank_r foot_r arm_l mid_l hand_l arm_r mid_r hand_r fan */
export function pose(b, K, k, out) {
  const s = b.size, put = (i, m) => { for (let j = 0; j < 12; j++) out[i * 12 + j] = m[j]; }, child = (m, parent, q, yaw, pitch, roll, x = 1, y = x, z = x) => times(m, parent, about(turned(D, yaw, pitch, roll, x, y, z), q, q)), fat = 1 + b.puff * .10;
  about(turned(B, b.yaw, b.pitch, b.roll, s * fat, s * (1 + b.puff * .05), s * fat), K.mid, [b.x, b.y, b.z]); put(0, B);
  // neck and head share the turning; a sunken neck brings the head down into the shoulders
  child(W, B, K.neck, b.neckYaw, b.neckPitch, b.neckRoll, 1, 1 - .20 * b.sunk, 1 - .10 * b.sunk); put(1, W); child(A, W, K.head, b.headYaw, b.headPitch, b.headRoll); put(2, A); if (K.jaw) { child(C, A, K.jaw, 0, b.jaw, 0); put(3, C); } else put(3, A);
  child(W, B, K.tail, b.tailYaw, b.tail, 0, 1 - .25 * b.open, 1, 1); put(4, W);
  // closed wings lie along the body; while the open ones are out they are drawn in under the feathers
  const o = b.open, shut = 1 - o; for (let i = 0; i < 2; i++) { const g = i ? -1 : 1; if (K.fold) child(W, B, K.shoulders[i], g * b.droop * .30, -b.droop * .22, g * (b.droop * .55), .60 + .40 * shut, .52 + .48 * shut, .40 + .60 * shut); else W.set(B); put(5 + i, W); }
  // legs: the shin reaches from the hip to the hock, the foot from the hock to where it stands, or hangs from the hock in the air
  for (let i = 0; i < 2; i++) {
    const g = i ? -1 : 1, f = b.feet[i], H = point(B, K.hips[i], p0), L1 = K.shin * s, L2 = K.foot * s, sy = sin(b.yaw), cy = cos(b.yaw); let hx, hy, hz, lean, fy = f.yaw;
    if (b.stands > .5) {
      const dx = f.x - H[0], dy = f.y - H[1], dz = f.z - H[2], d = max(1e-4, min(sqrt(dx * dx + dy * dy + dz * dz), (L1 + L2) * .999)), a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = sqrt(max(0, L1 * L1 - a * a)), ux = dx / d, uy = dy / d, uz = dz / d; let bx = -sy, by = 0, bz = -cy; const q = bx * ux + bz * uz; bx -= ux * q; by -= uy * q; bz -= uz * q; const l = sqrt(bx * bx + by * by + bz * bz) || 1;
      hx = H[0] + ux * a + bx / l * h; hy = H[1] + uy * a + by / l * h; hz = H[2] + uz * a + bz / l * h; const ax = hx - f.x, ay = hy - f.y, az = hz - f.z, along = ax * sin(fy) + az * cos(fy); lean = max(-.7, min(.7, atan2(along, max(ay, 1e-3)) - atan2(K.ankles[i][2] - K.bases[i][2], K.ankles[i][1]))); turned(C, fy, lean + (f.lift ?? 0), 0, s); about(C, K.bases[i], [f.x, f.y, f.z]); const n = point(C, K.ankles[i], p2); hx = n[0]; hy = n[1]; hz = n[2]; put(8 + i * 2, C);
    } else { // in the air: drawn up against the belly, or stretched out before landing
      const a = b.legs, th = (1.25 + max(0, .8 - K.pitch) * .9) * (1 - a) - .75 * a; child(W, B, K.hips[i], g * .12 * a, th, 0); const n = point(W, K.ankles[i], p2); hx = n[0]; hy = n[1]; hz = n[2]; turned(D, 0, .55 * (1 - a) - .55 * a, 0); times(C, W, about(D, K.ankles[i], K.ankles[i])); put(8 + i * 2, C);
    }
    // the shin: from hip to hock, whatever that takes
    const r = K.ankles[i], q = K.hips[i], u = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], vx = hx - H[0], vy = hy - H[1], vz = hz - H[2], along = vx * sy + vz * cy, th = atan2(along, -vy) - atan2(u[2], -u[1]), side = vx * cy - vz * sy, long = sqrt(vx * vx + vy * vy + vz * vz) / (L1 || 1); turned(W, b.yaw, -th, max(-.5, min(.5, side / L1 - u[0] / K.shin)), s, s * max(.6, min(1.7, long)), s); about(W, q, H); put(7 + i * 2, W);
  }
  // open wings
  const ws = k.wing * max(o, .02) / 1, body = K.pitch;
  for (let i = 0; i < 2; i++) {
    const g = i ? -1 : 1, up = b.flap + g * b.uneven; turned(D, 0, -body, 0); times(W, B, about(D, ZERO, K.shoulders[i])); times(A, W, turned(D, g * (b.sweep + (1 - o) * .9), b.twist, g * up, ws)); if (o < .02) turned(A, 0, 0, 0, 0); put(11 + i * 3, A);
    const out1 = -g * (b.spread * 1.13 - (1 - o) * .3), J = K.midJoint[i], R = K.wrist[i]; child(C, A, J, out1 * .5, 0, g * b.bend * .5); put(12 + i * 3, C); child(C, A, R, out1, b.twist * .4, g * b.bend); put(13 + i * 3, C);
  }
  if (k.fan) { turned(D, b.tailYaw, -body + b.tail * .7, 0, k.fan * max(.3, b.fan) * max(o, .02), k.fan * max(o, .02), k.fan * max(o, .02)); times(W, B, about(D, ZERO, K.tail)); if (o < .02) turned(W, 0, 0, 0, 0); } else turned(W, 0, 0, 0, 0); put(17, W);
}
