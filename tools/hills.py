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
np.save(ROOT + '/assets/raw/land/hills.npy', q.astype('f4')); print('hills', q.min(), q.max())
