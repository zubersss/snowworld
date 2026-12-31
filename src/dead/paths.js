// How a crowd finds its way to him: one map of the way for all of them, instead of one search for each. From where he stands the distance on foot spreads over the ground,
// round houses, cliffs and deep water, and whoever hunts him only looks which of the places beside it is nearer. The map is made anew when he has gone a few steps, a little in every picture.
const CELL = 2, N = 160, HALF = N * CELL / 2, FAR = 82, FEW = 700, STEEP = 2.4;
export function createPaths({ ground, solids }) {
  const H = new Float32Array(N * N), toll = new Float32Array(N * N), at = i => (i + .5) * CELL - HALF, cell = v => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = ground.height(at(i), at(j));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = at(i), z = at(j); let k = H[j * N + i] < -.8 ? 9 : H[j * N + i] < -.2 ? 1.6 : 0; for (const b of solids.boxes) { const u = x - b.x, v = z - b.z; if (Math.abs(u * b.c + v * b.s) < b.w + .5 && Math.abs(v * b.c - u * b.s) < b.d + .5) k = 99; } for (const o of solids.near(x, z)) if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + .7) ** 2) k += .8 + o.r; toll[j * N + i] = k; }
  let way = new Float32Array(N * N).fill(1e9), next = new Float32Array(N * N).fill(1e9), busy = false, ox = 1e9, oz = 1e9, nx = 0, nz = 0, age = 9; const EDGE = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  // a queue in rings of half a metre: fast, and exact enough
  const rings = Array.from({ length: Math.ceil((FAR + 40) * 2) + 2 }, () => []); let ring = 0;
  const begin = (x, z) => { next.fill(1e9); for (const r of rings) r.length = 0; ring = 0; nx = x; nz = z; const c = cell(z) * N + cell(x); next[c] = 0; rings[0].push(c); busy = true; };
  const spread = many => {
    while (many > 0) { while (ring < rings.length && !rings[ring].length) ring++; if (ring >= FAR * 2) { const t = way; way = next; next = t; ox = nx; oz = nz; busy = false; age = 0; return; } const c = rings[ring].pop(), v = next[c]; if (v < ring * .5 - .001) continue; many--; const i = c % N, j = (c - i) / N;
      for (const [a, b, l] of EDGE) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= N || J >= N) continue; const n = J * N + I; if (toll[n] > 50) continue; const d = l * CELL, up = (H[c] - H[n]) / d; if (up > STEEP) continue; const w = v + d * (1 + toll[n] * .5 + (up > .45 ? (up - .45) * 5 : 0)); if (w < next[n] - .01) { next[n] = w; rings[Math.min(rings.length - 1, Math.floor(w * 2))].push(n); } } }
  };
  return {
    /** every picture */
    step(dt, x, z) { age += dt; if (busy) return spread(FEW); const d = Math.abs(x - ox) + Math.abs(z - oz); if ((d > 2.2 && age > .25) || (d > .6 && age > 2)) begin(x, z); },
    /** all at once (tests, a new run) */
    now(x, z) { begin(x, z); while (busy) spread(1e6); },
    /** metres on foot from x, z to him */
    far: (x, z) => way[cell(z) * N + cell(x)],
    /** where to go next from x, z; false if there is no way */
    next(x, z, out) { const i = cell(x), j = cell(z), v = way[j * N + i]; let best = v, I = i, J = j; if (v > 1e8) return false; for (let k = 0; k < 2; k++) { let bi = I, bj = J; for (const [a, b] of EDGE) { const p = I + a, q = J + b; if (p < 0 || q < 0 || p >= N || q >= N) continue; const w = way[q * N + p], up = (H[q * N + p] - H[J * N + I]) / CELL; if (w < best && up < STEEP * 1.41) { best = w; bi = p; bj = q; } } if (bi === I && bj === J) break; I = bi; J = bj; } if (I === i && J === j) return false; out[0] = at(I); out[1] = at(J); return true; },
  };
}
