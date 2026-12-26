"""Scanned skies (Poly Haven, CC0) graded to the paintings: cream at the skyline, pink above it, lilac and blue bands on top.
Writes public/assets/sky/<time>.bin (picture, finer near the skyline) and assets/work/sky/<time>.npy (light for Blender).
Run: python -I tools/sky.py [time]"""
import sys, os, json, numpy as np
from scipy import ndimage as nd
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT + '/tools'); import film; OUT = ROOT + '/public/assets/sky/'; WORK = ROOT + '/assets/work/sky/'; os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)
SC = json.load(open(ROOT + '/tools/scene.json')); BASE, CLOUD, FAN = 'qwantani_dusk_2_puresky', 'rocky_ridge_puresky', 'scythian_tombs_puresky'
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
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def ramp(x, stops): xs = [q[0] for q in stops]; cs = np.log(film.light([q[1] for q in stops])); return np.exp(np.stack([np.interp(x, xs, cs[:, i]) for i in range(3)], -1))      # stops are colours as they must appear on screen
# per time of day: warm bands and cool bands by height above the skyline (screen colours read off the paintings), and the sun itself
TIMES = dict(
    sunset=dict(warm=[(0, (236, 224, 206)), (2.5, (231, 217, 202)), (5, (222, 205, 196)), (8, (213, 188, 186)), (13, (207, 177, 182)), (32, (180, 174, 196)), (90, (134, 152, 188))], cool=[(0, (228, 217, 204)), (2.5, (215, 206, 201)), (5, (196, 193, 199)), (8, (183, 184, 194)), (13, (176, 181, 194)), (32, (150, 164, 196)), (90, (122, 143, 184))],
        bands=[(-9, .2), (-2, .3), (-.9, -.7), (-.45, -.9), (-.1, .5), (.35, 1.3), (.75, .9), (1.15, -1.3), (1.7, -1.5), (2.2, .6), (3, 1.0), (4, -.4), (6, .3)], contrast=1.7, sun=[1, .93, .69], power=12.8, glow=.40,
        # across from the sun: the blue shadow of the earth low down, rose above it
        away=[(0, (186, 190, 210)), (2.5, (196, 191, 209)), (6, (212, 190, 200)), (11, (204, 184, 200)), (18, (178, 178, 204)), (34, (146, 162, 198)), (90, (112, 134, 182))], fan=True, soft=1.35, hue=[.89, .98, 1.13], **{'from': 86}),
    # a veiled moon over a winter wood: the colours are read off the owner's night picture, which has its own darks and lights
    night=dict(warm=[(0, (70, 80, 92)), (3, (82, 94, 106)), (8, (98, 113, 124)), (16, (94, 108, 120)), (32, (70, 82, 95)), (90, (36, 43, 55))], cool=[(0, (56, 65, 77)), (3, (62, 72, 84)), (8, (62, 72, 85)), (16, (50, 59, 72)), (32, (36, 43, 55)), (90, (22, 27, 37))],
        bands=[(-9, .2), (-2, .3), (-.9, -.7), (-.45, -.6), (-.1, .5), (.35, .9), (.75, .5), (1.15, -.9), (1.7, -.9), (2.2, .4), (3, .7), (4, -.3), (6, .2)], contrast=1.3, sun=[.84, .94, 1.0], power=3.3, glow=0, soft=.74, hue=[.88, 1.0, 1.12], moon=dict(size=1.15, light=(222, 232, 232), halo=.42), grade=dict(shadow=[.022, .027, .040], light=[.90, .95, .98], sat=1.06), **{'from': 60}))
def make(time):
    t = TIMES[time]; az, el = SC['sun'][time]; W, H = 4096 if TIMES[time].get('fan') else 2048, 400; day = film.SHADOW, film.LIGHT, film.SAT
    if 'grade' in t: film.SHADOW, film.LIGHT, film.SAT = np.array(t['grade']['shadow']), np.array(t['grade']['light']), t['grade']['sat']
    v = (np.arange(H) + .5) / H; e = 90 * v ** 2; a = (np.arange(W) + .5) / W * 360; E, A = np.meshgrid(e, a, indexing='ij')                       # rows start at the skyline
    d = lambda A, E: np.stack([np.sin(np.radians(A)) * np.cos(np.radians(E)), np.sin(np.radians(E)), -np.cos(np.radians(A)) * np.cos(np.radians(E))], -1); D = d(A, E); sun = d(np.array(float(az)), np.array(float(el)))
    b, bz = scan(BASE); q = b.mean(-1); f = lambda im, A, E, m='wrap': nd.map_coordinates(im, [(90 - E) / 180 * im.shape[0] - .5, (A % 360) / 360 * im.shape[1] - .5], order=1, mode=m)
    bank = f(np.log(np.maximum(q, 1e-3)) - np.log(np.maximum(nd.gaussian_filter(q, (30, 80), mode=('nearest', 'wrap')), 1e-3)), A - az + bz, np.clip(E * .9 + 1.2, 0, 89)); low = np.exp(np.clip(bank, -.5, .5) * .35)[..., None]        # the real scan's low cloud bank
    cl, cz = scan(CLOUD); q = np.log(np.maximum(cl.mean(-1), 1e-3)); hi = nd.gaussian_filter(q, (1.4, 3), mode=('nearest', 'wrap')) - nd.gaussian_filter(q, (34, 90), mode=('nearest', 'wrap')); hi /= hi[:480].std()
    # high streaks: the scan's cloud laid on a flat ceiling and drawn out along one bearing, so the bands fan up from a point low on the left like the painted strokes
    far = 1 / (np.tan(np.radians(np.minimum(E, 80))) + .10); b0 = np.radians(A - t['from']); u, w_ = far * np.cos(b0), far * np.sin(b0) + .05 * np.sin(far * np.cos(b0) * 1.7); wide = nd.gaussian_filter(hi, 5, mode=('nearest', 'wrap')); wide /= wide[:480].std(); px = lambda im, k, l, o: nd.map_coordinates(im, [220 + 190 * np.sin(w_ * k + o), (u * l + o * 300) % im.shape[1]], order=1, mode='grid-wrap')
    m = np.interp(w_, *zip(*t['bands'])) + .70 * px(wide, .55, 26, 1.3) + .60 * px(hi, 1.1, 34, 4.1) + .42 * px(hi, 2.6, 52, 2.2); m = (1 / (1 + np.exp(-m * t['contrast'])))[..., None]; m = m * ss(0, 2.5, E)[..., None] + .75 * (1 - ss(0, 2.5, E)[..., None]); c = np.exp(np.log(ramp(E, t['warm'])) * m + np.log(ramp(E, t['cool'])) * (1 - m)) * low
    if t.get('fan'):      # a scanned evening sky whose own streaks fan out from its glow: that glow is laid where the sun stands. What is lit takes the warm colours, the gaps the cool ones
        f_ = f'{WORK}{FAN}_4k.npy'
        if not os.path.exists(f_): np.save(f_, read_hdr(f'{ROOT}/assets/raw/hdris/{FAN}.hdr'))
        im = np.load(f_); k = im.shape[1] / 2048; q = np.log(np.maximum(im.mean(-1), 1e-3)); lo = nd.gaussian_filter(q, (6 * k, 6 * k), mode=('nearest', 'wrap')); bz = lo[int(480 * k * .6):int(500 * k)].max(0).argmax() / im.shape[1] * 360; hi = q - nd.gaussian_filter(q, (60 * k, 110 * k), mode=('nearest', 'wrap')); hi /= hi[:int(470 * k)].std(); fine = q - nd.gaussian_filter(q, (12 * k, 12 * k), mode=('nearest', 'wrap')); fine /= fine[:int(470 * k)].std(); hue = np.log(np.maximum(im, 1e-3)) - q[..., None]; hue -= hue[:int(490 * k)].mean((0, 1)); print('glow of the scan at', round(bz))
        up = np.clip(E * .92 + 3.0, 0, 89); A2 = A - az + bz; big, small = f(hi, A2, up), f(fine, A2, up); near = .5 + .5 * np.cos(np.radians(A - az)); side = ss(.10, .75, near)[..., None]; warm_, cool_ = np.log(ramp(E, t['warm'])), np.log(ramp(E, t['cool'])); away = np.log(ramp(E, t['away'])); m = (1 / (1 + np.exp(-(1.25 * big + .55 * small + .5 * (near - .5) + .15))))[..., None]; low_ = 1 - ss(0, 3, E)[..., None]
        lit = warm_ * side + (away * .55 + warm_ * .45) * (1 - side); gap = cool_ * side + away * (1 - side); m = m * (1 - low_) + .6 * low_; H_ = np.stack([f(hue[..., i], A2, up) for i in range(3)], -1); c = np.exp(lit * m + gap * (1 - m) + (np.clip(big, -2.2, 2.4)[..., None] * .13 + np.clip(small, -2, 2.4)[..., None] * .10 + H_ * .30) * (1 - low_ * .8)) * low
    cs = np.clip(D @ sun, 0, 1); warm = np.array([1, .72, .45], 'f4'); c = c + warm * (cs ** 6 * .10 + cs ** 40 * .22 + cs ** 400 * 1.2 + (cs ** 5000 * 5 if t.get('fan') else 0))[..., None] * t['glow']
    if 'moon' in t: m_ = t['moon']; off = np.degrees(np.arccos(np.clip(D @ sun, -1, 1))); peak = film.light([m_['light']])[0]; thin = np.clip(low[..., 0] * (.75 + .5 * m[..., 0]), .5, 1.3)[..., None]; ring = film.light([(150, 166, 176)])[0]; ring = ring / (ring @ np.array(film.W)) * (peak @ np.array(film.W)); c = c + ring * (np.exp(-(off / 5.5) ** 1.0) * m_['halo'] * .42 + np.exp(-(off / 22) ** 1.2) * .035)[..., None] * thin; k = ss(m_['size'] + .22, m_['size'] - .22, off)[..., None]; c = c * (1 - k) + peak * k * (.9 + .1 * thin)
    c = np.maximum(c, 1e-4).astype('f4')
    mx = c.max(-1); ex = np.ceil(np.log2(mx)); r = np.dstack([np.clip(c * (np.exp2(-ex) * 256)[..., None], 0, 255), ex + 128]).astype('u1'); open(f'{OUT}{time}.bin', 'wb').write(np.array([W, H], '<u4').tobytes() + r.tobytes())
    # for Blender: ordinary round-the-world picture, 512 x 256, dark earth below, no sun disc
    a2 = (np.arange(512) + .5) / 512 * 360; e2 = 90 - (np.arange(256) + .5) / 256 * 180; E2, A2 = np.meshgrid(e2, a2, indexing='ij'); vv = np.sqrt(np.clip(E2, 0, 90) / 90) * H - .5; env = np.stack([nd.map_coordinates(c[..., i], [vv, A2 / 360 * W - .5], order=1, mode='grid-wrap') for i in range(3)], -1); env = np.minimum(env, 6); w = np.cos(np.radians(E2)) * np.maximum(np.sin(np.radians(E2)), 0); env *= t['soft'] / ((env * w[..., None]).sum((0, 1)).mean() * (np.pi / 256) * (2 * np.pi / 512)); free = (env * w[..., None]).sum((0, 1)); env *= np.array(t['hue']) * free.mean() / free; env[E2 < 0] = [.46, .46, .50]; np.save(f'{WORK}{time}.npy', env.astype('f4'))
    w = np.cos(np.radians(E2)) * np.maximum(np.sin(np.radians(E2)), 0); irr = (env * w[..., None]).sum((0, 1)) * (np.pi / 256) * (2 * np.pi / 512); print(time, 'sky light on flat ground', irr.round(2), 'sun', t['power']); json.dump(dict(az=az, el=el, sun=[x * t['power'] for x in t['sun']], sky=[float(x) for x in irr], **({'grade': t['grade']} if 'grade' in t else {})), open(f'{OUT}{time}.json', 'w'))
    s = c[:240][::-1]; full = np.clip(film.show(np.clip(c[::-1], 0, 4)), 0, 1) * 255; Image.fromarray(full.astype('u1')).resize((2048, 500)).save(f'/tmp/claude-0/s/424807734066/scratchpad/shots/skyfull_{time}.png') if os.path.isdir('/tmp/claude-0/s/424807734066/scratchpad/shots') else None; s = np.clip(s, 0, 4) ; p = np.clip(film.show(s), 0, 1) * 255; x0 = int((98.2 - 38) / 360 * W); Image.fromarray(p.astype('u1')[:, x0:x0 + int(76 / 360 * W)]).resize((1200, 420)).save(f'/tmp/claude-0/s/424807734066/scratchpad/shots/sky_{time}4.png') if os.path.isdir('/tmp/claude-0/s/424807734066/scratchpad/shots') else None
    film.SHADOW, film.LIGHT, film.SAT = day
for t in sys.argv[1:] or TIMES: make(t)
