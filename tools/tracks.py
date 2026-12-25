"""Boot prints in the snow on the path: one walker, up the slope to the old idol, dragging the left foot, and no prints leading away.
Run: python tools/tracks.py   -> assets/work/land/tracks.png (slope x, slope z, depth)"""
import json, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import CubicSpline
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = json.load(open(ROOT + '/tools/scene.json')); X0, Z0, W, D = S['tracks']['box']; PX = 2048; k = PX / W; H = int(round(D * k)); rng = np.random.default_rng(7)
P = np.array(S['path']['points'][:7], 'f8'); P = np.vstack([P[P[:, 0] < -100], S['tracks']['end']]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; C = CubicSpline(t, P); L = t[-1]
deep = np.zeros((H, PX), 'f4'); zz, xx = np.mgrid[0:H, 0:PX].astype('f4'); xx = (xx + .5) / k + X0; zz = (zz + .5) / k + Z0
ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
def stamp(x, z, a, left, drag):
    r = .5; i0, i1, j0, j1 = [int(v) for v in ((z - r - Z0) * k, (z + r - Z0) * k, (x - r - X0) * k, (x + r - X0) * k)]
    if i0 < 0 or j0 < 0 or i1 > H or j1 > PX: return
    u, v = xx[i0:i1, j0:j1] - x, zz[i0:i1, j0:j1] - z; f, s = (u * np.cos(a) + v * np.sin(a)) / 1.28, (-u * np.sin(a) + v * np.cos(a)) * (1 if left else -1) / 1.28       # snow slumps: a print is always bigger than the boot
    q = np.clip((f + .145) / .29, 0, 1); half = np.interp(q, [0, .1, .25, .45, .68, .85, 1], [.026, .036, .036, .031, .049, .044, .018]); mid = np.interp(q, [0, .4, .7, 1], [0, .004, -.004, .012])
    sole = ss(.012, -.010, np.abs(s - mid) - half) * ss(.155, .135, np.abs(f)); heel = np.exp(-((f + .105) / .045) ** 2) + np.exp(-((f - .07) / .06) ** 2) * .8; m = sole * (.62 + .38 * np.clip(heel, 0, 1))
    if drag: m = np.maximum(m, .5 * ss(.026, .008, np.abs(s - .004 * np.sin(f * 40))) * ss(-.46, -.30, f) * ss(-.10, -.16, f))
    deep[i0:i1, j0:j1] = np.maximum(deep[i0:i1, j0:j1], m)
d, left = .2, True
while d < L - .45:
    p, q = C(d), C(d, 1); a = np.arctan2(q[1], q[0]); side = np.array([np.sin(a), -np.cos(a)]) * (1 if left else -1) * (.085 + rng.normal() * .012); p = p + side; stamp(*p, a + (-.13 if left else .13) + rng.normal() * .04, left, left); d += (.56 if left else .70) + rng.normal() * .025; left = not left
q = C(L, 1); a = np.arctan2(q[1], q[0])
for l in (True, False): stamp(*(C(L) + np.array([np.sin(a), -np.cos(a)]) * (.11 if l else -.11)), a + (-.1 if l else .1), l, False)
old = np.zeros_like(deep)                                # older steps, half filled by new snow: soft hollows down the middle of the path
for u in np.arange(.2, L + 3, .24):
    p, q = C(min(u, L)), C(min(u, L), 1); a = np.arctan2(q[1], q[0]) + rng.normal() * .35; p = p + np.array([np.sin(a), -np.cos(a)]) * rng.normal() * .42 + rng.normal(size=2) * .1; m = (((xx - p[0]) * np.cos(a) + (zz - p[1]) * np.sin(a)) / rng.uniform(.15, .25)) ** 2 + ((-(xx - p[0]) * np.sin(a) + (zz - p[1]) * np.cos(a)) / rng.uniform(.09, .15)) ** 2; old = np.maximum(old, np.exp(-m ** 1.4) * rng.uniform(.4, 1.0))
old = nd.gaussian_filter(old, k * .02) * (1 - nd.gaussian_filter(deep, 5)); rough = nd.gaussian_filter(rng.standard_normal(deep.shape, 'f4'), 2.2); deep = np.clip(deep * (1 + rough / rough.std() * .10), 0, 1); soft = nd.gaussian_filter(deep, 1.7); rim = np.clip(nd.gaussian_filter(deep, 5) - soft, 0, 1); high = -soft * .062 + rim * .05 - old * .050; soft = np.maximum(soft, old * .85); gz, gx = np.gradient(high, 1 / k)
u8 = lambda a: np.clip(a * 255 + .5, 0, 255).astype('u1'); Image.fromarray(np.dstack([u8(-gx * .5 + .5), u8(-gz * .5 + .5), u8(soft)])).save(ROOT + '/assets/work/land/tracks.png'); print('prints', deep.shape, round(L, 1), 'm')
