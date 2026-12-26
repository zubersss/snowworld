"""Snow as the wind leaves it: one square of relief, laid over and over across the valley, and the ways people have worn through it.
Writes assets/work/land/drift.png (slope x, slope z, how high it lies, fine grain) and ways.png (distance from the middle of a way, direction to it x and z, how worn).
Run: python -I tools/drifts.py [drift|ways]"""
import json, os, sys, heapq
import numpy as np
from scipy import ndimage as nd
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); L = ROOT + '/assets/work/land/'
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); u8 = lambda a: np.clip(a * 255 + .5, 0, 255).astype('u1')

def drift(N=1024, TILE=9.0):
    """x is down the wind. Heights in metres."""
    rng = np.random.default_rng(7); f = np.fft.fftfreq(N, TILE / N); FX, FZ = np.meshgrid(f, f)
    def waves(lx, lz, width=.55):        # noise whose waves are about lx long down the wind and lz across it
        k = np.sqrt((FX * lx) ** 2 + (FZ * lz) ** 2); a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-((np.log(np.maximum(k, 1e-6))) / width) ** 2)).real; return a / a.std()
    c = np.arange(N); Z, X = np.meshgrid(c, c, indexing='ij'); warp = lambda a, dx, dz: nd.map_coordinates(a, [(Z + dz) % N, (X + dx) % N], order=1, mode='wrap'); px = N / TILE
    sweep = waves(3.4, 2.6, .5); meander = waves(2.6, 2.6, .5); long = sweep * .040 + waves(1.7, 1.2, .45) * .014
    long = warp(long, -long * 7.0 * px, 0)                                                                  # the lee side of a drift is the steep one
    # wind-cut ridges: long tongues that lie down the wind, sharp at their noses, only where the wind has worked
    r = 1 - np.abs(waves(1.9, .46, .5)); r = np.clip(r, -.6, 1); r2 = 1 - np.abs(waves(.9, .24, .5)); r2 = np.clip(r2, -.6, 1); where = ss(-.5, 1.0, waves(2.2, 1.5, .4))
    cut = warp(r, meander * .10 * px, meander * .12 * px) * .020 + warp(r2, meander * .06 * px, meander * .08 * px) * .008; cut = nd.gaussian_filter(cut, .5, mode='wrap') * where; cut = warp(cut, -cut * 3.2 * px, 0)
    ripple = np.sin((X / px + meander * .11) * 2 * np.pi / (TILE / 56)) ; ripple = (ripple + .35 * np.sin((X / px + meander * .11) * 4 * np.pi / (TILE / 56) + .8)) * .0011 * ss(.1, 1.1, waves(1.6, 1.6, .4)) * (1 - where * .6)
    # what has dropped from the trees, and what has rolled: small lumps, and the pits they made
    bits = np.zeros((N, N)); n = 150; at = rng.integers(0, N, (n, 2)); R = rng.gamma(2.2, .012, n) + .010
    for (i, j), q in zip(at, R):
        e = int(q * 3 * px) + 2; o = np.arange(-e, e + 1); ZZ, XX = np.meshgrid(o, o, indexing='ij'); d = np.hypot(ZZ * rng.uniform(.8, 1.2), XX * rng.uniform(.8, 1.2)) / px / q; s = np.exp(-d ** 2 * 1.3) * q * rng.choice([.42, -.34, .26]) + np.exp(-((d - 1.25) / .35) ** 2) * q * .06; bits[np.ix_((i + o) % N, (j + o) % N)] += s
    grain = waves(.055, .045, .7) * .0011 + waves(.02, .02, .6) * .00035
    h = long + cut + ripple + bits + grain; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 / px); gz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 / px)
    low = h - nd.gaussian_filter(h, .55 * px, mode='wrap'); high = np.clip(.5 + low / .055 * .5 + (long / long.std()) * .07, 0, 1); fine = np.clip(.5 + (h - nd.gaussian_filter(h, .05 * px, mode='wrap')) / .006 * .5, 0, 1)
    print('slopes', np.abs(gx).mean().round(3), np.percentile(np.abs(gx), 99).round(3), 'height', np.ptp(h).round(3))
    Image.fromarray(np.dstack([u8(gx * .8 + .5), u8(gz * .8 + .5), u8(high), u8(fine)]), 'RGBA').save(L + 'drift.png')
    s = np.array([.75, .5, .43]); nn = np.dstack([-gx, np.ones_like(gx), -gz]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); Image.fromarray(u8(np.clip(nn @ s, 0, 1) * .95)).save('/tmp/claude-0/s/424807734066/scratchpad/shots/drift.png')
def ways(N=1024):
    """The roads and paths of scene.json ("ways"), each led round trees, stones and houses and away from steep ground, then smoothed as feet and wheels would."""
    S = json.load(open(ROOT + '/tools/scene.json')); g = np.fromfile(ROOT + '/public/assets/land/height.bin', '<u2').reshape(353, 353, 2); m = json.load(open(ROOT + '/public/assets/land/height.json')); H = g[..., 0] / 65535 * (m['hi'] - m['lo']) + m['lo']; riv = (g[..., 1].astype('f4') - 16000) / 1000
    P = json.load(open(ROOT + '/public/assets/scene/place.json')); I = np.fromfile(ROOT + '/public/assets/scene/place.bin', '<f4').reshape(-1, 6); K = 2; n = 353 * K; c = (np.arange(n) + .5) / K - 176.5; Z, X = np.meshgrid(c, c, indexing='ij'); up = lambda a: nd.zoom(a, K, order=1, grid_mode=True, mode='nearest')
    gy, gx = np.gradient(nd.gaussian_filter(H, 1.2)); cost = 1 + up(np.hypot(gx, gy)) ** 2 * 60 + np.where(up(riv) < 1.2, 400, 0)
    for k, (a, q) in P['items'].items():
        r = 2.3 if k.startswith('fir') else 1.5 if k in ('oak', 'ash', 'maple', 'hero') else 1.5 if k[:4] in ('rock', 'stum', 'root', 'bush', 'shru') else 0
        if not r: continue
        for x, y, z, _, s, _ in I[a:a + q]:
            i, j = int((z + 176.5) * K), int((x + 176.5) * K); e = int((r + .9) * K) + 1; sl = np.s_[max(i - e, 0):i + e + 1, max(j - e, 0):j + e + 1]; cost[sl] = np.maximum(cost[sl], 60 * (1 - ss(r - .4, r + .8, np.hypot(X[sl] - x, Z[sl] - z))))
    for h in S['houses']: a = np.radians(h['turn']); u, v = X - h['at'][0], Z - h['at'][1]; e = np.maximum(abs(u * np.cos(a) + v * np.sin(a)) - h['size'][0] / 2, abs(-u * np.sin(a) + v * np.cos(a)) - h['size'][1] / 2); cost = np.maximum(cost, np.where(e < 1.6, 500, 1))
    def lead(p, q):
        s, t = [(int((b + 176.5) * K), int((a + 176.5) * K)) for a, b in (p, q)]; best = {s: 0}; came = {}; heap = [(0, s)]
        while heap:
            _, u = heapq.heappop(heap)
            if u == t: break
            for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1), (1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1)):
                v = u[0] + di, u[1] + dj
                if not (0 <= v[0] < n and 0 <= v[1] < n): continue
                w = best[u] + np.hypot(di, dj) * (cost[u] + cost[v]) / 2
                if w < best.get(v, 1e18): best[v] = w; came[v] = u; heapq.heappush(heap, (w + np.hypot(v[0] - t[0], v[1] - t[1]), v))
        o = [t]
        while o[-1] != s: o.append(came[o[-1]])
        return [((j + .5) / K - 176.5, (i + .5) / K - 176.5) for i, j in o[::-1]]
    c = (np.arange(N) + .5) / N * 353 - 176.5; ZZ, XX = np.meshgrid(c, c, indexing='ij'); D = np.full((N, N), 9., 'f4'); GX = np.zeros_like(D); GZ = np.zeros_like(D); W = np.zeros_like(D); lines = []
    for w in S['ways']:
        pts = []
        for p, q in zip(w['points'][:-1], w['points'][1:]): pts += lead(p, q)[bool(pts):]
        pts = np.array(pts); s = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]; t = np.arange(0, s[-1], .25); pts = np.c_[np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])]; pts = nd.gaussian_filter1d(pts, 9, axis=0, mode='nearest'); lines.append((w, pts)); wide = 1. if w['kind'] == 'cart' else .5
        from scipy.spatial import cKDTree
        d, i = cKDTree(pts).query(np.c_[XX.ravel(), ZZ.ravel()], distance_upper_bound=6); ok = np.isfinite(d) & (i < len(pts)); d = np.where(ok, d, 9).reshape(N, N); i = np.where(ok, i, 0); dx, dz = XX.ravel() - pts[i, 0], ZZ.ravel() - pts[i, 1]; l = np.maximum(np.hypot(dx, dz), 1e-6); end = np.minimum(t[np.minimum(i, len(t) - 1)], s[-1] - t[np.minimum(i, len(t) - 1)]).reshape(N, N); worn = wide * (1 if w.get('ends') else ss(0, 5, end)); near = d < D
        D = np.where(near, d, D); GX = np.where(near, (dx / l).reshape(N, N), GX); GZ = np.where(near, (dz / l).reshape(N, N), GZ); W = np.where(near, worn, W)
    W = nd.gaussian_filter(np.where(D < 5, W, 0), 1.2); np.savez(L + 'ways.npz', d=D, w=W); Image.fromarray(np.dstack([u8(D / 4), u8(GX * .5 + .5), u8(GZ * .5 + .5), u8(W)]), 'RGBA').save(L + 'ways.png')
    hard = [cost[tuple(np.clip((pts[:, ::-1] + 176.5) * K, 0, n - 1).astype(int).T)] for _, pts in lines]; print([(w['name'], len(p) // 4, int((h > 30).sum())) for (w, p), h in zip(lines, hard)]); json.dump([dict(name=w['name'], kind=w['kind'], points=np.round(p[::8], 2).tolist()) for w, p in lines], open(L + 'ways.json', 'w'))
if __name__ == '__main__':
    for k in sys.argv[1:] or ['drift', 'ways']: dict(drift=drift, ways=ways)[k]()
