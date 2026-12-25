"""Plants the valley: every tree, bush, fern, tussock and stone gets a place, from the ground's own shape plus the view.
Reads tools/scene.json and the finished ground; writes assets/work/scene/layout.npz + public/assets/scene/place.bin/.json.
Run: python -I tools/layout.py"""
import json, os
import numpy as np
from scipy import ndimage as nd
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = ROOT + '/assets/work/'; os.makedirs(W + 'scene', exist_ok=True); os.makedirs(ROOT + '/public/assets/scene', exist_ok=True)
S = json.load(open(ROOT + '/tools/scene.json')); rs = np.random.default_rng(42)
C = np.load(W + 'land/core.npy'); F = np.load(W + 'land/far.npy'); D = np.load(W + 'land/path.npy'); g = np.fromfile(ROOT + '/public/assets/land/height.bin', '<u2').reshape(353, 353, 2); RIV = (g[..., 1].astype('f4') - 16000) / 1000
at = lambda A, x, z: nd.map_coordinates(A, [np.asarray(z) + 176, np.asarray(x) + 176], order=1, mode='nearest')
farH = lambda x, z: nd.map_coordinates(F, [(np.asarray(z) + 1600) / 8, (np.asarray(x) + 1600) / 8], order=1, mode='nearest')
wideH = lambda x, z: np.maximum(nd.map_coordinates(HG, [(np.asarray(z) + 14000) / 25, (np.asarray(x) + 14000) / 25], order=1, mode='nearest'), 1.7); HG = np.load(ROOT + '/assets/raw/land/hills.npy')
NB = S['near']; NR = np.load(W + 'land/near.npy')
def H(x, z):
    x, z = np.asarray(x, 'f8'), np.asarray(z, 'f8'); c = (abs(x) < 175) & (abs(z) < 175); near = (x > NB[0]) & (x < NB[2]) & (z > NB[1]) & (z < NB[3])
    return np.where(near, nd.map_coordinates(NR, [(z - NB[1]) * 4, (x - NB[0]) * 4], order=1, mode='nearest'), np.where(c, at(C, x, z), np.where((abs(x) < 1580) & (abs(z) < 1580), farH(x, z) - .6, wideH(x, z) - 5)))
gy, gx = np.gradient(nd.gaussian_filter(C, 1.2)); SL = np.hypot(gx, gy); fy, fx = np.gradient(nd.gaussian_filter(F, .7), 8); FSL = np.hypot(fx, fy)
def slope(x, z): c = (abs(x) < 175) & (abs(z) < 175); return np.where(c, at(SL, x, z), nd.map_coordinates(FSL, [(z + 1600) / 8, (x + 1600) / 8], order=1, mode='nearest'))
def noise(x, z, f, seed):
    r = np.random.default_rng(seed); s = 0
    for _ in range(6): a = r.uniform(0, 6.283); s = s + np.sin((x * np.cos(a) + z * np.sin(a)) * f * r.uniform(.6, 1.6) + r.uniform(0, 6.283))
    return s / 6
v = S['view']; ex, ez = v['eye']; ey = float(H(np.array([ex]), np.array([ez]))[0]) + v['rise']; bearing = lambda x, z: np.degrees(np.arctan2(x - ex, -(z - ez))) % 360; away = lambda x, z: np.hypot(x - ex, z - ez)
# the picture: how high a tree top may reach, in degrees above eye level, by compass bearing. Open in the middle, closed by woods on the left.
OPEN = np.array([[-180, 40], [70, 40], [82, 30], [88, 4], [92, -8], [96, -13], [104, -14.5], [113, -14], [119, -11], [126, -6], [134, -1.5], [140, 1], [150, 7], [170, 40], [360, 40]])
ceiling = lambda b: np.interp(b, OPEN[:, 0], OPEN[:, 1])
houses = np.array([h['at'] for h in S['houses']], 'f8'); hero = np.array(S['hero']['at']); out = {}

def scatter(n, area, cell, rule, tries=6):
    """Dart throwing with a minimum spacing; rule(x, z) gives 0..1 chance."""
    x0, z0, x1, z1 = area; got = []; grid = {}
    P = np.c_[rs.uniform(x0, x1, n * tries), rs.uniform(z0, z1, n * tries)]; ok = rs.random(len(P)) < rule(P[:, 0], P[:, 1])
    P = P[ok]; gap = cell(P[:, 0], P[:, 1]) if callable(cell) else np.full(len(P), cell)
    for (x, z), d in zip(P, gap):
        k = (int(x // 8), int(z // 8)); bad = False
        for i in range(k[0] - 1, k[0] + 2):
            for j in range(k[1] - 1, k[1] + 2):
                for q in grid.get((i, j), ()):
                    if (q[0] - x) ** 2 + (q[1] - z) ** 2 < d * d: bad = True; break
        if bad: continue
        grid.setdefault(k, []).append((x, z)); got.append((x, z))
        if len(got) >= n: break
    return np.array(got).reshape(-1, 2)

KIND = dict(oak=(10.5, .9), ash=(15.9, 1), maple=(15.9, .9), fir=(17.9, 1), fir2=(11.5, 1)); names = list(KIND)
def woodland(x, z):
    s = slope(x, z); y = H(x, z); n = noise(x, z, .018, 1); low = 1 - np.clip((y - 6) / 5, 0, 1); wild = np.clip((s - .1) / .25, 0, 1) * .85 + np.clip((y - 9) / 14, 0, 1) * .5 + n * .55 - low * .75
    return np.clip(wild * 1.25 - .12, 0, 1)                # slopes and tops are wooded, the valley floor is meadow
HW = np.load(ROOT + '/assets/raw/land/hills.npy'); wy, wx = np.gradient(HW, 25); WSL = np.hypot(wx, wy); r7 = nd.gaussian_filter(np.random.default_rng(3).standard_normal(HW.shape), 5); r7 /= r7.std(); wide = lambda A, x, z: nd.map_coordinates(A, [(np.asarray(z) + 14000) / 25, (np.asarray(x) + 14000) / 25], order=1, mode='nearest')
def hillwood(x, z): return np.clip((wide(WSL, x, z) * 4 + wide(r7, x, z) * .35 + np.clip(wide(HW, x, z) / 60, 0, 1) * .4 + noise(x, z, .02, 5) * .14 - .46) * 6 + .5, 0, 1)      # out there: woods on slopes and tops, open fields between
def woods(x, z): k = np.clip((np.hypot(np.asarray(x) + 20, z) - 330) / 160, 0, 1); return woodland(x, z) * (1 - k) + hillwood(x, z) * k
def strips(x, z):      # the painting's dark woods cross the middle distance in slanting bands, rising to the right, with pale fields left open before and behind them
    a = np.radians(98.2); u, v = np.asarray(x) + 116.5, np.asarray(z) - 5.2; d, l = u * np.sin(a) - v * np.cos(a), u * np.cos(a) + v * np.sin(a); s = d - l * S['strips']['slant'] + noise(x, z, .011, 9) * 34 + noise(x, z, .045, 11) * 12
    return np.max([np.clip(1 - (np.abs(s - c) - w) / 16, 0, 1) for c, w in S['strips']['bands']], 0) * (noise(x, z, .006, 13) > -.45) * (np.hypot(np.asarray(x) + 116, z) > 300) * .9
def clear(x, z, r=0):
    c = (abs(x) < 175) & (abs(z) < 175); ok = np.where(c, (at(D, x, z) > 2.6 + r) & (at(RIV, x, z) > 1.5), H(x, z) > .6); d = np.hypot(np.asarray(x)[..., None] - houses[:, 0], np.asarray(z)[..., None] - houses[:, 1]).min(-1); return ok & (d > 11 + r) & (np.hypot(x - hero[0], z - hero[1]) > 5.5 + r) & (away(x, z) > 6.5)
def dress(P, scale=(.75, 1.2), firs=.16, free=False):
    """Chooses the kind and size for each place; shrinks or drops trees that would cover the view."""
    x, z = P.T; y = H(x, z); n1, n2 = noise(x, z, .012, 7), noise(x, z, .03, 8); r = rs.random(len(P)); k = np.where(r < np.clip(firs + n1 * .55, .01, .9), np.where(rs.random(len(P)) < .55, 3, 4), np.where(n2 + rs.normal(size=len(P)) * .35 > .12, 2, np.where(rs.random(len(P)) < .62, 1, 0)))
    s = rs.uniform(*scale, len(P)); tall = np.array([KIND[n][0] for n in names])[k]; top = np.degrees(np.arctan2(y + tall * s - ey, away(x, z))); lim = np.where((away(x, z) < 150) & (not free), ceiling(bearing(x, z)), 30); room = (np.tan(np.radians(lim)) * away(x, z) + ey - y) / tall; s2 = np.minimum(s, room); ok = s2 > .42
    return np.c_[x, y, z, rs.uniform(0, 6.283, len(P)), s2, rs.random(len(P)), k][ok]
near = scatter(2600, (-176, -176, 176, 176), lambda x, z: np.where(slope(x, z) > .25, 4.6, 6.5), lambda x, z: woodland(x, z) * clear(x, z) * .9)
bank = scatter(110, (-120, -60, 176, 176), 7, lambda x, z: ((at(RIV, x, z) > 2) & (at(RIV, x, z) < 9) & (noise(x, z, .05, 3) > .05)) * clear(x, z) * .8)
trees = np.concatenate([dress(near), dress(bank, (.55, .9), .02)])
# the woods behind the hero tree, placed so trunks stand clear of each other
edge = scatter(60, (-108, -46, -74, 0), 3.4, lambda x, z: ((bearing(x, z) < 86) & (away(x, z) > 12)) * clear(x, z, .4)); trees = trees[~((bearing(trees[:, 0], trees[:, 2]) < 88) & (away(trees[:, 0], trees[:, 2]) < 60) & (bearing(trees[:, 0], trees[:, 2]) > 40))]; trees = np.concatenate([trees, dress(edge, (.8, 1.15), .1)])
farP = scatter(5200, (-700, -700, 700, 700), 8.5, lambda x, z: woods(x, z) * clear(x, z) * ((abs(x) > 176) | (abs(z) > 176)) * (np.hypot(x + 100, z) < 620) * ((bearing(x, z) > 50) & (bearing(x, z) < 150)), 14); trees = np.concatenate([trees, dress(farP, (.8, 1.2), .22)])
cop = []
for x0, z0, rx, rz, n, f in S['copses']:
    q = rs.normal(size=(n * 6, 2)) * .55; q = q[(q ** 2).sum(1) < 1.3] * [rx, rz] + [x0, z0]; got = []
    for p in q:
        if len(got) < n and all((p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2 > 14 for o in got) and clear(p[:1], p[1:])[0]: got.append(p)
    if got: cop.append(dress(np.array(got), (.7, 1.12), f, free=True))
cop = np.concatenate(cop); d = np.array([((cop[:, 0] - a) ** 2 + (cop[:, 2] - b) ** 2).min() for a, b in trees[:, [0, 2]]]); trees = np.concatenate([trees[d > 12], cop])
out['trees'] = trees; print('trees', len(trees), {n: int((trees[:, 6] == i).sum()) for i, n in enumerate(names)}, 'within 60 m', int((away(trees[:, 0], trees[:, 2]) < 60).sum()))
gr = scatter(4200, (250, -2300, 4200, 3600), lambda x, z: np.clip(away(x, z) * .021, 14, 60), lambda x, z: woods(x, z) * (away(x, z) > 480) * (away(x, z) < 4200) * np.clip(2400 / away(x, z), 0, 1) * (H(x, z) > .5) * ((bearing(x, z) > 58) & (bearing(x, z) < 140)), 30); x, z = gr.T; y = H(x, z); out['groves'] = np.c_[x, y, z, rs.uniform(0, 6.283, len(gr)), rs.uniform(.85, 1.2, len(gr)), rs.random(len(gr)), rs.integers(0, 4, len(gr))]; print('groves', len(gr))

# the bands are a pass of their own, so changing them never re-deals the foreground
kept, rs = rs, np.random.default_rng(77); seen = lambda x, z: (bearing(x, z) > 58) & (bearing(x, z) < 140)
P = scatter(2600, (-700, -700, 700, 700), 7.5, lambda x, z: strips(x, z) * clear(x, z) * (np.hypot(x + 100, z) < 620) * seen(x, z), 40); P = P[[((trees[:, 0] - a) ** 2 + (trees[:, 2] - b) ** 2).min() > 40 for a, b in P]]; out['trees'] = trees = np.concatenate([trees, dress(P, (.8, 1.2), .34)])
P = scatter(1500, (250, -2300, 4200, 3600), lambda x, z: np.clip(away(x, z) * .021, 14, 60), lambda x, z: strips(x, z) * (np.hypot(x + 100, z) > 600) * (away(x, z) < 4200) * (H(x, z) > .5) * seen(x, z), 60); g = out['groves']; P = P[[((g[:, 0] - a) ** 2 + (g[:, 2] - b) ** 2).min() > 300 for a, b in P]]; x, z = P.T; out['groves'] = np.r_[g, np.c_[x, H(x, z), z, rs.uniform(0, 6.283, len(P)), rs.uniform(.85, 1.2, len(P)), rs.random(len(P)), rs.integers(0, 4, len(P))]]; print('with bands', len(trees), len(out['groves'])); rs = kept

# --- the ground's own dress, thick where the picture is close ----------------------------------
D0 = lambda x, z: np.clip(1.25 - away(x, z) / 46, .04, 1); open_ = lambda x, z: 1 - woodland(x, z); offpath = lambda x, z, m: at(D, x, z) > m
def plants(n, area, gap, rule, s, kinds, seed): P = scatter(n, area, gap, rule, 10); x, z = P.T; r = np.random.default_rng(seed); return np.c_[x, H(x, z), z, r.uniform(0, 6.283, len(P)), r.uniform(*s, len(P)), r.random(len(P)), r.integers(0, kinds, len(P))]
box = (-128, -34, -62, 46); big = (-128, -70, 90, 90); dry = lambda x, z: at(RIV, x, z) > 1.2
out['tussock'] = np.concatenate([plants(1500, box, .42, lambda x, z: D0(x, z) * (noise(x, z, .55, 21) > -.05) * offpath(x, z, 1.25) * dry(x, z), (.55, 1.1), 1, 1), plants(2600, big, 1.1, lambda x, z: open_(x, z) * (noise(x, z, .12, 22) > -.1) * offpath(x, z, 1.4) * dry(x, z) * (away(x, z) > 30), (.8, 1.7), 1, 2)])
out['tuft'] = plants(2600, box, .3, lambda x, z: D0(x, z) ** 1.5 * offpath(x, z, .75) * dry(x, z), (.6, 1.25), 1, 3)
out['fern'] = plants(420, box, .75, lambda x, z: D0(x, z) * (noise(x, z, .3, 23) > .02) * offpath(x, z, 1.7), (.7, 1.35), 2, 4)
out['litter'] = plants(1500, (-124, -12, -84, 26), .62, lambda x, z: np.clip(1.3 - away(x, z) / 26, 0, 1) * np.where(at(D, x, z) < .85, .10, 1), (.85, 1.2), 3, 5)
b = plants(700, (-128, -120, 120, 120), 2.6, lambda x, z: (.25 + .6 * (noise(x, z, .08, 25) > 0)) * offpath(x, z, 2.6) * dry(x, z) * clear(x, z), (.75, 1.5), 3, 6); lim = np.tan(np.radians(np.minimum(ceiling(bearing(b[:, 0], b[:, 2])), 40))) * away(b[:, 0], b[:, 2]) + ey - b[:, 1]; out['bush'] = b[(b[:, 4] * 2.0 < lim) & (away(b[:, 0], b[:, 2]) > 8)]
out['stone'] = plants(420, (-128, -120, 120, 120), 2.2, lambda x, z: (.12 + .8 * np.clip(slope(x, z) - .4, 0, 1)) * offpath(x, z, 1.6) * (away(x, z) > 9), (.25, .95), 13, 7)
out['stick'] = plants(160, box, 1.2, lambda x, z: D0(x, z) * woodland(x, z) * offpath(x, z, 1.3), (.6, 1.3), 3, 8)
for k, q in out.items(): print(k, len(q), end='  ')
np.savez(W + 'scene/layout.npz', eye=np.array([ex, ey, ez]), names=np.array(names), **out)
# --- for the game: name -> [x, y, z, turn, size, tone] ---------------------------------------
lists = {}
def give(k, q): lists.setdefault(k, []).append(q[:, :6])
for i, n in enumerate(names): give(n, trees[trees[:, 6] == i])
for i in range(4): give(f'grove{i}', out['groves'][out['groves'][:, 6] == i])
for i, v in enumerate('abc'): give('bush_' + v, out['bush'][out['bush'][:, 6] == i])
for i, v in enumerate('ab'): give('fern_' + v, out['fern'][out['fern'][:, 6] == i])
for i in range(3): give(f'litter{i}', out['litter'][out['litter'][:, 6] == i]); give(f'stick{i}', out['stick'][out['stick'][:, 6] == i])
for i in range(13): give(f'rockA{i}' if i < 6 else f'rockB{i - 6}', out['stone'][out['stone'][:, 6] == i])
give('tussock', out['tussock']); give('tuft', out['tuft'])
one = lambda x, z, turn, s: np.array([[x, H(np.array([x]), np.array([z]))[0], z, np.radians(turn), s, .5]]); give('hero', one(*S['hero']['at'], S['hero']['turn'], S['hero']['scale']))
for k, x, z, turn, s, *y in S['put']: q = one(x, z, turn, s); q[0, 1] = y[0] if y else q[0, 1]; give(k, q)        # an own height for what sits on something
buf = []; idx = {}; n = 0
for k, q in lists.items(): q = np.concatenate(q).astype('<f4'); buf.append(q); idx[k] = [n, len(q)]; n += len(q)
np.concatenate(buf).tofile(ROOT + '/public/assets/scene/place.bin'); json.dump(dict(items=idx, view=dict(S['view'], y=round(ey, 3)), sun=S['sun'], near=S['near'], houses=[dict(h, y=round(float(H(np.array([h['at'][0]]), np.array([h['at'][1]]))[0]), 3)) for h in S['houses']]), open(ROOT + '/public/assets/scene/place.json', 'w')); print('\nplaces', n)
every = lambda x, z: np.maximum(woods(x, z), strips(x, z)); a = np.arange(-1598, 1600, 4.); gx, gz = np.meshgrid(a, a); np.save(W + 'scene/woods.npy', every(gx.ravel(), gz.ravel()).reshape(gx.shape).astype('f4')); a = np.arange(2048) * 7.8125 - 8000 + 3.9; gx, gz = np.meshgrid(a, a); np.save(W + 'scene/woods_wide.npy', every(gx.ravel(), gz.ravel()).reshape(gx.shape).astype('f2'))
