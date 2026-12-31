// What he cannot walk through: trunks, stones, stumps, the carved post and the houses, measured from the models themselves.
import { len } from '../len.js';
export function createSolids(things, ground) {
  const S = things.spots, cells = new Map(), key = (x, z) => (Math.floor(x / 4) + 500) * 1000 + Math.floor(z / 4) + 500, add = o => { const e = Math.max(o.r, o.wide ?? 0) + .5; for (let i = Math.floor((o.x - e) / 4); i <= Math.floor((o.x + e) / 4); i++) for (let j = Math.floor((o.z - e) / 4); j <= Math.floor((o.z + e) / 4); j++) { const k = (i + 500) * 1000 + j + 500; (cells.get(k) ?? cells.set(k, []).get(k)).push(o); } };
  /** the stems of a tree at rising heights, as [x, z, radius, from, to]: a leaning or forked trunk is not one post */
  const stemsOf = (g, f, sink) => {
    const out = []; for (let lo = .9; lo < 3.7; lo += .7) {
      const P = []; for (let i = 0; i < g.count; i++) { const y = g.getY(i) * f.w + f.y - sink; if (y > lo - .1 && y < lo + .8) P.push([g.getX(i) * f.w + f.x, g.getZ(i) * f.w + f.z]); } const left = new Set(P.keys());
      while (left.size) { const first = left.values().next().value, group = [first]; left.delete(first); for (let n = 0; n < group.length; n++) for (const j of left) if (len(P[j][0] - P[group[n]][0], P[j][1] - P[group[n]][1]) < .20) { group.push(j); left.delete(j); }
        if (group.length < 6) continue; let x = 0, z = 0; for (const i of group) { x += P[i][0]; z += P[i][1]; } x /= group.length; z /= group.length; const d = group.map(i => len(P[i][0] - x, P[i][1] - z)).sort((a, b) => a - b), r = d[Math.floor(d.length * .6)]; if (r > .07 && r < .9) out.push([x, z, r, lo, lo + .7]); }
    } return out;
  };
  for (const L of things.lists) {
    const { kind, k } = L, tree = k.parts.length > 1 && k.file !== 'bush'; if (!tree && !/^(rock|stump|idol|root)/.test(kind)) continue;
    const m = L.level[1].meshes[0], g = m.geometry.attributes.position, f = m.userData.fit, X = [], lo = tree ? .5 : .25, hi = tree ? 1.7 : 1.1; for (let i = 0; i < g.count; i++) { const y = g.getY(i) * f.w + f.y - k.sink; if (y > lo && y < hi) X.push([g.getX(i) * f.w + f.x, g.getZ(i) * f.w + f.z]); } if (X.length < 3) continue;
    const mid = a => [...a].sort((p, q) => p - q)[a.length >> 1], cx = mid(X.map(p => p[0])), cz = mid(X.map(p => p[1])), d = X.map(p => len(p[0] - cx, p[1] - cz)).sort((p, q) => p - q), r = tree ? d[d.length >> 1] : d[Math.floor(d.length * .8)], top = tree ? 6 : k.h * .9, stems = tree && !/^fir/.test(kind) ? stemsOf(g, f, k.sink) : null;
    for (let i = L.from; i < L.from + L.n; i++) { const j = i * 6, s = S[j + 4], a = S[j + 3], c = Math.cos(a), n = Math.sin(a); if (r * s < .06) continue; add({ i, bole: Math.max(r * s, /^fir/.test(kind) ? 1.2 * s : 0), x: S[j] + (cx * c + cz * n) * s, z: S[j + 2] + (cz * c - cx * n) * s, r: Math.max(r * s, /^fir/.test(kind) ? 1.9 * s : 0), top: S[j + 1] + top * s, ...(stems?.length ? { wide: Math.max(...stems.map(q => len(q[0] - cx, q[1] - cz) + q[2])) * s, stems: stems.map(q => [S[j] + (q[0] * c + q[1] * n) * s, S[j + 2] + (q[1] * c - q[0] * n) * s, q[2] * s, S[j + 1] + q[3] * s, S[j + 1] + q[4] * s]) } : null) }); }
  }
  const own = new Map(), rest = new Map(); for (const list of cells.values()) for (const o of list) if (/^rock/.test(things.lists.find(L => o.i >= L.from && o.i < L.from + L.n)?.kind)) { if (!own.has(o.i)) own.set(o.i, { ...o, x: o.x, z: o.z, home: things.homeOf(o.i) }); }
  const drop = i => { for (const list of cells.values()) { const k = list.findIndex(o => o.i === i); if (k >= 0) list.splice(k, 1); } };
  const boxes = things.place.houses.map(h => ({ x: h.at[0], z: h.at[1], c: Math.cos(h.turn * Math.PI / 180), s: Math.sin(h.turn * Math.PI / 180), w: h.size[0] / 2 + .2, d: h.size[1] / 2 + .2, top: h.y + 6 }));
  const near = (x, z) => cells.get(key(x, z)) ?? [], BODY = .30, WET = -.78;
  const free = (x, z) => { for (const o of near(x, z)) if (len(x - o.x, z - o.z) < o.r + BODY) return false; for (const b of boxes) { const u = x - b.x, v = z - b.z; if (Math.abs(u * b.c + v * b.s) < b.w + BODY && Math.abs(v * b.c - u * b.s) < b.d + BODY) return false; } return ground.height(x, z) > WET && Math.abs(x) < 160 && Math.abs(z) < 160; };
  return {
    free, near, boxes,
    /** something stands here for a while: ice, a thicket. o: x, z, r, top, kind */
    stand(o) { add(o); }, gone(o) { for (const list of cells.values()) { const k = list.indexOf(o); if (k >= 0) list.splice(k, 1); } },
    /** How far from x, z in direction dx, dz the first house wall stands, for a look that is at height(d) there; Infinity if none. */
    house(x, z, dx, dz, height) {
      let best = Infinity; for (const b of boxes) { const u = x - b.x, v = z - b.z, p = u * b.c + v * b.s, q = v * b.c - u * b.s, e = dx * b.c + dz * b.s, f = dz * b.c - dx * b.s; let t0 = 0, t1 = 1e9; for (const [o, k, w] of [[p, e, b.w], [q, f, b.d]]) { if (Math.abs(k) < 1e-6) { if (Math.abs(o) > w) t1 = -1; continue; } const i = (-w * Math.sign(k) - o) / k, j = (w * Math.sign(k) - o) / k; t0 = Math.max(t0, i); t1 = Math.min(t1, j); } if (t1 > t0 && t0 > 0 && t0 < best && height(t0) < b.top - 2) best = t0; }
      return best;
    },
    /** whatever he cannot walk through at i is taken away (a trunk, a stone), and given back to be set down elsewhere: from, to are [x, y, z, turn, size] */
    pull(i) { const L = new Set(); for (const list of cells.values()) for (let k = list.length - 1; k >= 0; k--) if (list[k].i === i) { L.add(list[k]); list.splice(k, 1); } return [...L]; },
    plant(L, a, b) { const d = b[3] - a[3], c = Math.cos(d), n = Math.sin(d), k = b[4] / a[4], X = (x, z) => b[0] + ((x - a[0]) * c + (z - a[2]) * n) * k, Z = (x, z) => b[2] + ((z - a[2]) * c - (x - a[0]) * n) * k, Y = y => b[1] + (y - a[1]) * k; for (const o of L) add({ ...o, x: X(o.x, o.z), z: Z(o.x, o.z), r: o.r * k, top: Y(o.top), ...(o.stems ? { stems: o.stems.map(q => [X(q[0], q[1]), Z(q[0], q[1]), q[2] * k, Y(q[3]), Y(q[4])]) } : null) }); },
    /** a stone is taken from its place; laid down in another; and all of them put back */
    lift(i) { if (own.has(i)) { drop(i); rest.set(i, true); } }, lay(i) { const o = own.get(i); if (!o) return; const j = i * 6, d = S[j + 3] - o.home[3], c = Math.cos(d), n = Math.sin(d), X = o.x - o.home[0], Z = o.z - o.home[2]; add({ ...o, x: S[j] + X * c + Z * n, z: S[j + 2] + Z * c - X * n, top: S[j + 1] + o.top - o.home[1] }); }, mend() { for (const i of rest.keys()) { drop(i); add({ ...own.get(i) }); } rest.clear(); },
    /** Where a step from x0, z0 to x, z really ends: he slides along what is in the way, and steep ground slows and stops him. */
    block(x0, z0, x, z, least = 0) { // least: how much of a step is left on the steepest ground (the dead go up it on their hands)
      for (let n = 0; n < 3; n++) for (const o of near(x, z)) { const dx = x - o.x, dz = z - o.z, d = len(dx, dz) || 1e-3, r = o.r + BODY; if (d < r) { x = o.x + dx / d * r; z = o.z + dz / d * r; } }
      for (const b of boxes) { const u = x - b.x, v = z - b.z, p = u * b.c + v * b.s, q = v * b.c - u * b.s, ex = b.w + BODY - Math.abs(p), ez = b.d + BODY - Math.abs(q); if (ex > 0 && ez > 0) { const P = ex < ez ? Math.sign(p) * (b.w + BODY) : p, Q = ex < ez ? q : Math.sign(q) * (b.d + BODY); x = b.x + P * b.c - Q * b.s; z = b.z + P * b.s + Q * b.c; } }
      const h0 = ground.height(x0, z0), h = ground.height(x, z), d = len(x - x0, z - z0); if (d > 1e-5) { const up = (h - h0) / d, k = up > .55 ? Math.max(least, 1 - (up - .55) * 2.2) : 1; if (Math.abs(x) > 160 || Math.abs(z) > 160) return [x0, z0]; if (k < 1) { x = x0 + (x - x0) * k; z = z0 + (z - z0) * k; } } return [x, z];
    },
    /** How far a line can run from a to b before something stands in it (0..1). */
    clear(ax, ay, az, bx, by, bz) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, A = dx * dx + dz * dz || 1e-6, seen = new Set(); let best = 1;
      for (let i = 1; i <= 14; i++) {
        const t = i / 14, x = ax + dx * t, y = ay + dy * t, z = az + dz * t; if (t < best && y < ground.height(x, z) + .28) best = (i - 1) / 14;
        for (const o of near(x, z)) { if (seen.has(o)) continue; seen.add(o); if (o.stems) { for (const q of o.stems) { const ox = ax - q[0], oz = az - q[1], r = q[2] + .22, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r, D = B * B - A * C; if (C <= 0 || D <= 0 || B >= 0) continue; const e = (-B - Math.sqrt(D)) / A, h = ay + dy * e; if (e < best && h > q[3] - .12 && h < q[4] + .12) best = e; } } const ox = ax - o.x, oz = az - o.z, r = o.r + .24, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r, q = B * B - A * C; if (C <= 0 || q <= 0 || B >= 0) continue; const e = (-B - Math.sqrt(q)) / A; if (e < best && ay + dy * e < o.top) best = e; }
        for (const b of boxes) { const u = x - b.x, v = z - b.z; if (t < best && y < b.top && Math.abs(u * b.c + v * b.s) < b.w && Math.abs(v * b.c - u * b.s) < b.d) best = (i - 1) / 14; }
      }
      return Math.max(.2, best);
    },
  };
}
