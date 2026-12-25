"""Scanned skies (Poly Haven, CC0) graded to the paintings: cream at the skyline, pink above it, lilac and blue bands on top.
Writes public/assets/sky/<time>.bin (picture, finer near the skyline) and assets/work/sky/<time>.npy (light for Blender).
Run: python -I tools/sky.py [time]"""
import sys, os, json, numpy as np
from scipy import ndimage as nd
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = ROOT + '/public/assets/sky/'; WORK = ROOT + '/assets/work/sky/'; os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)
SC = json.load(open(ROOT + '/tools/scene.json')); BASE, CLOUD = 'qwantani_dusk_2_puresky', 'rocky_ridge_puresky'
def read_hdr(p):
    f = open(p, 'rb').read(); i = f.index(b'\n\n') + 2; j = f.index(b'\n', i); d = f[i:j].split(); h, w = int(d[1]), int(d[3])
    b = np.frombuffer(f, 'u1', offset=j + 1); o = 0; out = np.empty((h, w, 4), 'u1')
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(b[o]); o += 1
                if n > 128: out[y, x:x + n - 128, c] = b[o]; o += 1; x += n - 128
                else: out[y, x:x + n, c] = b[o:o + n]; o += n; x += n
    return out[..., :3].astype('f4') * np.exp2(out[..., 3:].astype('f4') - 136)
box = lambda a, k: a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, -1).mean((1, 3))
def scan(name):
    f = f'{WORK}{name}.npy'
    if not os.path.exists(f): a = read_hdr(f'{ROOT}/assets/raw/hdris/{name}.hdr'); np.save(f, box(a, a.shape[1] // 2048).astype('f4'))
    a = np.load(f); l = nd.gaussian_filter(a.mean(-1), 6, mode=('nearest', 'wrap')); return a, l[:480].max(0).argmax() / a.shape[1] * 360     # picture and the bearing of its glow
lin = lambda h: np.array([((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)], 'f4')
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def ramp(x, stops): xs = [s[0] for s in stops]; cs = np.array([lin(s[1]) * s[2] for s in stops]); return np.stack([np.interp(x, xs, cs[:, i]) for i in range(3)], -1)
# per time of day: colours by height above the skyline toward the sun and away from it, cloud lights and shades, the sun itself
TIMES = dict(
    sunset=dict(near=[(0, '#ffdcae', 1.25), (2.2, '#fbd0b0', 1.12), (5, '#f0c0b6', 1.0), (8.5, '#d3bccb', .92), (13, '#b9bfdd', .84), (30, '#93a6d2', .68), (90, '#6f86bb', .5)], away=[(0, '#e2c3bd', .86), (3, '#dcbcc4', .86), (7, '#c3b8d2', .8), (14, '#a6b2d8', .72), (35, '#869ccd', .58), (90, '#6f86bb', .48)], light='#ffd2bd', dark='#a5b0d8', cloud=.62, sun=[1, .70, .43], power=4.6, glow=.5))
def make(time):
    t = TIMES[time]; az, el = SC['sun'][time]; W, H = 2048, 400
    v = (np.arange(H) + .5) / H; e = 90 * v ** 2; a = (np.arange(W) + .5) / W * 360; E, A = np.meshgrid(e, a, indexing='ij')                       # rows start at the skyline
    d = lambda A, E: np.stack([np.sin(np.radians(A)) * np.cos(np.radians(E)), np.sin(np.radians(E)), -np.cos(np.radians(A)) * np.cos(np.radians(E))], -1); D = d(A, E); sun = d(np.array(float(az)), np.array(float(el)))
    side = np.clip(D[..., [0, 2]] @ (sun[[0, 2]] / np.hypot(sun[0], sun[2])), -1, 1) * .5 + .5; k = ss(.35, 1, side)[..., None]; c = ramp(E, t['near']) * k + ramp(E, t['away']) * (1 - k)
    b, bz = scan(BASE); q = b.mean(-1); f = lambda im, A, E, m='wrap': nd.map_coordinates(im, [(90 - E) / 180 * im.shape[0] - .5, (A % 360) / 360 * im.shape[1] - .5], order=1, mode=m)
    bank = f(np.log(np.maximum(q, 1e-3)) - np.log(np.maximum(nd.gaussian_filter(q, (30, 80), mode=('nearest', 'wrap')), 1e-3)), A - az + bz, np.clip(E * .9 + 1.2, 0, 89)); c = c * np.exp(np.clip(bank, -.5, .5) * .55)[..., None]        # the real scan's low cloud bank
    cl, cz = scan(CLOUD); q = np.log(np.maximum(cl.mean(-1), 1e-3)); hi = nd.gaussian_filter(q, (1.4, 3), mode=('nearest', 'wrap')) - nd.gaussian_filter(q, (34, 90), mode=('nearest', 'wrap')); hi /= hi[:480].std()
    # high streaks: the scan's upper sky brought down to where the picture looks, slanting like the painted ones
    m = f(hi, (A - az) * .8 + cz + E * 1.1 + 18, np.clip(10 + 52 * (1 - np.exp(-E / 15)), 1, 88)); m = m + .5 * f(hi, (A - az) * 1.6 + cz + 140 - E * 2.2, np.clip(14 + 48 * (1 - np.exp(-E / 11)), 1, 88)); m = 1 / (1 + np.exp(-m * 1.7)); on = (ss(1.2, 6, E) * (1 - .55 * ss(35, 80, E)) * t['cloud'])[..., None]; L = c.mean(-1, keepdims=True); m = m[..., None]
    c = c * (1 - on) + on * (lin(t['light']) / lin(t['light']).mean() * L * 1.13 * m + lin(t['dark']) / lin(t['dark']).mean() * L * .92 * (1 - m)); c = c * .45 + .55 * c
    cs = np.clip(D @ sun, 0, 1); warm = np.array([1, .72, .45], 'f4'); c = c + warm * (cs ** 6 * .10 + cs ** 40 * .22 + cs ** 400 * 1.2)[..., None] * t['glow']; c = np.maximum(c, 1e-4).astype('f4')
    mx = c.max(-1); ex = np.ceil(np.log2(mx)); r = np.dstack([np.clip(c * (np.exp2(-ex) * 256)[..., None], 0, 255), ex + 128]).astype('u1'); open(f'{OUT}{time}.bin', 'wb').write(np.array([W, H], '<u4').tobytes() + r.tobytes())
    # for Blender: ordinary round-the-world picture, 512 x 256, dark earth below, no sun disc
    a2 = (np.arange(512) + .5) / 512 * 360; e2 = 90 - (np.arange(256) + .5) / 256 * 180; E2, A2 = np.meshgrid(e2, a2, indexing='ij'); vv = np.sqrt(np.clip(E2, 0, 90) / 90) * H - .5; env = np.stack([nd.map_coordinates(c[..., i], [vv, A2 / 360 * W - .5], order=1, mode='grid-wrap') for i in range(3)], -1); env = np.minimum(env, 1.6); env[E2 < 0] = [.10, .075, .065]; np.save(f'{WORK}{time}.npy', env.astype('f4'))
    w = np.cos(np.radians(E2)) * np.maximum(np.sin(np.radians(E2)), 0); irr = (env * w[..., None]).sum((0, 1)) * (np.pi / 256) * (2 * np.pi / 512); print(time, 'sky light on flat ground', irr.round(2), 'sun', t['power']); json.dump(dict(az=az, el=el, sun=[x * t['power'] for x in t['sun']], sky=[float(x) for x in irr]), open(f'{OUT}{time}.json', 'w'))
    s = c[:240][::-1]; s = np.clip(s, 0, 4) ; p = np.clip((s / (1 + s * .25)), 0, 1) ** (1 / 2.2) * 255; x0 = int((98.2 - 38) / 360 * W); Image.fromarray(p.astype('u1')[:, x0:x0 + int(76 / 360 * W)]).resize((1200, 420)).save('/tmp/claude-0/s/424807734066/scratchpad/shots/sky.png') if os.path.isdir('/tmp/claude-0/s/424807734066/scratchpad/shots') else None
for t in sys.argv[1:] or TIMES: make(t)
