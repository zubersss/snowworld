"""HDR sky -> (1) small HDR for lighting, (2) sharper HDR of the sky half for the picture. Prints its colours.
Run: python -I tools/sky.py <hdri name> [hdri whose clouds are painted in as soft peach and blue bands]"""
import sys, os, numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); name = sys.argv[1]
OUT = ROOT + '/public/assets/sky/'; os.makedirs(OUT, exist_ok=True); os.makedirs(ROOT + '/assets/work/sky', exist_ok=True)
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
def write_hdr(p, a):
    m = a.max(-1); e = np.where(m > 1e-32, np.ceil(np.log2(np.maximum(m, 1e-32))), -128); s = np.exp2(-e) * 256
    r = np.dstack([np.clip(a * s[..., None], 0, 255), e + 128]).astype('u1')
    open(p, 'wb').write(np.array([a.shape[1], a.shape[0]], '<u4').tobytes() + r.tobytes())   # sizes, then RGBE pixels
box = lambda a, k: a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, 3).mean((1, 3))
a = read_hdr(f'{ROOT}/assets/raw/hdris/{name}.hdr'); H, W = a.shape[:2]
s = box(a, 16); lum = s @ [.2126, .7152, .0722]; y, x = np.unravel_index(lum.argmax(), lum.shape)
print(name, a.shape, 'max', a.max(), 'brightest: azimuth', round((x + .5) / lum.shape[1] * 360 - 180, 1), 'elev', round(90 - (y + .5) / lum.shape[0] * 180, 1))
hx = lambda c: '#%02x%02x%02x' % tuple((np.clip(c / (1 + c) * 1.6, 0, 1) ** (1 / 2.2) * 255).astype(int))
for el in (70, 40, 20, 8, 2): r = s[int((90 - el) / 180 * s.shape[0])]; print(' elev', el, 'toward sun', hx(r[x]), 'side', hx(r[(x + r.shape[0] // 4) % r.shape[0]]), 'away', hx(r[(x + r.shape[0] // 2) % r.shape[0]]))
# the ground half is replaced by its own horizon colour so it lights the land softly from below
l = box(a, 16); h = l.shape[0] // 2; up = l[:h] * np.sin(np.linspace(np.pi / 2, 0, h))[:, None, None]
l[h:] = up.mean((0, 1)) * 2 * np.array([.30, .215, .16]); write_hdr(OUT + 'light.bin', l)
b = box(a, 4)[:H // 8 + 16]                       # sky half only, plus a few rows under the horizon
if len(sys.argv) > 2:                            # cloud pattern of a second scan, lined up on the sun
    from scipy.ndimage import gaussian_filter
    c = box(read_hdr(f'{ROOT}/assets/raw/hdris/{sys.argv[2]}.hdr'), 4) @ [.2126, .7152, .0722]
    cl = gaussian_filter(c, 4, mode='wrap'); sun2 = cl[:H // 8].max(0).argmax(); c = np.roll(c, int((x + .5) / lum.shape[1] * c.shape[1]) - sun2, 1)[:b.shape[0]]
    lg = np.log(np.maximum(c, 1e-4)); d = gaussian_filter(lg, (1.2, 2), mode=('nearest', 'wrap')) - gaussian_filter(lg, (26, 60), mode=('nearest', 'wrap'))
    el = np.clip(1 - np.arange(b.shape[0]) / (H / 8), 0, 1); m = 1 / (1 + np.exp(-np.clip(d / d[: H // 8 - 12].std(), -3, 3) * 1.5)); k = (np.clip((el - .02) / .1, 0, 1) * np.clip(1.6 - el * 1.4, 0, 1))[:, None, None]
    tint = np.array([.80, .93, 1.22]) * (1 - m[..., None]) + np.array([1.42, 1.13, .98]) * m[..., None]; b = b * (1 + (tint - 1) * k)
write_hdr(OUT + 'sky.bin', b); print(' sky', b.shape, os.path.getsize(OUT + 'sky.bin') // 1024, 'KB')
