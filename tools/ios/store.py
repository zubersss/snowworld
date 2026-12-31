"""Puts the game's own screens (photographed over black and over white on Apple's simulator) over the pictures the game drew: the App Store's screenshots.
store.py folder-with-the-layers [names of the pictures to make, all if none]"""
import glob, sys, numpy as np
from PIL import Image
src = sys.argv[1]; W, H = 2622, 1206
def layer(name):
    b, w = (Image.open(glob.glob(f'{src}/tour-*-ui-{name}-{k}.png')[0]).convert('RGB') for k in 'bw')
    if b.height > b.width: b, w = b.rotate(90, expand=True), w.rotate(90, expand=True)
    b, w = (np.asarray(i.resize((W, H)) if i.size != (W, H) else i, dtype=np.float32) for i in (b, w))
    return b, np.clip(1 - (w - b) / 255, 0, 1)
for i, (name, back) in enumerate([('storm', 'storm'), ('fire', 'fire'), ('water', 'water'), ('light', 'light'), ('wheel', 'water'), ('coat', 'coat'), ('home', 'home')], 1):
    if sys.argv[2:] and name not in sys.argv[2:]: continue
    c, a = layer(name); p = np.asarray(Image.open(f'docs/store/art/posters/{back}.jpg').convert('RGB').resize((W, H)), dtype=np.float32)
    # the simulator paints the camera's island into its photographs; a picture taken on a real iPhone does not have it
    x0, x1, y0, y1 = 30, 165, 400, 806; hole = (c[y0:y1, x0:x1].max(2) < 6) & (a[y0:y1, x0:x1].min(2) > .97)
    if name in ('home', 'coat', 'wheel'):
        for y in range(y0, y1):
            row = np.where(hole[y - y0])[0]
            if len(row): l, r = x0 + row.min() - 5, x0 + row.max() + 6; c[y, l:r] = np.linspace(c[y, l - 1], c[y, r], r - l); a[y, l:r] = np.linspace(a[y, l - 1], a[y, r], r - l)
    else: a[y0:y1, x0:x1] = 0; c[y0:y1, x0:x1] = 0
    out = np.clip(c + p * (1 - a), 0, 255).astype(np.uint8); Image.fromarray(out).save(f'docs/store/screenshots/{i}-{name}.png', optimize=True)
