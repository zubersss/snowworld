// Small turn (quaternion) and vector helpers over flat arrays. x y z w.
import { len } from '../len.js';
export const mul = (o, oi, a, ai, b, bi) => {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
export const rot = (o, oi, q, qi, x, y, z) => {
  const a = q[qi], b = q[qi + 1], c = q[qi + 2], w = q[qi + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[oi] = x + w * tx + b * tz - c * ty; o[oi + 1] = y + w * ty + c * tx - a * tz; o[oi + 2] = z + w * tz + a * ty - b * tx;
};
export const norm = (q, i) => { const l = 1 / (len(q[i], q[i + 1], q[i + 2], q[i + 3]) || 1); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; };
/** o = a turned part of the way (t) to b, the short way round */
export const blend = (o, oi, a, ai, b, bi, t) => { const s = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3] < 0 ? -t : t, u = 1 - t; for (let k = 0; k < 4; k++) o[oi + k] = a[ai + k] * u + b[bi + k] * s; norm(o, oi); };
export const axis = (o, oi, x, y, z, a) => { const s = Math.sin(a / 2); o[oi] = x * s; o[oi + 1] = y * s; o[oi + 2] = z * s; o[oi + 3] = Math.cos(a / 2); };
/** shortest turn from direction a to direction b (both unit) */
export const between = (o, oi, ax, ay, az, bx, by, bz) => { o[oi] = ay * bz - az * by; o[oi + 1] = az * bx - ax * bz; o[oi + 2] = ax * by - ay * bx; o[oi + 3] = 1 + ax * bx + ay * by + az * bz; if (o[oi + 3] < 1e-6) { o[oi] = 1; o[oi + 3] = 0; } norm(o, oi); };
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
