"""The hills around the valley: a real landscape (USGS 3DEP, public domain) turned and scaled so that its ridges
stand in the first view the way the painted ones do. Writes assets/raw/land/hills.npy, 25 m a sample, height above the river.
Run: python -I tools/hills.py   (needs rasterio)"""
import json, os
import numpy as np
from scipy import ndimage as nd
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = json.load(open(ROOT + '/tools/scene.json')); h = S['hills']; f = f"{ROOT}/assets/raw/land/{h['tile']}.npy"
if not os.path.exists(f):
    import rasterio; os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'; t = h['tile']
    with rasterio.open(f'/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{t}/USGS_13_{t}.tif') as s: np.save(f, s.read(1, out_shape=(3600, 3600), resampling=rasterio.enums.Resampling.average).astype('f4'))
Z = nd.gaussian_filter(np.load(f), .7); my = 30.87; mx = my * np.cos(np.radians(int(h['tile'][1:3]) - .5)); ex, ez = S['view']['eye']
a = np.arange(-14000, 14001, 25.); X, Y = np.meshgrid(a, a); d = np.hypot(X - ex, Y - ez) * h['shrink']; b = np.radians(h['turn'] + h['mirror'] * (np.degrees(np.arctan2(X - ex, -(Y - ez))) - h['ahead']))
q = nd.map_coordinates(Z, [h['at'][1] - np.cos(b) * d / my, h['at'][0] + np.sin(b) * d / mx], order=3, mode='nearest'); q = (q - h['base']) * h['height'] + 1

# Ridges led into the view: [compass bearing, distance, height] from the eye along each crest, wooded sides about `wide` metres.
# Their large shape follows the painting, their ribs and hollows are the survey's own.
from scipy.spatial import cKDTree
rib = q - nd.gaussian_filter(q, 14); rib /= rib.std(); warp = nd.gaussian_filter(rib, 3); warp /= warp.std(); wx, wy = X + warp * 28, Y + np.roll(warp, 57, 0) * 28; top = np.full_like(q, -99.)
for r in S['ridges']:
    c = np.array(r['crest'], 'f8'); n = np.linspace(0, len(c) - 1, 40 * len(c)); az, dist, hh = (np.interp(n, np.arange(len(c)), nd.gaussian_filter1d(c[:, i], .01)) for i in range(3)); line = np.c_[ex + np.sin(np.radians(az)) * dist, ez - np.cos(np.radians(az)) * dist]; dd, i = cKDTree(line).query(np.c_[wx.ravel(), wy.ravel()]); dd = dd.reshape(q.shape); hh = hh[i].reshape(q.shape); w = r['wide'] * (1 + .12 * warp); s = np.clip(1 - dd / (w * 1.9), 0, 1); s = s * s * (3 - 2 * s); s = s ** .85
    end = np.minimum(i, len(line) - 1 - i).reshape(q.shape); top = np.maximum(top, hh * s * (1 + .10 * rib * s) - (1 - s) * 12)
k = 5.; q = np.logaddexp(q / k, top / k) * k
np.save(ROOT + '/assets/raw/land/hills.npy', q.astype('f4')); print('hills', q.min(), q.max())
