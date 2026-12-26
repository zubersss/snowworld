"""The woods all round the valley. The planting tool looks only where the first painting looked, east from the overlook; here every other hillside gets its trees:
single ones close to the edge of the valley, groves further out. Adds to place.bin / place.json what stands beyond the valley and moves nothing that is there. Safe to run again.
Run: python -I tools/horizon.py   (after layout.py and river.py)"""
import json, os
import numpy as np
T = os.path.dirname(os.path.abspath(__file__)); src = open(T + '/layout.py').read(); head = src.split('\nseed(0); near = ')[0]; assert len(head) < len(src); __file__ = T + '/layout.py'; exec(head)          # the same ground, slopes, woods and measures as the planting tool
O = ROOT + '/public/assets/scene/'; P = json.load(open(O + 'place.json')); Q = np.fromfile(O + 'place.bin', '<f4').reshape(-1, 6); mine = P.get('horizon', {}); old = {k: Q[a:a + n - mine.get(k, 0)] for k, (a, n) in P['items'].items()}
rs = np.random.default_rng(78); beyond = lambda x, z: np.maximum(np.abs(x), np.abs(z)) - 176; b_ = bearing; NEAR, FAR = 150, 3200
def spread(n, area, cell, rule, big):          # like scatter, for wide spacings
    x0, z0, x1, z1 = area; p = np.c_[rs.uniform(x0, x1, n), rs.uniform(z0, z1, n)]; p = p[rs.random(n) < rule(p[:, 0], p[:, 1])]; gap = cell(p[:, 0], p[:, 1]); grid, got = {}, []
    for (x, z), d in zip(p, gap):
        i, j = int(x // big), int(z // big)
        if any((q[0] - x) ** 2 + (q[1] - z) ** 2 < d * d for a in (i - 1, i, i + 1) for c in (j - 1, j, j + 1) for q in grid.get((a, c), ())): continue
        grid.setdefault((i, j), []).append((x, z)); got.append((x, z))
    return np.array(got)
thick = lambda x, z: np.clip(np.maximum(hillwood(x, z), woodland(x, z) * np.clip(1 - beyond(x, z) / 200, 0, 1)) * 1.1, 0, 1) * (H(x, z) > .8)
others = np.concatenate([old[k][:, [0, 2]] for k in names])
t = spread(60000, (-340, -340, 340, 340), lambda x, z: np.interp(beyond(x, z), [0, NEAR], [7.0, 11.0]), lambda x, z: thick(x, z) * (beyond(x, z) > 0) * (beyond(x, z) < NEAR) * ((b_(x, z) < 50) | (b_(x, z) > 150)), 12)
from scipy.spatial import cKDTree
t = t[cKDTree(others).query(t)[0] > 5]; trees = dress(t, (.75, 1.2), mix=(.03, .32, .16, .28, .21), free=True, tone=.45); add = {n: trees[trees[:, 6] == i][:, :6] for i, n in enumerate(names)}
# the hill below the overlook, seen from the village: frosted trees stand on it, none so tall that it would show in the view from the top, none reaching over the footpath
eye = (-115.5, H(np.array([-109.]), np.array([1.62]))[0] + 2.2, .8); TALL = np.array([12.1, 17.9, 12.6, 19.6, 13.2]); tall_ = lambda x, z, f: eye[1] - f * np.hypot(x - eye[0], z - eye[2]) - H(x, z)
low = spread(9000, (-97, -46, -40, 52), lambda x, z: np.full(len(x), 4.0), lambda x, z: (H(x, z) > 3) * (at(D, x, z) > 8.8) * (at(RIV, x, z) > 3) * (tall_(x, z, .27) > 3.2) * (cKDTree(others).query(np.c_[x, z])[0] > 2.6), 5); room = np.minimum(tall_(low[:, 0], low[:, 1], .27), 12.5); sort = rs.choice([1, 2, 3, 4], len(low), p=[.12, .42, .16, .30]); size_ = np.minimum(room / TALL[sort], .95); ok = size_ > .3
low3 = np.c_[low[:, 0], H(low[:, 0], low[:, 1]) - .12, low[:, 1], rs.uniform(0, 6.283, len(low)), size_ * rs.uniform(.85, 1, len(low)), rs.random(len(low))]; print('on the hill', ok.sum()); add = {n: np.concatenate([add[n], low3[ok & (sort == i)]]) for i, n in enumerate(names)}
g = spread(260000, (-3400, -3400, 3400, 3400), lambda x, z: np.clip(beyond(x, z) * .036 + 14, 21, 95), lambda x, z: thick(x, z) * (beyond(x, z) > NEAR - 6) * (away(x, z) < FAR) * (((b_(x, z) < 58) | (b_(x, z) > 140)) & ~((b_(x, z) > 50) & (b_(x, z) < 150) & (np.hypot(x + 100, z) < 630))), 100)
x, z = g.T; v = rs.integers(0, 4, len(g)); y = H(x, z); G = np.c_[x, y, z, rs.uniform(0, 6.283, len(g)), rs.uniform(.85, 1.2, len(g)) * np.interp(beyond(x, z), [NEAR, 500], [.55, 1]), rs.random(len(g)) * .5]; add.update({f'grove{i}': G[v == i] for i in range(4)})
items, rows, at0 = {}, [], 0
for k, q in old.items(): q = np.concatenate([q, add[k].astype('<f4')]) if k in add else q; items[k] = [at0, len(q)]; at0 += len(q); rows.append(q)
P['items'] = items; P['horizon'] = {k: len(q) for k, q in add.items()}; np.concatenate(rows).astype('<f4').tofile(O + 'place.bin'); json.dump(P, open(O + 'place.json', 'w')); print('trees', len(trees), 'groves', len(g), 'all', at0)
