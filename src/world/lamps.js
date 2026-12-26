// Lights that stand in the world: windows, lanterns, fires, and whatever he makes burn or shine. They light every surface and everything that drifts, they throw
// the shadows of trunks, houses and bodies, and they glow in the mist. The shadows are one line per light: how far it sees in each direction round about.
import { len } from '../len.js';
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, int, ivec2, clamp, texture, mix, max, min, dot, sqrt, atan, normalize, smoothstep, select, exp, tan, uint, countTrailingZeros, If, Loop, Break } from 'three/tsl';
import { uniform, uniformArray } from '../shared.js';

export const LAMPS = 12; const BINS = 512, TAU = Math.PI * 2, H = THREE.DataUtils.toHalfFloat, FAR = H(500);
export function createLamps(gpu) {
  const four = () => uniformArray(Array.from({ length: LAMPS }, () => new THREE.Vector4()), 'vec4'), pos = four(), col = four(), aim = four(), count = uniform(0);      // pos: where, reach. col: colour, size. aim: the way it faces and how narrow (0 = all round)
  const data = new Uint16Array(BINS * LAMPS * 2).fill(FAR), tex = new THREE.DataTexture(data, BINS, LAMPS, THREE.RGFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; const seen = texture(tex);
  // which lights reach which part of the valley: one number for each cell of four metres, a bit for each light. So a point asks only those that can shine on it, and most of the snow asks none
  const CELL = 4, SIDE = 96, bits = new Uint32Array(SIDE * SIDE), was = new Uint32Array(SIDE * SIDE), map = new THREE.DataTexture(bits, SIDE, SIDE, THREE.RedIntegerFormat, THREE.UnsignedIntType); map.minFilter = map.magFilter = THREE.NearestFilter; map.needsUpdate = true; const reach = texture(map);
  const each = (p, f) => { const left = uint(reach.load(ivec2(clamp(p.xz.div(CELL).add(SIDE / 2).floor(), vec2(0), vec2(SIDE - 1)))).r).toVar(); Loop(left.greaterThan(uint(0)), () => { const i = int(countTrailingZeros(left)).toVar(); left.assign(left.bitAnd(left.sub(uint(1)))); f(i); }); };
  function spread(L, n) { // the map drawn anew; sent only when it is another one
    bits.fill(0); for (let i = 0; i < n; i++) { const o = L[i][0], R = o.reach + .3, x0 = Math.max(0, Math.floor((o.x - R) / CELL + SIDE / 2)), x1 = Math.min(SIDE - 1, Math.floor((o.x + R) / CELL + SIDE / 2)), z0 = Math.max(0, Math.floor((o.z - R) / CELL + SIDE / 2)), z1 = Math.min(SIDE - 1, Math.floor((o.z + R) / CELL + SIDE / 2));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const dx = Math.max(0, (x - SIDE / 2) * CELL - o.x, o.x - (x + 1 - SIDE / 2) * CELL), dz = Math.max(0, (z - SIDE / 2) * CELL - o.z, o.z - (z + 1 - SIDE / 2) * CELL); if (dx * dx + dz * dz < R * R) bits[z * SIDE + x] |= 1 << i; } }
    for (let i = 0; i < bits.length; i++) if (bits[i] !== was[i]) { was.set(bits); map.needsUpdate = true; break; }
  }
  /** 0 where something stands between light i and the point p. j: which way inside the soft edge to look, -.5 to .5 */
  const open = (i, a, p) => { const d = p.xz.sub(a.xz), l = d.length().max(.01), b = atan(d.y, d.x).div(TAU).add(1).mul(BINS), t = seen.load(ivec2(int(b.floor()).mod(int(BINS)), i)).rg, y = a.y.add(p.y.sub(a.y).mul(t.x.div(l))); return select(l.greaterThan(t.x.add(.06)).and(y.lessThan(t.y)), float(0), float(1)); };
  /** The same for surfaces, with a soft edge as wide as the light is large: four looks at fixed directions, whose shares slide from one to the next as p moves on. No grain, no steps.
      slant: how aslant the light meets an upright face; looking to the side of p, that same face comes nearer */
  const eased = (i, a, p, size, slant) => {
    const d = p.xz.sub(a.xz).toVar(), l = d.length().max(.01).toVar(), wide = size.mul(9).add(.8).toVar(), b = atan(d.y, d.x).div(TAU).add(1).mul(BINS).toVar(), g = b.div(wide).toVar(), g0 = g.floor().toVar(), f = g.sub(g0).toVar(), sum = float(0).toVar();
    for (const [o, k] of [[-1, f.oneMinus()], [0, float(1)], [1, float(1)], [2, f]]) { const at = g0.add(o).mul(wide).toVar(), t = seen.load(ivec2(int(at.round()).mod(int(BINS)), i)).rg.toVar(), y = a.y.add(p.y.sub(a.y).mul(t.x.div(l))), slack = at.sub(b).abs().add(1).mul(TAU / BINS).mul(l).mul(slant).min(1.4).add(.06); sum.addAssign(max(smoothstep(.12, 0, l.sub(t.x.add(slack))), smoothstep(-.03, .03, y.sub(t.y))).mul(k)); } return sum.div(3); };
  const fall = (a, l2, size) => { const k = l2.div(a.w.mul(a.w)), w = float(1).sub(k.mul(k)).max(0); return w.mul(w).div(l2.add(size.mul(size)).add(.05)); };
  const faces = (i, L) => { const f = aim.element(i); return select(f.w.greaterThan(0), smoothstep(f.w.mul(-.35), f.w, dot(L.negate(), f.xyz)), float(1)); };
  /** What the lamps add to a surface. thin: light that comes through it (leaves, cloth). */
  const on = ({ p, n, v, albedo, rough = float(.8), spec = float(.04), thin = null, ao = float(1) }) => {
    const sum = vec3(0).toVar(); If(count.greaterThan(.5), () => { each(p, i => {
      const a = pos.element(i), d = a.xyz.sub(p).toVar(), l2 = dot(d, d).toVar();
      If(l2.lessThan(a.w.mul(a.w)), () => {
        const c = col.element(i), L = d.div(sqrt(l2)).toVar(), nl = dot(n, L).toVar(), f = fall(a, l2, c.w).mul(faces(i, L)).toVar(), g = n.x.mul(d.z).sub(n.z.mul(d.x)).abs().div(n.x.mul(d.x).add(n.z.mul(d.z)).max(sqrt(l2).mul(.10))).toVar(), s = eased(i, a, p, c.w, g).toVar();
        const h = normalize(L.add(v)), nh = max(dot(n, h), 0), a2 = rough.mul(rough).max(.03), k = nh.mul(nh).mul(a2.mul(a2).sub(1)).add(1), D = a2.mul(a2).div(k.mul(k)); let hit = albedo.mul(max(nl.mul(.86).add(.14), 0)).add(D.mul(spec).mul(max(nl, 0)).mul(.35).min(2.5)); if (thin) hit = hit.add(albedo.mul(thin).mul(max(nl.negate(), 0).mul(.7).add(.12)));
        sum.addAssign(c.rgb.mul(f).mul(hit.mul(s).add(albedo.mul(s.mul(.6).add(.4)).mul(.16)).mul(ao)));       // the last part is what the lit snow all round throws back
      }); }); }); return sum;
  };
  /** The lamps on something that hangs in the air (flakes, mist, smoke): no direction. */
  const around = p => { const sum = vec3(0).toVar(); If(count.greaterThan(.5), () => { each(p, i => { const a = pos.element(i), d = a.xyz.sub(p).toVar(), l2 = dot(d, d).toVar(); If(l2.lessThan(a.w.mul(a.w)), () => { const c = col.element(i); sum.addAssign(c.rgb.mul(fall(a, l2, c.w.add(.25))).mul(faces(i, d.div(sqrt(l2)))).mul(open(i, a, p))); }); }); }); return sum; };
  /** Their glow in the mist along a line of sight: from eye along dir for l metres; thick(p) is how much mist lies at a point. */
  const glow = (eye, dir, l, q, thick) => { const sum = vec3(0).toVar(); If(count.greaterThan(.5), () => { Loop({ start: int(0), end: int(LAMPS), type: 'int', condition: '<' }, ({ i }) => {
    If(float(i).greaterThanEqual(count), () => { Break(); }); const a = pos.element(i), c = col.element(i), e = a.xyz.sub(eye).toVar(), t0 = dot(e, dir).toVar(), h2 = dot(e, e).sub(t0.mul(t0)).max(0).toVar(), R = a.w.mul(1.25);
    If(h2.lessThan(R.mul(R)).and(t0.greaterThan(R.negate())), () => {
      const h = sqrt(h2.add(c.w.mul(c.w).mul(.5)).add(.02)).toVar(), A = atan(t0.negate().div(h)).toVar(), B = atan(l.sub(t0).div(h)).toVar(), lit = float(0).toVar();      // looks are spread evenly over the angle the light sees the line under
      for (const o of [0, .5]) { const x = t0.add(h.mul(tan(mix(A, B, q.mul(.5).add(o))))).clamp(0, l), at = eye.add(dir.mul(x)).toVar(), d = a.xyz.sub(at), r2 = dot(d, d), k = float(1).sub(r2.div(R.mul(R))).max(0); lit.addAssign(open(i, a, at).mul(thick(at)).mul(k).mul(faces(i, d.div(sqrt(r2).max(.01))))); }
      sum.addAssign(c.rgb.mul(lit.mul(.5)).mul(B.sub(A).max(0)).div(h)); }); }); }); return sum; };

  // --- which ones burn now ---------------------------------------------------------------------------------------
  const fixed = [], live = new Set(), rows = new Float64Array(LAMPS); let t = 0, revision = 0;
  const S = { u: { pos, col, aim, count }, on, around, glow, fixed, live, level: 0, solids: null, bodies: [], used: 0,
    /** A light that stays where it is. o: x, y, z, r, g, b, reach, size, aim: [x, y, z, narrow], restless (0 steady, 1 a fire) */
    fix(o) { fixed.push({ size: .1, restless: .1, k: 1, seed: fixed.length * 2.4, ...o }); return fixed[fixed.length - 1]; },
    /** One that he or something else makes; change its x, y, z, k as it goes, and call put out() at its end. */
    lit(o) { const l = { size: .15, restless: .3, k: 1, always: true, seed: Math.random() * 99, ...o }; l.out = () => live.delete(l); live.add(l); return l; },
    update(dt, eye, night) {
      t += dt; const want = Math.max(0, Math.min(1, (night - .12) / .3)); S.level = want * want * (3 - 2 * want); const L = [];
      for (const o of fixed) { const k = o.k * (o.always ? 1 : S.level); if (k < .01) continue; const d = len(o.x - eye.x, o.y - eye.y, o.z - eye.z); if (d > 240) continue; L.push([o, k * Math.min(1, (240 - d) / 40), (o.r + o.g + o.b) * o.reach * k / (16 + d * d)]); }
      for (const o of live) if (o.k > .005) { const d = len(o.x - eye.x, o.y - eye.y, o.z - eye.z); L.push([o, o.k, (o.r + o.g + o.b) * o.reach * o.k * 3 / (16 + d * d)]); }
      L.sort((a, b) => b[2] - a[2]); const cut = L[LAMPS]?.[2] ?? 0, n = Math.min(L.length, LAMPS); let fresh = false;
      for (let i = 0; i < n; i++) { const [o, k, s] = L[i], w = o.seed, f = o.restless, q = k * Math.min(1, cut ? (s - cut) / cut * 2.5 : 1) * (1 + f * (.16 * Math.sin(t * 11.3 + w) + .12 * Math.sin(t * 17.9 + w * 1.7) + .10 * Math.sin(t * 29 + w * 2.3) - .06)), j = f * .05, X = o.x + j * Math.sin(t * 7.1 + w), Y = o.y + j * Math.sin(t * 9.3 + w * 2), Z = o.z + j * Math.cos(t * 8.2 + w); pos.array[i].set(X, Y, Z, o.reach); col.array[i].set(o.r * q, o.g * q, o.b * q, o.size); if (o.aim) aim.array[i].set(...o.aim); else aim.array[i].w = 0; if (look(o, i, X, Y, Z)) fresh = true; }
      S.used = count.value = n; spread(L, n); if (fresh) tex.needsUpdate = true;
    } };
  const near = new Float32Array(BINS), high = new Float32Array(BINS);
  const mark = (a0, a1, d, top, y) => { if (top < y - 1.4) return; let i = Math.ceil(a0 / TAU * BINS - .5), j = Math.floor(a1 / TAU * BINS - .5); if (j - i > BINS) return; for (; i <= j; i++) { const q = ((i % BINS) + BINS) % BINS; if (d < near[q]) { near[q] = d; high[q] = top; } } };
  const round = (x, z, r, top, X, Y, Z) => { const dx = x - X, dz = z - Z, d = len(dx, dz); if (d < r * 1.05 + .02) return; const a = Math.atan2(dz, dx), w = Math.asin(Math.min(1, r / d)); mark(a - w, a + w, d, top, Y); };
  function still(o, X, Y, Z) { // trunks, stones and walls
    near.fill(500); high.fill(500); const s = S.solids; if (!s) return; const R = o.reach, done = new Set(); for (let x = X - R; x <= X + R + 4; x += 4) for (let z = Z - R; z <= Z + R + 4; z += 4) for (const q of s.near(x, z)) if (!done.has(q)) { done.add(q); if (len(q.x - X, q.z - Z) < R + q.r) round(q.x, q.z, q.bole ?? q.r, q.top, X, Y, Z); }
    for (const b of s.boxes) { const u = X - b.x, v = Z - b.z; if (len(u, v) > R + 12) continue; const p = u * b.c + v * b.s, q = v * b.c - u * b.s, w = b.w - .35, e = b.d - .35; if (Math.abs(p) < w && Math.abs(q) < e) continue;
      for (let i = 0; i < BINS; i++) { const a = (i + .5) / BINS * TAU, ca = Math.cos(a), sa = Math.sin(a), dp = ca * b.c + sa * b.s, dq = sa * b.c - ca * b.s; let t0 = 0, t1 = R + 14; for (const [x, d, m] of [[p, dp, w], [q, dq, e]]) { if (Math.abs(d) < 1e-5) { if (Math.abs(x) > m) t1 = -1; continue; } const A = (-m - x) / d, B = (m - x) / d; t0 = Math.max(t0, Math.min(A, B)); t1 = Math.min(t1, Math.max(A, B)); } if (t1 > t0 && t0 < near[i]) { near[i] = t0 + .3; high[i] = b.top; } } }
  }
  function look(o, row, X, Y, Z) {
    const base = row * BINS * 2;
    let c = o.wall;
    if (!c || len(c.x - X, c.y - Y, c.z - Z) > (o.stride ?? (o.always ? .12 : .4))) {
      still(o, X, Y, Z);
      c = o.wall ??= { near: new Float32Array(BINS), high: new Float32Array(BINS) };
      c.near.set(near); c.high.set(high); c.x = X; c.y = Y; c.z = Z; c.revision = ++revision;
    }
    // Reuse a packed row only for the same wall sample with no moving
    // shadows. A change of lamp order invalidates it just like a new sample.
    let moving = false;
    for (const b of S.bodies) if (len(b.x - X, b.z - Z) < o.reach + 1 && b !== o.owner) {
      if (!moving) { near.set(c.near); high.set(c.high); moving = true; }
      round(b.x, b.z, b.r, b.top, X, Y, Z);
    }
    if (!moving && rows[row] === c.revision) return false;
    rows[row] = moving ? 0 : c.revision;
    const distance = moving ? near : c.near, top = moving ? high : c.high;
    let changed = false;
    for (let i = 0; i < BINS; i++) {
      const n = distance[i], a = n > 400 ? FAR : H(n), b = n > 400 ? FAR : H(top[i]), j = base + i * 2;
      if (a !== data[j] || b !== data[j + 1]) { data[j] = a; data[j + 1] = b; changed = true; }
    }
    return changed;
  }
  return S;
}
