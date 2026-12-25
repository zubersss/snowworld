"""Lidar -> clean height data, river bed, material masks and sky-visibility for the valley.
Run: python -I tools/land.py   (needs rasterio, numpy, scipy, pillow)"""
import json, os
import numpy as np, rasterio
from rasterio.merge import merge
from scipy import ndimage as nd
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW, WORK, OUT = ROOT + '/assets/raw/land/', ROOT + '/assets/work/land/', ROOT + '/public/assets/land/'
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
E, N = json.load(open(ROOT + '/tools/assets.json'))['land']['centre']
CORE, FAR, FSTEP = 176, 1600, 8          # half-sizes in metres, far grid step
WATER = 253.0                            # river surface in the scan

src = [rasterio.open(RAW + f) for f in sorted(os.listdir(RAW)) if f.endswith('.tif')]
def read(half, res):
    a, _ = merge(src, bounds=(E - half, N - half, E + half, N + half), res=res, resampling=rasterio.enums.Resampling.bilinear)
    return a[0].astype('f4')

z = read(CORE + 0.5, 1)                  # one sample per metre, on whole metres
n = z.shape[0]; assert n == 2 * CORE + 1, z.shape
scene = json.load(open(ROOT + '/tools/scene.json')); up = lambda h: h + scene['lift'] * (lambda t: t * t * (3 - 2 * t))(np.clip((h - WATER - 7) / 19, 0, 1)); z = up(z)      # the valley sides stand higher, their tops and the floor keep their shape
far = up(read(FAR + FSTEP / 2, FSTEP))
# beyond the valley the scan gives way to hills that stand like the painted ones (tools/hills.py)
G = np.load(RAW + 'hills.npy'); a = np.arange(-FAR, FAR + 1, FSTEP).astype('f4'); fx_, fz_ = np.meshgrid(a, a); r_ = np.hypot(fx_ + 20, fz_); k_ = np.clip((r_ - 200) / 190, 0, 1); k_ = k_ * k_ * (3 - 2 * k_)
far = far * (1 - k_) + (np.maximum(nd.map_coordinates(G, [(fz_ + 14000) / 25, (fx_ + 14000) / 25], order=1), 1.7) + WATER) * k_

# --- river: the flat connected surface at water level, then a carved bed ---------------------
gy, gx = np.gradient(z); slope = np.hypot(gx, gy)
flat = nd.binary_opening((np.abs(z - WATER) < .35) & (slope < .09), iterations=2)
lab, k = nd.label(flat); sizes = nd.sum(flat, lab, range(1, k + 1))
river = nd.binary_closing(np.isin(lab, 1 + np.flatnonzero(sizes > 400)), iterations=3)
river = nd.binary_dilation(river, iterations=1)
print('river m2', int(river.sum()), 'level', float(np.median(z[river])))
inside = nd.distance_transform_edt(river); outside = nd.distance_transform_edt(~river)
bed = np.where(river, WATER - .12 - np.minimum(1.5, .28 * inside), z)
z = np.where(outside < 6, nd.gaussian_filter(bed, .8), bed)
z = nd.gaussian_filter(z, .45)

# --- by hand: a footpath worn into the slope and level ground under each house ----------------
yy, xx = np.mgrid[-CORE:CORE + 1, -CORE:CORE + 1].astype('f4')
def spline(p, step=.5):
    p = np.array(p, 'f8'); p = np.r_[[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]; out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]; m = max(2, int(np.linalg.norm(c - b) / step)); t = np.arange(m)[:, None] / m; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.concatenate(out + [p[-2:-1]])
path = spline(scene['path']['points']); hp = nd.map_coordinates(z, [path[:, 1] + CORE, path[:, 0] + CORE], order=1); hp = nd.gaussian_filter1d(hp, 9, mode='nearest')
from scipy.spatial import cKDTree
d, i = cKDTree(path).query(np.c_[xx.ravel(), yy.ravel()], distance_upper_bound=9); d = np.where(np.isinf(d), 9, d).reshape(z.shape); i = np.where(i == len(path), 0, i).reshape(z.shape); w = scene['path']['width'] / 2
k = np.clip(1 - (d - w) / 2.6, 0, 1); k = k * k * (3 - 2 * k); z = z * (1 - k) + (hp[i] - .16 * np.clip(1 - d / (w + .4), 0, 1)) * k + np.where(d < 9, .10 * np.exp(-((d - w - 1.1) / .7) ** 2), 0); path_d = d
b = scene['brow']; dd, ii = cKDTree(path).query(np.c_[xx.ravel(), yy.ravel()]); dd = dd.reshape(z.shape); ii = np.clip(ii, 1, len(path) - 2).reshape(z.shape); t = path[ii + 1] - path[ii - 1]; side = np.sign(t[..., 0] * (yy - path[ii][..., 1]) - t[..., 1] * (xx - path[ii][..., 0]))
s1 = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); drop = b['drop'] * s1(b['from'], b['from'] + b['over'], dd * side) * s1(b['x'][0], b['x'][0] + 5, xx) * (1 - s1(b['x'][1] - 16, b['x'][1], xx)) * (1 - s1(34, 60, dd)); z = z - drop                 # past the stones the ground falls away
f = scene['shelf']; (ex, ez) = scene['view']['eye']; eg = float(nd.map_coordinates(z, [[ez + CORE], [ex + CORE]], order=1)[0]) + scene['view']['rise']; rr = np.hypot(xx - ex, yy - ez); be = np.degrees(np.arctan2(xx - ex, -(yy - ez))) % 360; fall = np.interp(rr, *np.array(f['fall']).T); k = s1(*f['from'], be) * (1 - s1(*f['to'], be)) * s1(*f['near'], rr) * (1 - s1(*f['far'], rr)); wavy = nd.gaussian_filter(np.random.default_rng(12).standard_normal(z.shape), 4); wavy /= wavy.std()
z = z + k * np.maximum(eg + fall + wavy * .35 - z, 0)        # a shoulder of the hill below the path, for the trees on the right to stand on
for m in scene['mounds']: z = z + m['h'] * np.exp(-((xx - m['at'][0]) ** 2 + (yy - m['at'][1]) ** 2) / (m['r'] / 1.6) ** 2) * np.clip((path_d - w - .3) / 1.6, 0, 1)
for h in scene['houses']:
    a = np.radians(h['turn']); u, v = xx - h['at'][0], yy - h['at'][1]; e = np.maximum(abs(u * np.cos(a) + v * np.sin(a)) - h['size'][0] / 2, abs(-u * np.sin(a) + v * np.cos(a)) - h['size'][1] / 2); lv = float(np.median(z[e < 0])); k = np.clip(1 - (e - .8) / 5, 0, 1); k = k * k * (3 - 2 * k); z = z * (1 - k) + lv * k
np.save(WORK + 'path.npy', path_d); np.save(WORK + 'core.npy', z - WATER); np.save(WORK + 'far.npy', nd.gaussian_filter(far, .5) - WATER)

# --- the ground close to the first view, four samples a metre: lumps, a trodden groove, worn dents --
NB = scene['near']; nx, nz = np.arange(NB[0], NB[2] + .01, .25), np.arange(NB[1], NB[3] + .01, .25); X, Z = np.meshgrid(nx, nz); near = nd.map_coordinates(z - WATER, [Z + CORE, X + CORE], order=3); rs = np.random.default_rng(9)
def lumps(m, seed): a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal(near.shape), m * 4); return a / a.std()
dp, ip = cKDTree(path).query(np.c_[X.ravel(), Z.ravel()], distance_upper_bound=9); dp = np.where(np.isinf(dp), 9, dp).reshape(X.shape); on = np.clip(1 - (dp - w + .25) / .7, 0, 1); on = on * on * (3 - 2 * on)
blown = nd.gaussian_filter(np.random.default_rng(3).standard_normal(near.shape), (2.6, 8)); blown /= blown.std()                 # snow: long soft drifts laid by a west wind, no small lumps
near += (blown * .050 + lumps(1.3, 1) * .045 + lumps(.5, 2) * .012) * (1 - on * .7) - on * .10 * np.exp(-(dp / .75) ** 2) + .07 * np.exp(-((dp - w - .35) / .45) ** 2)
for k, px, pz, _, s, *y in scene['put']:                 # it banks up against stones, stump and stem, deeper on the lee side
    if k[:4] in ('rock', 'stum') and not y: q = np.hypot(X - px - .35 * s, Z - pz); near += .20 * s * np.exp(-(np.clip(q - .75 * s, 0, None) / (.55 * s + .2)) ** 2) * (1 - on * .8)
hx, hz = scene['hero']['at']; q = np.hypot(X - hx - .3, Z - hz); near += .22 * np.exp(-((q - 1.0) / .8) ** 2) * (1 - on)
rim = np.minimum.reduce([X - NB[0], NB[2] - X, Z - NB[1], NB[3] - Z]); k = np.clip(rim / 3, 0, 1); near = near * k + nd.map_coordinates(z - WATER, [Z + CORE, X + CORE], order=1) * (1 - k); np.save(WORK + 'near.npy', near.astype('f4')); np.save(WORK + 'near_path.npy', dp.astype('f4'))

# --- sky visibility: how much sky each square metre sees (32 directions, 160 m) ---------------
pad = 40; zz = np.pad(z, pad, mode='edge'); vis = np.zeros_like(z); yy, xx = np.mgrid[0:n, 0:n].astype('f4')
D = 32; dist = np.unique(np.round(np.geomspace(1, 160, 26), 1))
for a in np.arange(D) * 2 * np.pi / D:
    h = np.zeros_like(z)
    for r in dist:
        s = nd.map_coordinates(z, [yy + np.sin(a) * r, xx + np.cos(a) * r], order=1, mode='nearest')
        h = np.maximum(h, (s - z) / r)
    vis += 1 - np.sin(np.arctan(h)) ** 2
vis /= D; print('sky visibility', float(vis.min()), float(vis.mean()))

# --- masks and normals, 1024 px over the core -------------------------------------------------
gy, gx = np.gradient(z); slope = np.hypot(gx, gy); rough = nd.gaussian_filter(np.random.default_rng(7).standard_normal(z.shape), 7); rough /= rough.std()
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rock = ss(.75, 1.25, slope + .08 * rough)
stone = (1 - ss(1.0, 4.5, outside + 1.2 * rough)) * (1 - rock)
wet = 1 - ss(.0, .55, z - WATER)
grass = ss(-.35, .7, rough + 1.2 * (z - WATER < 6) - .4) * (1 - ss(.12, .35, slope)) * (1 - stone) * (1 - rock)
up = lambda a: np.clip(np.asarray(Image.fromarray(a.astype('f4')).resize((1024, 1024), Image.BICUBIC)), 0, 1)
u8 = lambda a: (a * 255 + .5).astype('u1')
Image.fromarray(np.dstack([u8(up(m)) for m in (grass, stone, rock, vis)]), 'RGBA').save(WORK + 'masks.png')
nz = 1 / np.sqrt(1 + slope ** 2)
Image.fromarray(np.dstack([u8(up(m)) for m in (-gx * nz * .5 + .5, -gy * nz * .5 + .5, nz, wet)]), 'RGBA').save(WORK + 'normal.png')

# --- small height + river-distance grid, used by the game for walking, grass and water --------
g = np.dstack([z - WATER, np.where(river, -inside, outside)]).astype('<f4')
lo, hi = float(g[..., 0].min()), float(g[..., 0].max())
q = np.dstack([(g[..., 0] - lo) / (hi - lo) * 65535, np.clip(g[..., 1], -16, 47) * 1000 + 16000]).astype('<u2')
q.tofile(OUT + 'height.bin')
json.dump(dict(size=n, half=CORE, lo=lo, hi=hi), open(OUT + 'height.json', 'w'))
print('height', lo, hi, 'far', float(far.min() - WATER), float(far.max() - WATER))
