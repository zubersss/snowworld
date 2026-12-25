"""Scanned autumn leaves -> one picture sheet and one cut-out outline per leaf, so the game needs no see-through cards.
Run: python -I tools/leaves.py   (numpy, scipy, pillow)"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = ROOT + '/assets/raw/leaves/'; WORK = ROOT + '/assets/work/leaves/'; os.makedirs(WORK, exist_ok=True)
# rows of the sheet: which scans dress which kind of tree
KINDS = {'oak': ['012', '030'], 'maple': ['028', '027', '021'], 'beech': ['011', '008', '015'], 'elm': ['007', '008']}
COLS, CELL = 8, 256

def cut(sid):
    d = f'{RAW}LeafSet{sid}/LeafSet{sid}_1K-JPG_'; c = np.asarray(Image.open(d + 'Color.jpg').convert('RGB')).astype('f4'); a = np.asarray(Image.open(d + 'Opacity.jpg').convert('L')).astype('f4') / 255
    lab, n = nd.label(nd.binary_dilation(a > .5, iterations=2)); out = []
    for i, s in enumerate(nd.find_objects(lab)):
        m = (lab[s] == i + 1) & (a[s] > .5)
        if m.sum() > 1500: out.append((c[s], m, sid))
    return out

def outline(m, k):
    """Leaf mask (tip up) -> k-point outline that keeps the area, by dropping the least important corners first."""
    lab, n = nd.label(m); m = lab == 1 + np.argmax(nd.sum(m, lab, range(1, n + 1))); m = nd.binary_fill_holes(m); h, w = m.shape; y, x = np.nonzero(m); cy, cx = y.mean(), x.mean()
    p = np.pad(m, 1); start = np.argwhere(p)[0]; dirs = [(0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1)]; cur = tuple(start); d = 0; path = [cur]
    for _ in range(20000):                              # walk round the edge
        for i in range(8):
            e = (d + 6 + i) % 8; q = (cur[0] + dirs[e][0], cur[1] + dirs[e][1])
            if p[q]: cur, d = q, e; break
        if cur == tuple(start) and len(path) > 8: break
        path.append(cur)
    P = np.array(path, 'f4')[::3] - 1; P = P[:, ::-1] + .5
    while len(P) > k:
        a, b, c = np.roll(P, 1, 0), P, np.roll(P, -1, 0); area = np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])); P = np.delete(P, np.argmin(area), 0)
    return P

sheet = np.zeros((len(KINDS) * CELL, COLS * CELL, 3), 'u1'); info = {}
for r, (kind, sets) in enumerate(KINDS.items()):
    pool = [cut(s) for s in sets]; leaves = [q[i] for i in range(max(map(len, pool))) for q in pool if i < len(q)][:COLS]; info[kind] = []
    for i, (c, m, sid) in enumerate(leaves):
        y, x = np.nonzero(m); pts = np.c_[x, y].astype('f4'); mean = pts.mean(0); _, _, vt = np.linalg.svd((pts - mean)[::7], full_matrices=False); ax = vt[0]
        t = (pts - mean) @ ax; side = (pts - mean) @ np.array([-ax[1], ax[0]]); width = lambda lo, hi: np.ptp(side[(t >= lo) & (t <= hi)]) if ((t >= lo) & (t <= hi)).sum() > 4 else 0
        lo, hi = t.min(), t.max(); L = hi - lo
        if width(lo, lo + .13 * L) > width(hi - .13 * L, hi): ax = -ax     # the thin end is the stalk: turn it to the bottom
        blade = nd.binary_opening(np.pad(m, 12), iterations=6)[12:-12, 12:-12]; thin, n = nd.label(m & ~nd.binary_dilation(blade, iterations=3))
        if n:                                            # a real stalk is the thin part that reaches furthest from the blade
            b = np.argwhere(blade).mean(0); best = max(range(1, n + 1), key=lambda j: np.linalg.norm(np.argwhere(thin == j) - b, axis=1).max() if (thin == j).sum() > 25 else 0); q = np.argwhere(thin == best); far = q[np.argmax(np.linalg.norm(q - b, axis=1))]
            root = q[np.argmin(np.linalg.norm(q - b, axis=1))]
            if kind == 'maple': v = b - root; ax = np.array([v[1], v[0]]) / np.linalg.norm(v)
        ang = np.degrees(np.arctan2(ax[1], ax[0])) + 90   # ax runs from stalk to tip: tip goes up
        idx = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); full = c[idx[0], idx[1]]   # leaf colour carried past its edge
        pad = int(np.hypot(*m.shape)); im = Image.fromarray(np.pad(full, ((pad, pad), (pad, pad), (0, 0)), mode='edge').astype('u1')).rotate(ang, Image.BICUBIC); mm = np.asarray(Image.fromarray(np.pad(m, pad).astype('u1') * 255).rotate(ang, Image.BICUBIC)) > 127
        yy, xx = np.nonzero(mm); stalk = np.bincount(yy, minlength=mm.shape[0]); y0, y1 = yy.min(), yy.max()
        while stalk[y1 - 1] < .07 * np.ptp(xx) + 2: y1 -= 1                # drop the bare stalk
        x0, x1 = xx.min(), xx.max(); s = max(y1 - y0, x1 - x0) * 1.04; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; box = [int(cx - s / 2), int(cy - s / 2), int(cx + s / 2), int(cy + s / 2)]
        cell = np.asarray(im.crop(box).resize((CELL, CELL), Image.LANCZOS)); mask = np.asarray(Image.fromarray(mm).crop((box[0], box[1], box[2], y1)).resize((CELL, int(CELL * (y1 - box[1]) / (box[3] - box[1]))), Image.BILINEAR))
        sheet[r * CELL:(r + 1) * CELL, i * CELL:(i + 1) * CELL] = cell
        k = 14 if kind in ('oak', 'maple') else 9; P = outline(mask, k) / CELL
        info[kind].append(dict(cell=[i, r], set=sid, full=np.round(P, 4).tolist(), mid=np.round(outline(mask, 6) / CELL, 4).tolist(), base=[round(float(P[np.argmax(P[:, 1]), 0]), 4), round(float(P[:, 1].max()), 4)], colour=(c[m].mean(0) / 255).round(3).tolist()))
    print(kind, len(info[kind]), [l['colour'] for l in info[kind]][:4])
Image.fromarray(sheet).save(WORK + 'sheet.png'); json.dump(dict(cols=COLS, rows=len(KINDS), kinds=info), open(WORK + 'leaves.json', 'w'))
from PIL import ImageDraw
im = Image.fromarray(sheet); d = ImageDraw.Draw(im)
for k in info.values():
    for l in k:
        for key, col in (('full', 'white'), ('mid', 'cyan')): p = [((l['cell'][0] + x) * CELL, (l['cell'][1] + y) * CELL) for x, y in l[key]]; d.line(p + p[:1], fill=col, width=2)
im.save(WORK + 'check.png')
