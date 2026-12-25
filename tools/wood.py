"""One bark picture per tree: left quarter is a bark scan that repeats upward (twigs), the rest is the scanned trunk.
Writes colour+roughness and normal+shade. Run: python -I tools/wood.py"""
import os, numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW, WORK = ROOT + '/assets/raw/', ROOT + '/assets/work/models/'
S = dict(hero=('island_tree_01', '', 'bark_willow', 2048, (.62, .55, .55)), oak=('island_tree_02', '', 'bark_willow', 1024, (.62, .56, .58)), ash=('tree_small_02', '', 'jolcham_oak_bark_01', 1024, (.6, .57, .62)), maple=('jacaranda_tree', '_trunk', 'jolcham_oak_bark_01', 1024, (.62, .57, .6)), fir=('fir_sapling_medium', '_branches', 'bark_willow', 512, (.6, .52, .52)))
def img(f, w, h): return np.asarray(Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS)).astype('f4') / 255
for name, (src, part, bark, n, tint) in S.items():
    q = n // 4; w = n - q; T = lambda k: img(f'{RAW}models/{src}/textures/{src}{part}_{k}_2k.jpg', w, n); B = lambda k: np.tile(img(f'{RAW}textures/{bark}/{k}.jpg', n // 2, n // 2)[:, :q], (2, 1, 1))
    ta, tr, tn, ba, br, bn = T('diff'), T('arm'), T('nor_gl'), B('Diffuse'), B('arm'), B('nor_gl'); lum = lambda a: (a @ [.3, .59, .11])[..., None]
    ba = lum(ba) * (ta.mean((0, 1)) / ta.mean()) * .45 + ba * .55; ba = ba * (np.median(lum(ta)) / np.median(lum(ba)))      # twigs take the trunk's colour
    a = np.concatenate([ba, ta], 1); a = (lum(a) * .35 + a * .65) * np.array(tint); r = np.concatenate([br, tr], 1); nn = np.concatenate([bn, tn], 1)
    u8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype('u1')
    Image.fromarray(np.dstack([u8(a), u8(r[..., 1])]), 'RGBA').save(WORK + name + '_wood_ar.png'); Image.fromarray(u8(a)).save(WORK + name + '_wood_a.png'); Image.fromarray(np.dstack([u8(nn[..., :2]), u8(r[..., 0]), u8(lum(a)[..., 0])]), 'RGBA').save(WORK + name + '_wood_n.png'); print(name, a.mean((0, 1)))
