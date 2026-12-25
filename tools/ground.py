"""What lies where: a map of ground kinds (leaves, straw, dirt, pebbles, rock) and the colour of the whole valley floor seen from afar.
Writes assets/work/land/kinds.png (RGBA: russet leaves, straw, trodden dirt, pebbles), colour.png, hills.png and tinted ground scans.
Run: python -I tools/ground.py   (after land.py and layout.py)"""
import json, os
import numpy as np
from scipy import ndimage as nd
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); L = ROOT + '/assets/work/land/'; TX = ROOT + '/assets/raw/textures/'; N = 2048; HALF = 176
S = json.load(open(ROOT + '/tools/scene.json')); C = np.load(L + 'core.npy'); D = np.load(L + 'path.npy'); g = np.fromfile(ROOT + '/public/assets/land/height.bin', '<u2').reshape(353, 353, 2); RIV = (g[..., 1].astype('f4') - 16000) / 1000; LAY = np.load(ROOT + '/assets/work/scene/layout.npz')
c = (np.arange(N) + .5) / N * 353 - .5; Z, X = np.meshgrid(c, c, indexing='ij'); up = lambda A: nd.map_coordinates(A, [Z, X], order=1, mode='nearest').astype('f4'); wx, wz = X - HALF, Z - HALF
def lumps(m, seed): a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((N, N), 'f4'), m * N / 353, mode='wrap'); return a / a.std()
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
h = up(C); gy, gx = np.gradient(nd.gaussian_filter(C, .6)); sl = up(np.hypot(gx, gy)); d = up(D); riv = up(RIV)
# the path's true distance near the first view is finer than a metre
NB = S['near']; nd_ = np.load(L + 'near_path.npy'); inb = (wx > NB[0]) & (wx < NB[2]) & (wz > NB[1]) & (wz < NB[3]); d = np.where(inb, nd.map_coordinates(nd_, [(wz - NB[1]) * 4, (wx - NB[0]) * 4], order=1, mode='nearest'), d)
T = LAY['trees']; canopy = np.zeros((N, N), 'f4'); kindmap = {}
for i, (n, r) in enumerate(zip(LAY['names'], (5, 4.5, 5.5, 2.6, 2))):
    m = np.zeros((N, N), 'f4'); q = T[T[:, 6] == i]; ix = ((q[:, 0] + HALF + .5) / 353 * N).astype(int); iz = ((q[:, 2] + HALF + .5) / 353 * N).astype(int); ok = (ix >= 0) & (ix < N) & (iz >= 0) & (iz < N); np.add.at(m, (iz[ok], ix[ok]), q[ok, 4] ** 2); s = r * .8 * N / 353; kindmap[str(n)] = nd.gaussian_filter(m, s) * 6.283 * s * s
hx, hz = S['hero']['at']; hero = np.exp(-((wx - hx) ** 2 + (wz - hz) ** 2) / 6.5 ** 2); canopy = np.clip(kindmap['oak'] + kindmap['maple'] + kindmap['ash'] * .7, 0, 1.6); firs = np.clip(kindmap['fir'] + kindmap['fir2'], 0, 1)
n1, n2, n3 = lumps(.35, 1), lumps(1.4, 2), lumps(6, 3)
w = S['path']['width'] / 2; dirt = 1 - ss(w - .62, w + .30, d + n1 * .13 + n2 * .10)
yard = np.zeros((N, N), 'f4')
for q in S['houses']: a = np.radians(q['turn']); u, v = wx - q['at'][0], wz - q['at'][1]; e = np.maximum(abs(u * np.cos(a) + v * np.sin(a)) - q['size'][0] / 2, abs(-u * np.sin(a) + v * np.cos(a)) - q['size'][1] / 2); yard = np.maximum(yard, 1 - ss(.3, 2.6, e + n2 * .5))
dirt = np.maximum(dirt, yard * .9); rock = ss(.85, 1.35, sl + .07 * n2); pebble = (1 - ss(.3, 3.2, riv + n2 * .8)) * (1 - rock)
open_ = 1 - np.clip(canopy * .75 + firs * .6, 0, 1); straw = ss(-.25, .75, open_ * 1.35 - .62 + n2 * .36 + n1 * .20 + n3 * .26) * (1 - rock); straw = np.maximum(straw * (1 - hero * .75), (1 - ss(.15, .8, abs(d - w - .55))) * ss(-.4, .8, n2) * .6 * (d < 6))
russet = ss(-.2, .6, kindmap['oak'] * .9 + hero * 1.4 + firs * .5 - kindmap['maple'] * .6 - .35 + n2 * .35)
knoll = np.exp(-(((wx + 106) / 19) ** 2 + ((wz - 6) / 15) ** 2)); straw *= 1 - np.clip(knoll * 1.35, 0, 1) * (.80 + .2 * ss(-.5, .8, -n2)); russet *= 1 - knoll * .45      # the oaks drop their leaves over the whole knoll: mixed litter there, dry grass only in the meadows
dirt *= 1 - rock; straw *= (1 - dirt) * (1 - pebble); u8 = lambda a: np.clip(a * 255 + .5, 0, 255).astype('u1')
Image.fromarray(np.dstack([np.asarray(Image.fromarray(u8(k)).resize((1024, 1024), Image.BOX)) for k in (russet, straw, dirt, pebble)]), 'RGBA').save(L + 'kinds.png')      # one channel at a time: shrunk together, an empty last channel would wipe the others
# scans, pulled to the paintings' palette: same detail, new mean colour (sRGB) and less saturation
LAYERS = dict(leaves=('leaves_forest_ground', (147, 120, 109), .58, .82), russet=('dry_decay_leaves', (156, 112, 94), .78, .95), straw=('withered_grass', (163, 142, 131), .70, 1.0), dirt=('stony_dirt_path', (150, 131, 126), .5, .75), pebbles=('ganges_river_pebbles', (150, 144, 146), .5, 1.0), rock=('cliff_side', (150, 132, 126), .5, .9)); means = {}
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, None) ** (1 / 2.4) - .055); small = {}
os.makedirs(ROOT + '/assets/work/ground', exist_ok=True)
for k, (src, mean, sat, con) in LAYERS.items():
    a = lin(np.asarray(Image.open(f'{TX}{src}/Diffuse.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype('f4') / 255); l = a @ np.array([.2126, .7152, .0722], 'f4'); a = l[..., None] + (a - l[..., None]) * sat; m = a.mean((0, 1)); a = np.clip(a, 1e-4, None); lm = l.mean(); a = a * ((np.maximum(l, 1e-3) / lm) ** (con - 1))[..., None]; a *= lin(np.array(mean) / 255) / a.mean((0, 1)); means[k] = a.mean((0, 1)); Image.fromarray(u8(srgb(np.clip(a, 0, 1)))).save(f'{ROOT}/assets/work/ground/{k}.png'); small[k] = np.asarray(nd.zoom(a, (1 / 16, 1 / 16, 1), order=1))
json.dump({k: [round(float(x), 5) for x in v] for k, v in means.items()}, open(ROOT + '/assets/work/ground/means.json', 'w'))
def tiled(k, size): q = small[k]; m = q.shape[0]; return np.stack([nd.map_coordinates(q[..., i], [(wz / size * m) % m, (wx / size * m) % m], order=1, mode='wrap') for i in range(3)], -1)
W = dict(dirt=dirt, pebbles=pebble * (1 - dirt), rock=rock, straw=straw); rest = np.clip(1 - sum(W.values()), 0, 1); W['russet'] = rest * russet; W['leaves'] = rest * (1 - russet)
col = sum(W[k][..., None] * (tiled(k, 2.5) * .5 + means[k] * .5) for k in W) / np.maximum(sum(W.values()), 1e-3)[..., None]
yellow = np.clip(kindmap['maple'] * .8, 0, 1)[..., None] * W['leaves'][..., None]; col = col * (1 - yellow * .45) + lin(np.array([196, 148, 82]) / 255) * yellow * .45                # maples drop yellow carpets
col *= (1 + n3 * .06 + n2 * .05)[..., None]; Image.fromarray(u8(srgb(np.clip(col, 0, 1))).astype('u1')).save(L + 'colour.png')
# --- the hills around: dark woods and pale fields, 3 m a pixel -------------------------------------
wd = np.load(ROOT + '/assets/work/scene/woods.npy'); FAR = np.load(L + 'far.npy'); M = 1024; r = np.random.default_rng(12); c = (np.arange(M) + .5) / M; Z2, X2 = np.meshgrid(c, c, indexing='ij'); sm = lambda s, k: (lambda a: a / a.std())(nd.gaussian_filter(np.random.default_rng(k).standard_normal((M, M), 'f4'), s))
wd = nd.map_coordinates(nd.gaussian_filter(wd, 1), [Z2 * wd.shape[0] - .5, X2 * wd.shape[0] - .5], order=1, mode='nearest'); fh = nd.map_coordinates(FAR, [Z2 * 400, X2 * 400], order=1); m1, m2, m3 = sm(1.1, 31), sm(5, 32), sm(26, 33)
k = ss(.28, .5, wd + m1 * .05 + m2 * .05)[..., None]; wood = lin(np.array([104, 82, 86]) / 255) * (1 + (m1 * .16 + m2 * .1)[..., None]); gold = lin(np.array([158, 112, 78]) / 255); t = ss(-.2, 1.3, m2 * .8 + m3 * .7)[..., None]; wood = wood * (1 - t * .6) + gold * t * .6; field = lin(np.array([206, 192, 186]) / 255) * (1 + (m2 * .05 + m3 * .06)[..., None]); rv = (1 - ss(.2, .9, fh))[..., None]
col2 = (field * (1 - k) + wood * k) * (1 - rv) + lin(np.array([120, 116, 126]) / 255) * rv; Image.fromarray(u8(srgb(np.clip(col2, 0, 1)))).save(L + 'hills.png')
w2 = np.load(ROOT + '/assets/work/scene/woods_wide.npy').astype('f4'); M = 2048; m1, m2, m3 = sm(1.0, 41), sm(4, 42), sm(22, 43); k = ss(.3, .55, w2 + m1 * .05 + m2 * .04)[..., None]; hedge = (ss(1.9, 2.4, m2) * (1 - k[..., 0]))[..., None] * .7
wood = lin(np.array([84, 77, 98]) / 255) * (1 + (m1 * .14 + m2 * .1)[..., None]); t = ss(.2, 1.6, m2 * .7 + m3 * .7)[..., None]; wood = wood * (1 - t * .45) + gold * t * .45; field = lin(np.array([218, 211, 213]) / 255) * (1 + (m2 * .035 + m3 * .06)[..., None]); k = np.maximum(k, hedge); Image.fromarray(u8(srgb(np.clip(field * (1 - k) + wood * k, 0, 1)))).save(L + 'hills_wide.png')
print({k: round(float(v.mean()), 3) for k, v in W.items()}); Image.fromarray(u8(srgb(np.clip(col, 0, 1)))).crop((100, 700, 1300, 1400)).save('/tmp/claude-0/s/424807734066/scratchpad/shots/colour.png') if os.path.isdir('/tmp/claude-0/s/424807734066/scratchpad/shots') else None
