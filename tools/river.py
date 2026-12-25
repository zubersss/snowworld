"""The river: frees its bed where the hand-made shoulder of the hill buried it (a gorge under a bluff), lays shallows and stones in it,
and works out how the water runs: solved round every bank and stone, fast in the narrows, slack in the bays, white behind the stones.
Writes back core.npy, normal.png, height.bin, place.bin/.json; public/assets/land/flow.bin (per half metre: velocity x, z, foam, distance to the bank).
Run: python -I tools/river.py   (once, after land.py and layout.py, before ground.py)"""
import json, os
import numpy as np
from scipy import ndimage as nd, sparse as sp
from scipy.sparse.linalg import spsolve
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); L = ROOT + '/assets/work/land/'; O = ROOT + '/public/assets/'; N, HALF, LEVEL = 353, 176, .06
g = np.fromfile(O + 'land/height.bin', '<u2').reshape(N, N, 2); R = (g[..., 1].astype('f4') - 16000) / 1000; old = np.load(L + 'core.npy').astype('f8'); z = old.copy()
yy, xx = np.mgrid[-HALF:HALF + 1, -HALF:HALF + 1].astype('f8'); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def lumps(m, seed): a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((N, N)), m); return a / a.std()

# --- the gorge: the bed runs free, one side a bluff, the other a low bank ----------------------------------
box = ss(-104, -98, xx) * ss(-44, -52, xx) * ss(42, 48, yy) * ss(84, 76, yy); r = nd.gaussian_filter(R, 1.0) + lumps(2.2, 5) * .55; hill = ss(-30, 6, (yy - 62) * -.6 - (xx + 70) * .8)      # 1 on the side of the overlook
ledge = lambda d: 1.75 * d + .55 * np.sin(d * 1.9 + lumps(5, 6) * 1.2); cap = np.where(R < 0, -.12 - np.minimum(1.5, .28 * -R), .22 + hill * ledge(np.maximum(r, 0)) + (1 - hill) * np.maximum(r, 0) * .42)
z = np.where(box > 0, np.minimum(z, cap * box + (1 - box) * np.maximum(cap, z)), z); soft = nd.gaussian_filter(z, .55); z = np.where(box > .5, soft, z)
# shallows: a ford below the meadow, and the rapids in the gorge
for x0, z0, rad, bed in ((14, 46, 7, -.34), (-73, 63, 9, -.42), (138, 44, 6, -.42)): k = np.exp(-(((xx - x0) ** 2 + (yy - z0) ** 2) / rad ** 2) ** 1.5); z = np.where(R < 0, z + np.maximum(bed + .10 * lumps(1.4, 7) - z, 0) * k, z)

# --- stones in the stream and along it ----------------------------------------------------------------------
P = json.load(open(O + 'scene/place.json')); Q = np.fromfile(O + 'scene/place.bin', '<f4').reshape(-1, 6); KEEP = O + 'scene/place.json'; mine = P.get('river', {}); H = lambda A, x, y: nd.map_coordinates(A, [np.atleast_1d(y) + HALF, np.atleast_1d(x) + HALF], order=1, mode='nearest')
SIZE = dict(rockA0=(1.4, 1.43), rockA1=(1.5, 1.27), rockA2=(1.05, 1.19), rockA3=(1.0, 1.65), rockA4=(1.2, 1.22), rockA5=(1.2, 1.27), rockB2=(.75, .9), rockB3=(.8, 1.3), rockB4=(.95, .9), rockB5=(.87, 1.4), rockB6=(.75, .89)); rs = np.random.default_rng(77); got = []
def stones(x0, z0, spread, n, size, lo, hi):
    t = 0
    while n and t < 900:
        t += 1; x, y = rs.normal(x0, spread), rs.normal(z0, spread); d = float(H(R, x, y)[0]); s = rs.uniform(*size) * (1.35 if rs.random() < .18 else 1); k = list(SIZE)[rs.integers(len(SIZE))]; s *= .72 if k[4] == 'A' else 1.15; rad = SIZE[k][0] * s
        if not lo < d < hi or any(np.hypot(x - q[1], y - q[2]) < (rad + q[4]) * 1.12 + .25 for q in got): continue
        top = LEVEL + rs.uniform(.16, .62) * SIZE[k][1] * s if d < 0 else None; bed = float(H(z, x, y)[0]); yb = max(bed - .05, top - SIZE[k][1] * s) if top else bed - .16 * s; yb = min(yb, bed); got.append((k, x, y, s, rad, yb, rs.uniform(0, 6.283))); n -= 1
stones(-73, 63, 6.5, 24, (.45, 1.15), -7, .8); stones(14, 46, 5.5, 13, (.35, .8), -7, .9); stones(-86, 98, 9, 8, (.4, 1.0), -4, 1.2); stones(52, 68, 8, 10, (.4, 1.0), -4, 1.2); stones(138, 44, 6, 9, (.4, .95), -6, 1); stones(100, 88, 16, 9, (.4, .9), -3.5, 1.2); stones(-40, 44, 9, 8, (.4, .95), -4, 1.2); stones(118, 2, 9, 7, (.4, .9), -4, 1.2)
# everything already standing here takes the new ground; trees whose place became water go, and so do stones that now hang in the bluff
new = {}; rows = []; at = 0; dh = z - old; inside_ = lambda a: (abs(a[:, 0]) < 175) & (abs(a[:, 2]) < 175)
for k, (a, n) in P['items'].items():
    n -= mine.get(k, 0); q = Q[a:a + n].copy(); c = inside_(q); q[c, 1] += H(dh, q[c, 0], q[c, 2]); near = np.full(len(q), 99.); near[c] = H(R, q[c, 0], q[c, 2]); moved = np.zeros(len(q)); moved[c] = abs(H(dh, q[c, 0], q[c, 2])); tree = k in ('oak', 'ash', 'maple', 'fir', 'fir2') or k.startswith('bush') or k.startswith('tu')
    q = q[~((near < (1.2 if tree else .4)) & (tree | (moved > .5))) & ~((moved > 4) & (near < 5) & tree)]; add = np.array([(x, yb, y, ang, s, .5) for kk, x, y, s, rad, yb, ang in got if kk == k], 'f4').reshape(-1, 6); mine[k] = len(add); q = np.concatenate([q, add]); rows.append(q); new[k] = [at, len(q)]; at += len(q)
P['items'] = new; P['river'] = {k: v for k, v in mine.items() if v}; print('kept', at, 'of', len(Q), 'stones added', len(got)); np.concatenate(rows).astype('<f4').tofile(O + 'scene/place.bin'); json.dump(P, open(KEEP, 'w'))

# --- how it runs: potential flow through the bed, around the stones ---------------------------------------------
M = 706; c = (np.arange(M) + .5) / 2 - .5; Z, X = np.meshgrid(c, c, indexing='ij'); bank = nd.map_coordinates(R, [Z, X], order=3, mode='nearest'); bank = nd.gaussian_filter(bank, 1.0); depth = np.maximum(LEVEL - nd.map_coordinates(z, [Z, X], order=1, mode='nearest'), 0); wx, wz = X - HALF, Z - HALF; wet = bank < 0; stone = np.zeros_like(wet)
for k, x, y, s, rad, yb, ang in got: stone |= np.hypot(wx - x, wz - y) < rad * .82
open_ = wet & ~stone; lab, n = nd.label(open_); big = 1 + np.argmax(nd.sum(open_, lab, range(1, n + 1))); open_ = lab == big; idx = -np.ones((M, M), 'i8'); idx[open_] = np.arange(open_.sum()); inlet = open_ & (np.arange(M)[None] > np.flatnonzero(open_.any(0))[-1] - 2); outlet = open_ & (np.arange(M)[:, None] > np.flatnonzero(open_.any(1))[-1] - 2); print('cells', open_.sum(), 'in', inlet.sum(), 'out', outlet.sum())
w = np.clip(depth, .12, 1.2); I, J, V = [], [], []; diag = np.zeros(open_.sum())
for dy, dx in ((0, 1), (1, 0)):
    a = open_[:M - dy, :M - dx] & open_[dy:, dx:]; p, q = idx[:M - dy, :M - dx][a], idx[dy:, dx:][a]; h = (w[:M - dy, :M - dx][a] + w[dy:, dx:][a]) / 2; I += [p, q]; J += [q, p]; V += [-h, -h]; np.add.at(diag, p, h); np.add.at(diag, q, h)
b = np.zeros(open_.sum()); diag[idx[inlet]] += 1e4; b[idx[inlet]] = 1e4; diag[idx[outlet]] += 1e4; k = np.arange(len(b)); A = sp.csr_matrix((np.concatenate(V + [diag]), (np.concatenate(I + [k]), np.concatenate(J + [k])))); phi = np.zeros((M, M)); phi[open_] = spsolve(A, b)
def grad(ax):
    f = np.zeros((M, M)); s = [slice(None)] * 2; t = [slice(None)] * 2; s[ax] = slice(1, None); t[ax] = slice(None, -1); s, t = tuple(s), tuple(t); d = np.where(open_[s] & open_[t], phi[t] - phi[s], 0); f[s] += d / 2; f[t] += d / 2; return f
vx, vz = grad(1), grad(0); sp_ = np.hypot(vx, vz); k = .75 / np.median(sp_[open_]); vx *= k; vz *= k; sp_ = np.hypot(vx, vz); f = np.minimum(1, 1.9 / np.maximum(sp_, 1e-6)); vx *= f; vz *= f
drag = ss(0, 2.4, -bank); vx *= .25 + .75 * drag; vz *= .25 + .75 * drag; m = nd.gaussian_filter(open_.astype('f8'), 1) + 1e-6; vx, vz = (nd.gaussian_filter(v * open_, 1) / m for v in (vx, vz)); vx[~wet] = 0; vz[~wet] = 0; sp_ = np.hypot(vx, vz)
# white water: born where the stream strikes stones and shallows, carried on and fading
foam = np.zeros((M, M)); born = nd.gaussian_filter((stone & wet).astype('f8'), 1.2) * ss(.25, .9, nd.maximum_filter(sp_, 5)) * 1.7 + ss(.62, .22, depth) * ss(.55, 1.3, sp_) * wet * .6; jj, ii = np.mgrid[0:M, 0:M]; fx, fz = vx / np.maximum(sp_, .05), vz / np.maximum(sp_, .05)
for _ in range(26): foam = np.maximum(nd.gaussian_filter(nd.map_coordinates(foam, [jj - fz, ii - fx], order=1), .45) * .93, born)
foam = np.clip(foam, 0, 1) * wet; u8 = lambda a: np.clip(a * 255 + .5, 0, 255).astype('u1'); flow = np.dstack([u8(vx / 4 + .5), u8(vz / 4 + .5), u8(foam), u8(bank / 16 + .5)]); flow.tofile(O + 'land/flow.bin'); print('speed', np.percentile(sp_[open_], [5, 50, 95, 100]).round(2), 'foam', foam[open_].mean().round(3))

# --- the land files again, with the new bed ---------------------------------------------------------------------
np.save(L + 'core.npy', z); gy, gx = np.gradient(z); slope = np.hypot(gx, gy); nz = 1 / np.sqrt(1 + slope ** 2); wetm = 1 - ss(.0, .55, z); up = lambda a: np.clip(np.asarray(Image.fromarray(a.astype('f4')).resize((1024, 1024), Image.BICUBIC)), 0, 1); Image.fromarray(np.dstack([u8(up(m)) for m in (-gx * nz * .5 + .5, -gy * nz * .5 + .5, nz, wetm)]), 'RGBA').save(L + 'normal.png')
lo, hi = float(z.min()), float(z.max()); np.dstack([(z - lo) / (hi - lo) * 65535, g[..., 1]]).astype('<u2').tofile(O + 'land/height.bin'); json.dump(dict(size=N, half=HALF, lo=lo, hi=hi), open(O + 'land/height.json', 'w'))
if os.path.isdir('/tmp/claude-0/s/424807734066/scratchpad/shots'):
    s = np.clip(.62 - (gx * .5 + gy * .4), 0, 1.2) / 1.2; s = nd.map_coordinates(s, [Z, X], order=1); im = np.dstack([s * 210, s * 210, s * 220]); im[wet] = np.dstack([foam * 230 + 20, sp_ / 2 * 160 + foam * 90, 90 + sp_ / 2 * 130 + foam * 60])[wet]; im[stone & wet] = (90, 50, 30); Image.fromarray(im.clip(0, 255).astype('u1')).resize((1412, 1412)).save('/tmp/claude-0/s/424807734066/scratchpad/shots/river_flow.png')
