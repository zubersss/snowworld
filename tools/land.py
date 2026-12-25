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
far = read(FAR + FSTEP / 2, FSTEP)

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
np.save(WORK + 'core.npy', z - WATER); np.save(WORK + 'far.npy', nd.gaussian_filter(far, .5) - WATER)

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
