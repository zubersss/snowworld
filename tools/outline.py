"""Traces a mask and keeps the k most important corners."""
import numpy as np
from scipy import ndimage as nd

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
