// From joint turns to a standing body: casting gestures over the walk, eyes and shoulders towards the aim, fingers, and feet planted on the real ground.
import { mul, rot, norm, blend, axis, between, wrap, smooth } from './quat.js';

export function createBody(bones, db, height) {
  const n = bones.length, name = bones.map(b => b.name), I = k => name.indexOf(k), par = Int32Array.from(bones, b => b.parent), at = Float32Array.from(bones.flatMap(b => b.at)), end = Float32Array.from(bones.flatMap(b => b.end));
  const L = new Float32Array(n * 4), W = new Float32Array(n * 4), P = new Float32Array(n * 3), M = new Float32Array(n * 12), t = new Float32Array(12), q = new Float32Array(16); for (let i = 0; i < n; i++) L[i * 4 + 3] = 1;
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, sub = (a, b) => [0, 1, 2].map(k => a[k] - b[k]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], A = i => bones[i].at;
  // fingers: how far each joint folds, and how far the fingers spread
  const HANDS = { rest: { curl: [.46, .62, .42], spread: -.10, thumb: [.22, .28, .22] }, open: { curl: [-.06, .02, .02], spread: .17, thumb: [-.30, -.08, 0] }, claw: { curl: [.10, .55, .40], spread: .13, thumb: [-.05, .25, .30] }, fist: { curl: [.75, .95, .60], spread: 0, thumb: [.35, .40, .30] } };
  const fingers = ['_l', '_r'].flatMap(s => { const palm = unit(cross(unit(sub(A(I('middle_01' + s)), A(I('hand' + s)))), unit(sub(A(I('index_01' + s)), A(I('pinky_01' + s))))).map(x => s === '_l' ? x : -x)); return ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f, k) => [1, 2, 3].map(j => { const i = I(`${f}_0${j}${s}`), d = unit(sub(bones[i].end, bones[i].at)); return { i, j: j - 1, thumb: f === 'thumb', fan: (2 - k) * (s === '_l' ? 1 : -1), hinge: unit(cross(d, palm)).map(x => -x), palm, more: 1 + (k - 2) * .12, s: s === '_l' ? 0 : 1 }; })); });
  const hands = [{ from: HANDS.rest, to: HANDS.rest, k: 1 }, { from: HANDS.rest, to: HANDS.rest, k: 1 }], now = [0, 1].map(() => ({ curl: [...HANDS.rest.curl], spread: 0, thumb: [...HANDS.rest.thumb] }));
  const legs = ['_l', '_r'].map(s => ({ a: I('thigh' + s), b: I('calf' + s), c: I('foot' + s), d: I('ball' + s), lock: null, off: [0, 0, 0], tilt: [0, 1, 0], y: 0 })), len = (a, b) => Math.hypot(...sub(A(a), A(b))), la = len(legs[0].a, legs[0].b), lb = len(legs[0].b, legs[0].c), ankle = A(legs[0].c)[1];
  const wrists = ['hand_l', 'hand_r'].map(I), spine = ['spine_01', 'spine_02', 'spine_03'].map(I), upper = name.map((k, i) => i < db.B && /clavicle|arm|hand/.test(k) ? 1 : /spine/.test(k) ? .7 : /neck|head/.test(k) ? .35 : 0), B = db.B, G = new Float32Array(B * 4); let sink = 0, twist = 0, lift = 0, first = true;
  const chain = from => { for (let i = from; i < n; i++) { const p = par[i]; if (p < 0) continue; mul(W, i * 4, W, p * 4, L, i * 4); rot(t, 0, W, p * 4, at[i * 3] - at[p * 3], at[i * 3 + 1] - at[p * 3 + 1], at[i * 3 + 2] - at[p * 3 + 2]); P[i * 3] = P[p * 3] + t[0]; P[i * 3 + 1] = P[p * 3 + 1] + t[1]; P[i * 3 + 2] = P[p * 3 + 2] + t[2]; } };
  const pre = (b, x, y, z, a) => { axis(q, 0, x, y, z, a); q.set(L.subarray(b * 4, b * 4 + 4), 4); mul(L, b * 4, q, 0, q, 4); };
  const push = (i, x, y, z, w) => { q[8] = x; q[9] = y; q[10] = z; q[11] = w; q.set(W.subarray(i * 4, i * 4 + 4), 12); mul(W, i * 4, q, 8, q, 12); };
  return {
    L, W, P, M, legs, HANDS, I, at, n, hold(which, pose) { for (const s of which) hands[s].to = HANDS[pose]; },
    reset() { first = true; for (const l of legs) { l.lock = null; l.off.fill(0); } },
    /** w: the walker. gesture: {frame, part, weight}. aim: {yaw, pitch, weight} in the world. steps: called when a foot comes down */
    update(dt, w, gesture, aim, steps) {
      const { s } = w; L.set(w.L); const hand = Math.min(1, dt * 14);
      for (const b of wrists) { const k = .55; for (let j = 0; j < 3; j++) L[b * 4 + j] *= 1 - k; L[b * 4 + 3] = L[b * 4 + 3] * (1 - k) + k; norm(L, b * 4); }      // a loose wrist, nearly in line with the arm
      if (gesture && gesture.weight > 0) { const f = gesture.frame, g = Math.min(db.end(f), f + 1); for (let b = 0; b < B; b++) { const k = upper[b] * gesture.weight; if (!k) continue; db.read(f, b, q, 0); db.read(g, b, q, 4); blend(q, 8, q, 0, q, 4, gesture.part); blend(L, b * 4, L, b * 4, q, 8, k); } }
      // turn the chest to the aim, and the head a little further
      const want = aim ? Math.max(-1.25, Math.min(1.25, wrap(aim.yaw - s.yaw))) * aim.weight : 0, up = aim ? Math.max(-.5, Math.min(.6, aim.pitch)) * aim.weight : 0, e = 1 - Math.exp(-dt * 9); twist += (want - twist) * e; lift += (up - lift) * e;
      for (const b of spine) { pre(b, 0, 1, 0, twist * .26); pre(b, 1, 0, 0, -lift * .22); } pre(I('head'), 0, 1, 0, twist * .18 + (aim?.look ?? 0) * .5); pre(I('neck_01'), 0, 1, 0, (aim?.look ?? 0) * .3);
      for (let k = 0; k < 2; k++) { const a = now[k], b = hands[k].to; for (let j = 0; j < 3; j++) { a.curl[j] += (b.curl[j] - a.curl[j]) * hand; a.thumb[j] += (b.thumb[j] - a.thumb[j]) * hand; } a.spread += (b.spread - a.spread) * hand; }
      for (const f of fingers) { const h = now[f.s], a = f.thumb ? h.thumb[f.j] : h.curl[f.j] * f.more; axis(L, f.i * 4, ...f.hinge, a); if (f.j === 0 && h.spread && !f.thumb) pre(f.i, ...f.palm, f.fan * h.spread * .62); }
      // the body stands on the ground at the root, facing the root's way
      axis(q, 0, 0, 1, 0, s.yaw); mul(W, 0, q, 0, L, 0); rot(t, 0, q, 0, w.hip[0], w.hip[1], w.hip[2]); const y0 = height(s.x, s.z); P[0] = s.x + t[0]; P[1] = y0 + t[1]; P[2] = s.z + t[2]; chain(1);
      // each foot: keep its place while it carries weight, follow the ground's height and lean
      let low = 0; legs.forEach((g, i) => {
        const c = g.c * 3, d = g.d * 3, on = (s.touch >> i & 1) === 1, bx = P[d], bz = P[d + 2];
        if (on && !g.lock) { g.lock = [bx + g.off[0], bz + g.off[2]]; if (!first) steps?.(i, g.lock[0], g.lock[1], s); } if (g.lock) { const ox = g.lock[0] - bx, oz = g.lock[1] - bz; if (!on || Math.hypot(ox, oz) > .24) g.lock = null; else { g.off[0] = ox; g.off[2] = oz; } } if (!g.lock) { const k = Math.exp(-dt * 11); g.off[0] *= k; g.off[2] *= k; }
        const ax = P[c] + g.off[0], az = P[c + 2] + g.off[2], tx = bx + g.off[0], tz = bz + g.off[2], ha = height(ax, az), hb = height(tx, tz), raise = Math.max(0, P[c + 1] - y0 - ankle); g.goal = [ax, ha * .5 + hb * .5 + (P[c + 1] - y0), az]; const near = smooth(.22, .02, raise), hx = height(tx + .12, tz) - height(tx - .12, tz), hz = height(tx, tz + .12) - height(tx, tz - .12), l = Math.hypot(hx, .24, hz); g.lean = [-hx / l * near, 1, -hz / l * near]; low = Math.min(low, g.goal[1] - P[c + 1]);
      });
      sink += ((first ? low : Math.max(-.45, low)) - sink) * (first ? 1 : 1 - Math.exp(-dt * 12)); P[1] += sink; chain(1); first = false;
      for (const g of legs) {
        const a = g.a * 3, b = g.b * 3, c = g.c * 3; let dx = g.goal[0] - P[a], dy = g.goal[1] - P[a + 1], dz = g.goal[2] - P[a + 2], l = Math.hypot(dx, dy, dz); const m = Math.min(l, (la + lb) * .998); dx /= l; dy /= l; dz /= l; let kx = P[b] - P[a], ky = P[b + 1] - P[a + 1], kz = P[b + 2] - P[a + 2], k = kx * dx + ky * dy + kz * dz; rot(t, 0, W, g.a * 4, 0, 0, .04); let sx = kx - dx * k + t[0], sy = ky - dy * k + t[1], sz = kz - dz * k + t[2]; k = sx * dx + sy * dy + sz * dz; sx -= dx * k; sy -= dy * k; sz -= dz * k; k = Math.hypot(sx, sy, sz) || 1; const x = (la * la + m * m - lb * lb) / (2 * m), h = Math.sqrt(Math.max(0, la * la - x * x)) / k, Kx = dx * x + sx * h, Ky = dy * x + sy * h, Kz = dz * x + sz * h;
        between(t, 0, kx / la, ky / la, kz / la, Kx / la, Ky / la, Kz / la); push(g.a, t[0], t[1], t[2], t[3]); rot(t, 4, W, g.b * 4, at[c] - at[b], at[c + 1] - at[b + 1], at[c + 2] - at[b + 2]); P[b] = P[a] + Kx; P[b + 1] = P[a + 1] + Ky; P[b + 2] = P[a + 2] + Kz; const ex = P[a] + dx * m - P[b], ey = P[a + 1] + dy * m - P[b + 1], ez = P[a + 2] + dz * m - P[b + 2], el = Math.hypot(ex, ey, ez); between(t, 0, t[4] / lb, t[5] / lb, t[6] / lb, ex / el, ey / el, ez / el); push(g.b, t[0], t[1], t[2], t[3]); P[c] = P[b] + ex; P[c + 1] = P[b + 1] + ey; P[c + 2] = P[b + 2] + ez;
        for (let j = 0; j < 3; j++) g.tilt[j] += (g.lean[j] - g.tilt[j]) * (1 - Math.exp(-dt * 16)); const tl = Math.hypot(...g.tilt); between(t, 0, 0, 1, 0, g.tilt[0] / tl, g.tilt[1] / tl, g.tilt[2] / tl); push(g.c, t[0], t[1], t[2], t[3]); const d = g.d; mul(W, d * 4, W, g.c * 4, L, d * 4); rot(t, 0, W, g.c * 4, at[d * 3] - at[c], at[d * 3 + 1] - at[c + 1], at[d * 3 + 2] - at[c + 2]); for (let j = 0; j < 3; j++) P[d * 3 + j] = P[c + j] + t[j];
      }
      this.matrices();
    },
    matrices() { for (let i = 0; i < n; i++) { const o = i * 4, x = W[o], y = W[o + 1], z = W[o + 2], w = W[o + 3], m = i * 12, a = at[i * 3], b = at[i * 3 + 1], c = at[i * 3 + 2]; M[m] = 1 - 2 * (y * y + z * z); M[m + 1] = 2 * (x * y - z * w); M[m + 2] = 2 * (x * z + y * w); M[m + 4] = 2 * (x * y + z * w); M[m + 5] = 1 - 2 * (x * x + z * z); M[m + 6] = 2 * (y * z - x * w); M[m + 8] = 2 * (x * z - y * w); M[m + 9] = 2 * (y * z + x * w); M[m + 10] = 1 - 2 * (x * x + y * y); for (let r = 0; r < 3; r++) M[m + r * 4 + 3] = P[i * 3 + r] - (M[m + r * 4] * a + M[m + r * 4 + 1] * b + M[m + r * 4 + 2] * c); } },
  };
}
