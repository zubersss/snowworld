"""Packs Blender's baked light for the game. Air: light from above and below plus its slant, and how much sun arrives. Ground: two pictures.
Run: python -I tools/light.py <time>"""
import os, sys, numpy as np
from scipy import ndimage as nd
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = ROOT + '/assets/work/light/'; O = ROOT + '/public/assets/light/'; os.makedirs(O, exist_ok=True); T = sys.argv[1]; TOP = 1.2
lum = lambda a: a @ np.array([.2126, .7152, .0722], 'f4')
def heights(a, h, f): i = np.interp([f(k) for k in range(len(h))], h, np.arange(len(h))); j = np.minimum(i.astype(int), len(h) - 2); t = (i - j).reshape(-1, *[1] * (a.ndim - 1)); return a[j] * (1 - t) + a[j + 1] * t   # onto the steps the shader uses
z = np.load(f'{W}{T}_air.npz'); a = heights(z['a'], z['h'], lambda k: .5 + 1.4 * k + .74 * k * k); a = nd.gaussian_filter(a, (0, .6, .6, 0, 0)); px, nx, py, ny, pz, nz = (a[..., i, :] for i in range(6)); s = lambda p, n: (lum(p) - lum(n)) / np.maximum(lum(p) + lum(n), 1e-3)
side = (px + nx + pz + nz) / 4; mid = (py + ny) / 2; k = np.clip(side / np.maximum(mid, 1e-3), .6, 1.7); up, dn = py, ny * (2 * k - 1).clip(.6, 2)
f16 = lambda *c: np.concatenate([x.reshape(*a.shape[:3], -1) for x in c], -1).astype('<f2'); open(f'{O}{T}_air.bin', 'wb').write(np.array([a.shape[2], a.shape[1], a.shape[0], 2], '<u4').tobytes() + f16(up, s(px, nx)[..., None]).tobytes() + f16(dn, s(pz, nz)[..., None]).tobytes()); print('up', up.mean((1, 2)).round(3).tolist(), 'down', dn.mean((0, 1, 2)))
z = np.load(f'{W}{T}_sun.npz'); a = heights(z['a'], z['h'], lambda k: .3 + .95 * k + .36 * k * k); a = nd.gaussian_filter(a, (.3, .5, .5)); open(f'{O}{T}_sun.bin', 'wb').write(np.array([a.shape[2], a.shape[1], a.shape[0], 1], '<u4').tobytes() + (a * 255 + .5).astype('u1').tobytes())
for n, sm in (('ground', .8), ('near', 1.6)):
    z = np.load(f'{W}{T}_{n}.npz'); a = nd.gaussian_filter(nd.median_filter(z['a'], (3, 3, 1)), (sm, sm, 0)); v = nd.gaussian_filter(z['sun'], .7); q = np.dstack([np.sqrt(np.clip(a / TOP, 0, 1)), v]); Image.fromarray((q * 255 + .5).astype('u1'), 'RGBA').save(f'{W}{T}_{n}.png'); print(n, a.mean((0, 1)), a.max())
