"""Scanned trees -> light bare trees after the first snow, with 4 detail levels.
Trunk: the scan, thinned, snow lying on it. Branches: re-meshed as light tubes along the scanned ones, each with its own snow on top.
Fine twigs: real branch ends of the scans, in 3D close by and as pictures (lace.py) further off, where the scanned leaves were.
Run: python tools/blender/trees.py hero|ash|lime|...   (bpy, numpy, scipy)"""
import sys, os, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy import ndimage as nd
L = json.load(open(ROOT + '/assets/work/leaves/leaves.json')); STRIP = .25          # left quarter of each wood picture is plain bark that repeats upward

SPEC = {
    # tris: trunk triangles, twigs: branches kept as real wood, ends: (places, twigs each) of real branch ends in 3D, lace: pictures of branch ends - each per detail level. limbs: branches the ends may grow from. size: metres
    'hero': dict(src='island_tree_01', scale=2.9, slim=.34, stretch=(.7, 5.0, 1.42), size=1.35, tris=(22000, 7000, 1800, 420), twigs=(2600, 1100, 420, 90), ends=((600, 14), (260, 6)), lace=(280, 260, 220, 110), clear=.42, skirt=2.6, heap=.17, limbs=900, bark=.9, seed=3),
    'oak': dict(src='island_tree_02', scale=3.1, size=1.5, tris=(9000, 3000, 800, 240), twigs=(1300, 340, 220, 60), ends=((420, 12), (110, 5)), lace=(200, 300, 200, 90), clear=.36, heap=.12, limbs=700, bark=.9, seed=5),
    'ash': dict(src='tree_small_02', scale=3.5, size=2.0, tris=(8000, 2600, 800, 220), twigs=(751, 320, 240, 80), ends=((400, 12), (130, 5)), lace=(200, 340, 220, 90), clear=.50, heap=.10, limbs=500, bark=.8, seed=7),
    'maple': dict(src='jacaranda_tree', scale=.82, size=1.7, tris=(9000, 3000, 800, 240), twigs=(1500, 380, 260, 60), ends=((440, 11), (140, 5)), lace=(240, 420, 260, 110), clear=.28, heap=.11, limbs=900, bark=.8, seed=9),
}

def skeletons(P, T):
    """Splits tube meshes into centre lines: (points, radii) per twig, thick end first, plus how big each one is."""
    n, l = islands(P, T); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); w = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) + 1e-7
    G = csr_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P),) * 2)
    first = np.unique(l, return_index=True)[1]; far = lambda s: dijkstra(G, directed=False, indices=s, min_only=True)
    d = far(first); o = np.lexsort((d, l)); last = o[np.r_[np.flatnonzero(np.diff(l[o])), len(o) - 1]]; d = far(last)
    o = np.lexsort((d, l)); st = np.searchsorted(l[o], np.arange(n + 1)); out = []
    for i in range(n):
        v = o[st[i]:st[i + 1]]; dd = d[v]; LL = dd.max()
        if len(v) < 6 or LL < 1e-5: continue
        k = int(np.clip(round(LL / max(LL / 14, .02)), 2, 14)); b = np.minimum((dd / LL * (k + 1)).astype(int), k); c = []; r = []
        for j in range(k + 1):
            q = P[v[b == j]]
            if len(q) < 2: continue
            m = q.mean(0); c.append(m); r.append(np.linalg.norm(q - m, axis=1).mean())
        if len(c) < 2: continue
        c, r = np.array(c), np.array(r); ax = np.gradient(c, axis=0); ax /= np.linalg.norm(ax, axis=1, keepdims=True) + 1e-9
        rr = [np.linalg.norm(np.cross(P[v[b == j]] - c[m], ax[m]), axis=1).mean() if (b == j).sum() > 2 else r[m] for m, j in enumerate([j for j in range(k + 1) if (b == j).sum() >= 2])]; r = np.minimum(np.array(rr), .12 * LL)
        if r[:len(r) // 2 + 1].mean() < r[len(r) // 2:].mean(): c, r = c[::-1], r[::-1]
        m = np.median(r); r = np.minimum(np.minimum(r, np.minimum.accumulate(r) * 1.12), m * 1.9 * np.linspace(1.15, .6, len(r))); c[0] += (c[0] - c[1]) * .25; out.append((c, r, LL))
    return out

def simplify(c, r, tol):
    keep = np.zeros(len(c), bool); keep[[0, -1]] = True; todo = [(0, len(c) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        d = c[b] - c[a]; t = np.clip(((c[a:b + 1] - c[a]) @ d) / (d @ d + 1e-12), 0, 1); e = np.linalg.norm(c[a:b + 1] - c[a] - t[:, None] * d, axis=1); i = a + int(np.argmax(e))
        if e.max() > tol and a < i < b: keep[i] = True; todo += [(a, i), (i, b)]
    return c[keep], r[keep]

def tubes(sk, sides, tol, grow, minr, bark):
    Ps, Ns, Us, Ts, Rs, n = [], [], [], [], [], 0
    for (c, r, LL), s in zip(sk, sides):
        c, r = simplify(c, r, tol); r = np.maximum(r * grow, minr); r = np.r_[r[:-1], r[-1] * .45]; ax = np.gradient(c, axis=0); ax /= np.linalg.norm(ax, axis=1, keepdims=True) + 1e-9
        u = np.cross(ax[0], [0, 1, 0] if abs(ax[0][1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; k = len(c)
        a = np.arange(s + 1) / s * 2 * np.pi; ring = []
        for j in range(k):
            u = u - ax[j] * (u @ ax[j]); u /= np.linalg.norm(u) + 1e-9; v = np.cross(ax[j], u); ring.append(np.cos(a)[:, None] * u + np.sin(a)[:, None] * v)
        N = np.array(ring); P = c[:, None] + N * r[:, None, None]; uu = np.abs(np.arange(s + 1) / s * 2 - 1); span = min(.9, max(.12, r[0] * 6.28 / (bark * STRIP * 2)))   # mirrored round the twig: no seam
        U = np.stack([np.broadcast_to(.012 + uu * span * (STRIP - .03), (k, s + 1)), np.broadcast_to((ln / bark)[:, None], (k, s + 1))], -1)
        i = np.arange(k - 1)[:, None] * (s + 1) + np.arange(s); q = np.stack([i, i + 1, i + s + 2, i + s + 1], -1).reshape(-1, 4) + n
        Ps.append(P.reshape(-1, 3)); Ns.append(N.reshape(-1, 3)); Us.append(U.reshape(-1, 2)); Ts.append(q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)); Rs.append(np.repeat(r, s + 1)); n += k * (s + 1)
    return dict(P=np.concatenate(Ps), N=np.concatenate(Ns), U=np.concatenate(Us), T=np.concatenate(Ts), R=np.concatenate(Rs))

def leaf_frames(P, U, T, wood, rs):
    """Centre, direction and facing of every scanned leaf; the end nearest the wood is the stalk."""
    n, l = islands(P, T); o = np.argsort(l, kind='stable'); st = np.searchsorted(l[o], np.arange(n + 1)); C = np.zeros((n, 3)); A = np.zeros((n, 3)); F = np.zeros((n, 3)); S = np.zeros(n)
    for i in range(n):
        q = P[o[st[i]:st[i + 1]]].astype('f8'); C[i] = q.mean(0); q = q - C[i]; w, v = np.linalg.eigh(q.T @ q); A[i] = v[:, 2]; F[i] = v[:, 0]; t = q @ v[:, 2]; S[i] = np.ptp(t)
    k = cKDTree(wood); a, _ = k.query(C - A * S[:, None] / 2); b, _ = k.query(C + A * S[:, None] / 2); A[b < a] *= -1; F[F[:, 1] < 0] *= -1; return C, A, F, S

_tri = {}
def leaf_mesh(kind, i, which):
    key = (kind, i, which)
    if key not in _tri:
        q = L['kinds'][kind][i]; p = np.array(q[which]); base = np.array(q['base'])
        if which == 'mid': p = np.array(q['mid'])
        t = np.array(mathutils.geometry.tessellate_polygon([[mathutils.Vector((x, y, 0)) for x, y in p]])); cell = np.array(q['cell']); uv = (p + cell) / [L['cols'], L['rows']]
        _tri[key] = (np.c_[p[:, 0] - base[0], base[1] - p[:, 1]], uv, t)
    return _tri[key]

def kite(kind, i):
    """Two triangles folded along the middle of the leaf: for trees further off."""
    q = L['kinds'][kind][i]; p = np.array(q['full']); base = np.array(q['base']); cx = p[:, 0].mean(); top, w = p[:, 1].min(), np.ptp(p[:, 0]) / 2 * .92; m = (top + base[1]) / 2
    k = np.array([[base[0], base[1]], [cx + w, m], [cx, top], [cx - w, m]]); return np.c_[k[:, 0] - base[0], base[1] - k[:, 1]], (k + np.array(q['cell'])) / [L['cols'], L['rows']], np.array([[0, 1, 2], [0, 2, 3]])

def leaves(kind, C, A, F, ln, tone, how, rs, crown):
    Ps, Ns, Us, Ts, Cs, n = [], [], [], [], [], 0; side = np.cross(A, F); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    for i in range(len(C)):
        j = int(tone[i] * 7.999); q, uv, t = kite(kind, j) if how == 'kite' else leaf_mesh(kind, j, how); q = q * ln[i]
        fold = rs.uniform(.12, .5) * ln[i] * (-1 if kind == 'fir' else 1); curl = rs.uniform(-.5, .6) / ln[i]; z = np.abs(q[:, 0]) / ln[i] * fold * 1.6 + curl * q[:, 1] ** 2 * .5
        p = C[i] + side[i] * q[:, :1] + A[i] * q[:, 1:] + F[i] * z[:, None]; f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]).sum(0); f /= np.linalg.norm(f) + 1e-9
        o = C[i] - crown; o = o / (np.linalg.norm(o) + 1e-9)
        if f @ o < 0: f = -f
        nn = f * .6 + o * .55 + [0, .25, 0]; nn /= np.linalg.norm(nn); s = side[i] * np.sign(q[:, :1]) * .35; m = nn + s; Ps.append(p); Ns.append(m / np.linalg.norm(m, axis=1, keepdims=True)); Us.append(uv); Ts.append(t + n); Cs.append(np.full(len(p), i)); n += len(p)
    return dict(P=np.concatenate(Ps), N=np.concatenate(Ns), U=np.concatenate(Us), T=np.concatenate(Ts), I=np.concatenate(Cs))

def openness(leafC, leafA, woodP, woodR, box, step=.45):
    """How much sky each spot in the crown sees: thickness of leaves and wood looked through in 14 directions."""
    lo, hi = box; sh = np.ceil((hi - lo) / step).astype(int) + 3; g = np.zeros(sh); ix = lambda p: tuple(np.clip(((p - lo) / step + 1).astype(int), 0, sh - 1).T); np.add.at(g, ix(leafC), leafA); np.add.at(g, ix(woodP), woodR); g = nd.gaussian_filter(g, .7) / step ** 2; acc = np.zeros(sh); W = 0
    for d in [(0, 1, 0)] + [(np.cos(a) * .7, .7, np.sin(a) * .7) for a in np.arange(6) * np.pi / 3] + [(np.cos(a) * .97, .22, np.sin(a) * .97) for a in np.arange(7) * 2 * np.pi / 7]:
        t = np.zeros(sh); s = np.array(d)
        for k in range(1, 16): t += nd.shift(g, -s * k, order=1, mode='constant')
        w = .35 + s[1]; acc += w * np.exp(-t * .5); W += w
    acc = nd.gaussian_filter(acc / W, .6); return lambda p: nd.map_coordinates(acc, ((p - lo) / step + 1).T, order=1, mode='nearest')

def noise3(p, f, seed):
    r = np.random.default_rng(seed); s = 0
    for i in range(7): d = r.normal(size=3); d /= np.linalg.norm(d); s = s + np.sin(p @ d * f * r.uniform(.6, 1.7) + r.uniform(0, 6.3))
    return s / 7

def slim(P, U, T, k):
    """Thins stem and limbs evenly: every point moves inwards by a share of the wood's own thickness there."""
    from mathutils.bvhtree import BVHTree
    N = normals(P, T); b = BVHTree.FromPolygons([tuple(p) for p in P.astype('f8')], T.tolist()); d = np.zeros(len(P))
    for i in range(len(P)): h = b.ray_cast(mathutils.Vector(P[i] - N[i] * .004), mathutils.Vector(-N[i])); d[i] = h[3] if h[3] else 0
    w = weld(P, T, 1e-4) if len(P) < 4e5 else np.arange(len(P)); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); m = csr_matrix((np.ones(len(e) * 2), (np.r_[w[e[:, 0]], w[e[:, 1]]], np.r_[w[e[:, 1]], w[e[:, 0]]])), shape=(w.max() + 1,) * 2); q = np.zeros(w.max() + 1); q[w] = np.minimum(d, 1.6); n = np.asarray(m.sum(1)).ravel() + 1e-9; M = np.zeros((w.max() + 1, 3)); np.add.at(M, w, N)
    for _ in range(30): q = .5 * q + .5 * (m @ q) / n
    for _ in range(4): M = .5 * M + .5 * np.stack([(m @ M[:, j]) / n for j in range(3)], 1)
    M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-9; M[:, 1] *= .3; return (P - M[w] * (q[w] * k / 2)[:, None]).astype('f4'), U

def traced(name):
    """Trunk mesh, twig centre lines and leaf places of a scan, foot at the origin, in metres. Slow, so it is kept."""
    S = SPEC[name]; f = f"{WORK}{name}_traced.pkl"; key = (S['src'], S['scale'], S.get('part', ''), S.get('slim'), S.get('stretch'))
    if os.path.exists(f):
        q = pickle.load(open(f, 'rb'))
        if q[0] == key: return q[1]
    rs = np.random.default_rng(S['seed']); k = S['scale']; parts = {}
    for mn, m, P, U, T in load(S['src']):
        if S.get('part', '') not in mn or 'dead' in m: continue
        parts['leaf' if 'leav' in m or 'twigs' in m else 'twig' if 'branch' in m else 'trunk'] = (P * k, U, T)
    if 'trunk' not in parts:                            # firs: the tallest tube is the trunk
        P, U, T = parts['twig']; n, l = islands(P, T); t = max(range(n), key=lambda i: np.ptp(P[l == i, 1])); parts['trunk'] = pick(P, U, T, l[T[:, 0]] == t); parts['twig'] = pick(P, U, T, l[T[:, 0]] != t)
    tP, tU, tT = parts['trunk']; low = tP[tP[:, 1] < tP[:, 1].min() + .15 * k * 1.5]; mid = np.r_[np.median(low[:, 0]), 0, np.median(low[:, 2])]; ground = np.percentile(tP[:, 1], .2)
    move = lambda P: (P - mid - [0, ground, 0]).astype('f4'); tP = move(tP); P, U, T = parts['twig']; sk = skeletons(move(P), T); lP, lU, lT = parts['leaf']; C, A, F, _ = leaf_frames(move(lP), lU, lT, np.concatenate([c for c, _, _ in sk] + [tP[::7]]), rs)
    if S.get('slim'): tP, tU = slim(tP, tU, tT, S['slim'])
    if S.get('stretch'):                                # a longer stem under the same crown
        y0, y1, by = S['stretch']; y_ = lambda y: np.where(y < y0, y, np.where(y < y1, y0 + (y - y0) * by, y + (y1 - y0) * (by - 1))).astype('f4')
        for q in [tP, C] + [c for c, _, _ in sk]: q[:, 1] = y_(q[:, 1])
    out = (tP, tU, tT, sk, C, A, F); pickle.dump((key, out), open(f, 'wb')); return out

def snowy(sk, sides, tol, grow, minr, bark, rs, load=1.0, lumps=0, patchy=.45):
    """Branches that carry their own snow: the ring of every tube starts at the top, and the top is lifted and marked as snow."""
    Ps, Ns, Us, Ts, Rs, Bs, n = [], [], [], [], [], [], 0; Y = np.array([0, 1, 0.]); load = np.broadcast_to(load, len(sk))
    for (c, r, LL), s, ld in zip(sk, sides, load):
        c, r = simplify(c, r, tol); ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
        if lumps and (r[0] * grow > .02 or lumps < .15):                              # stout enough for the snow to show its lumps
            t = np.unique(np.r_[ln, np.arange(0, ln[-1], max(lumps, r[0] * (5 if lumps > .15 else 1)))]); c, r = np.stack([np.interp(t, ln, c[:, k]) for k in range(3)], 1), np.interp(t, ln, r); ln = t
        r = np.maximum(r * grow, minr); r = np.r_[r[:-1], r[-1] * .45]; ax = np.gradient(c, axis=0); ax /= np.linalg.norm(ax, axis=1, keepdims=True) + 1e-9; k = len(c)
        u = Y - ax * ax[:, 1:2]; l = np.linalg.norm(u, axis=1); u[l < .12] = [1, 0, 0]; u -= ax * (u * ax).sum(1, keepdims=True); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; v = np.cross(ax, u); a = np.arange(s + 1) / s * 2 * np.pi
        N = np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * v[:, None]; lie = np.clip((.96 - abs(ax[:, 1])) / .40, 0, 1); g = np.clip(nd.gaussian_filter1d(rs.normal(size=k), 1.0) * patchy + .95, .15 if patchy < .6 else 0, 1.4 if patchy < .6 else 1.9) * lie * ld; g[-1] *= .5
        w = np.clip((np.cos(a) - .12) / .55, 0, 1); w = w * w * (3 - 2 * w); h = (np.minimum(r, .10) * 1.05 + .016) * g; P = c[:, None] + N * r[:, None, None] + Y * (h[:, None] * w)[..., None] + v[:, None] * (np.sin(a) * np.sqrt(w) * (r * .25 * g + h * .42)[:, None])[..., None]
        uu = np.abs(np.arange(s + 1) / s * 2 - 1); span = min(.9, max(.12, r[0] * 6.28 / (bark * STRIP * 2))); U = np.stack([np.broadcast_to(.012 + uu * span * (STRIP - .03), (k, s + 1)), np.broadcast_to((ln / bark)[:, None], (k, s + 1))], -1)
        i = np.arange(k - 1)[:, None] * (s + 1) + np.arange(s); q = np.stack([i, i + 1, i + s + 2, i + s + 1], -1).reshape(-1, 4) + n
        Ps.append(P.reshape(-1, 3)); Ns.append(N.reshape(-1, 3)); Us.append(U.reshape(-1, 2)); Ts.append(q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)); Rs.append(np.repeat(r, s + 1)); Bs.append((np.clip(g * 1.15, 0, 1)[:, None] * w).ravel()); n += k * (s + 1)
    return dict(P=np.concatenate(Ps), N=np.concatenate(Ns), U=np.concatenate(Us), T=np.concatenate(Ts), R=np.concatenate(Rs), B=np.concatenate(Bs))

def blanket(P, T, r):
    """Snow lying on stem and limbs: where the wood, seen without its bark, faces the sky. Returns the lifted points and how snowy each is."""
    w = weld(P, T); m = w.max() + 1; N = normals(P, T); M = np.zeros((m, 3)); np.add.at(M, w, N); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); G = csr_matrix((np.ones(len(e) * 2), (np.r_[w[e[:, 0]], w[e[:, 1]]], np.r_[w[e[:, 1]], w[e[:, 0]]])), shape=(m, m)); n = np.asarray(G.sum(1)).ravel() + 1e-9
    for _ in range(3): M = .5 * M + .5 * np.stack([(G @ M[:, j]) / n for j in range(3)], 1); M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-9
    y = M[w, 1] + noise3(P, 3.5, 2) * .10; k = np.clip((y - .20) / .38, 0, 1); k = k * k * (3 - 2 * k); lump = .75 + .35 * noise3(P, 5., 2) + .2 * noise3(P, 14., 3); return P + np.array([0, 1, 0]) * (k * r * lump)[:, None] + M[w] * [1, 0, 1] * (k * r * .25)[:, None], k

LACE = {'hero': [2, 6, 7, 2, 6], 'oak': [2, 6, 7, 6], 'ash': [4, 5, 0, 5, 4], 'maple': [0, 1, 3, 1, 3, 4]}
def far_first(P, n, rs):
    """Points in an order where every beginning of the list is spread evenly."""
    n = min(n, len(P)); i = np.empty(n, int); i[0] = rs.integers(len(P)); d = np.linalg.norm(P - P[i[0]], axis=1)
    for k in range(1, n): i[k] = np.argmax(d); d = np.minimum(d, np.linalg.norm(P - P[i[k]], axis=1))
    return i

def lace(name, C, foot, axis, crown, reach, size, rs, stations, grow, info):
    """Frosted branch-end pictures: each a narrow bent strip that hugs its picture."""
    n = len(C); up = np.array([0, 1, 0.]); D = C - foot; D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-9; O = C - crown; O /= np.linalg.norm(O, axis=1, keepdims=True) + 1e-9; D = D * .55 + axis * .75 + O * .45 + up * .22 + rs.normal(size=D.shape) * .16; D /= np.linalg.norm(D, axis=1, keepdims=True)
    S = up - D * (D @ up)[:, None] + rs.normal(size=D.shape) * .45; S -= D * (S * D).sum(1, keepdims=True); S /= np.linalg.norm(S, axis=1, keepdims=True); F = np.cross(D, S); tile = np.array(LACE[name])[rs.integers(0, len(LACE[name]), n)]; ln = size * rs.uniform(.75, 1.3, n) * grow; env = np.array(info['env']); Ps, Ns, Us, Ts, Is = [], [], [], [], []; at = np.linspace(0, 12, stations).round().astype(int)
    for i in range(n):
        e = env[tile[i]]; w = min(info['wide'][tile[i]], 1.15); flip = rs.random() < .5; lo, hi = [], []
        for j, q in enumerate(at): a, b = (at[j - 1] if j else 0), (at[j + 1] if j + 1 < stations else 12); lo.append(e[a:b + 1, 0].min()); hi.append(e[a:b + 1, 1].max())
        x = at / 12; drop = -.10 * x ** 2 * (1 - abs(D[i, 1])); bow = rs.uniform(-.12, .12) * x ** 2; p = []; u = []
        for j in range(stations):
            for v in (lo[j], hi[j]): y = (.5 - v) * w; p.append(foot[i] + ln[i] * (D[i] * x[j] + S[i] * y + up * drop[j] + F[i] * bow[j])); u.append(((tile[i] % info['cols'] + .004 + x[j] * .992) / info['cols'], (tile[i] // info['cols'] + v) / info['rows']))
        k = np.arange(stations - 1)[:, None] * 2 + np.array([[0, 1, 3, 0, 3, 2]]) + i * stations * 2; Ps += p; Us += u; Ts.append(k.reshape(-1, 3)); Is += [i] * (stations * 2)
    I = np.array(Is); P = np.array(Ps); N = P - crown; N /= np.linalg.norm(N, axis=1, keepdims=True); f = F[I] * np.sign((F[I] * N).sum(1, keepdims=True)); N = N * .7 + f * .45 + [0, .35, 0]; N /= np.linalg.norm(N, axis=1, keepdims=True); return dict(P=P, N=N, U=np.array(Us), T=np.concatenate(Ts), I=I)

def sprays(name, C, foot, axis, crown, size, many, minr, tol, load, bark, rs):
    """Real frosted branch ends in 3D, placed and turned like the pictures of them."""
    import lace as sheet; E = sheet.solid(); n = len(C); up = np.array([0, 1, 0.]); D = C - foot; D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-9; O = C - crown; O /= np.linalg.norm(O, axis=1, keepdims=True) + 1e-9; D = D * .55 + axis * .75 + O * .45 + up * .22 + rs.normal(size=D.shape) * .16; D /= np.linalg.norm(D, axis=1, keepdims=True)
    F = rs.normal(size=D.shape) * .35 + up; F -= D * (F * D).sum(1, keepdims=True); F /= np.linalg.norm(F, axis=1, keepdims=True); W = np.cross(D, F); tile = np.array(LACE[name])[rs.integers(0, len(LACE[name]), n)]; ln = size * rs.uniform(.75, 1.3, n); sk, ld, own = [], [], []
    for i in range(n):
        e = E[tile[i]]; k = [0] + list(1 + rs.permutation(min(len(e) - 1, many * 2))[:many - 1])
        for j in k: c, r, LL = e[j]; q = c * ln[i]; q = foot[i] + D[i] * q[:, :1] + W[i] * q[:, 1:2] + F[i] * q[:, 2:] * .8 - up * (.10 * ln[i] * c[:, :1] ** 2 * (1 - abs(D[i, 1]))); sk.append((q, np.minimum(r * ln[i], .012), LL * ln[i])); ld.append(load[i]); own.append(i)
    big = np.array([q[1].max() for q in sk]) > .006; q = snowy(sk, np.where(big, 4, 3), tol, 1, minr, bark, rs, np.array(ld)); q['far'] = None; return q

def joined(sk, tP, tol=.05):
    """Which twig grows from which: -1 from the trunk, -2 from nothing. A twig is only ever shown together with all that hold it up."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
    n = len(sk); P = np.concatenate([c for c, _, _ in sk]); own = np.repeat(np.arange(n), [len(c) for c, _, _ in sk]); big = np.array([r.max() for _, r, _ in sk]); near, trunk = cKDTree(P), cKDTree(tP); I, J, W = [], [], []
    for end in (0, -1):
        e = np.array([c[end] for c, _, _ in sk]); d, _ = trunk.query(e); k = d < tol + big * 2.5; I += list(np.flatnonzero(k)); J += [n] * int(k.sum()); W += list(d[k] + .01); d, j = near.query(e, k=24)
        for a in range(24): o = own[j[:, a]]; k = (o != np.arange(n)) & (d[:, a] < tol + big * 1.5 + big[o]); I += list(np.flatnonzero(k)); J += list(o[k]); W += list(d[k, a] + .05)
    g = coo_matrix((W, (I, J)), shape=(n + 1, n + 1)).tocsr(); _, par = dijkstra(g, directed=False, indices=n, return_predecessors=True); return np.where(par[:n] == n, -1, np.where(par[:n] < 0, -2, par[:n]))

def held(par, count):
    have, out = set(), []
    for i in range(len(par)):
        if len(out) >= count: break
        chain, j = [], i
        while j >= 0 and j not in have: chain.append(j); j = par[j]
        if j == -2 or len(out) + len(chain) > count: continue
        have.update(chain); out += chain
    return out

def build(name):
    S = SPEC[name]; rs = np.random.default_rng(S['seed']); tP, tU, tT, sk, C, A, F = traced(name); info = json.load(open(ROOT + '/assets/work/lace/lace.json'))
    size = np.array([LL * r.max() ** .5 for c, r, LL in sk]); order = np.argsort(-size); sk = [sk[i] for i in order]; H = max(tP[:, 1].max(), C[:, 1].max()); crown = np.r_[C[:, 0].mean(), np.percentile(C[:, 1], 25), C[:, 2].mean()]; reach = np.percentile(np.linalg.norm(C - crown, axis=1), 97); print(name, 'height', C[:, 1].max().round(1), 'twigs', len(sk), 'scan leaves', len(C))
    # where the lace hangs: spread through the scan's leaves, each piece growing from the nearest real branch
    par = joined(sk, tP); print('held', int((par > -2).sum()), 'of', len(sk)); sk0 = sk
    limbs = [sk[i] for i in held(par, max(S['limbs'], int(S['twigs'][1] * .8)))]; high = tP[tP[:, 1] > H * .3][::9]
    wood = np.concatenate([c for c, r, _ in limbs] + [high]); ax = np.concatenate([np.gradient(c, axis=0) for c, r, _ in limbs] + [np.zeros_like(high) + [0, .01, 0]]); ax /= np.linalg.norm(ax, axis=1, keepdims=True) + 1e-9
    keep = C[(C[:, 1] > S['clear'] * H) | (np.hypot(C[:, 0], C[:, 2]) > S.get('skirt', 99))]; wt = cKDTree(wood); keep = keep[wt.query(keep)[0] < S['size'] * .55]; print('ends on wood', len(keep)); i = far_first(keep, max(S['ends'][0][0], S['lace'][2]), rs); C = keep[i]; _, j = wt.query(C); foot, axis = wood[j], ax[j]; gap = np.linalg.norm(C - foot, axis=1); far = gap > S['size'] * .5; foot = np.where(far[:, None], C - (C - foot) / gap[:, None] * S['size'] * .5, foot); box = (np.minimum(tP.min(0), C.min(0)) - 1, np.maximum(tP.max(0), C.max(0)) + 1)
    allc = np.concatenate([c for c, _, _ in sk]); allr = np.concatenate([np.r_[np.linalg.norm(np.diff(c, axis=0), axis=1), 0] * r * 2 for c, r, _ in sk]); sky = openness(C, np.full(len(C), S['size'] ** 2 * .10), allc, allr, box); tone = rs.random(len(C)); out = {}
    def frost(q, f, open_):                             # rime gathers where the wind comes through: high, outside and at the tips. Below, the twigs stay plum
        t = np.clip(np.linalg.norm(q - f, axis=1) / S['size'], 0, 1); h = np.clip((q[:, 1] / H - S['clear']) / (1 - S['clear']), 0, 1); r = np.clip(np.linalg.norm((q - crown) * [1, .8, 1], axis=1) / reach, 0, 1.1); k = h * .55 + r ** 2 * .45 + (open_ - .5) * .35 + noise3(q, 1.3, 8) * .30 - .30; return np.clip(np.clip(k * 1.5, 0, 1) * (.45 + .75 * t), 0, 1)
    for lod in range(4):
        fresh(); m = reduce(obj('t', tP, tU, tT), S['tris'][lod]); p, u, t = arrays(m); u = u.copy(); u[:, 0] = STRIP + .008 + u[:, 0] * (1 - STRIP - .008); N = normals(p, t)
        p, k = blanket(p, t, S['heap'] * (1, .8, .7, .6)[lod]); N = normals(p, t)
        trunk = dict(P=p, N=N, U=u, T=t); trunk['C'] = np.c_[sky(p), np.clip(p[:, 1] / H, 0, 1) ** 2 * .3, k, np.ones(len(p))]
        use = [sk0[i] for i in held(par, max(6, int(S['twigs'][lod])))]; grow = (1, 1.1, 1.45, 2.2)[lod]; rm = np.array([r.max() for _, r, _ in use]); big = np.quantile(rm, .9); sides = [(8 if q > .05 else 6 if q > .022 else 4 if q > .008 else 3) if lod == 0 else (6 if q > .05 else 4 if q > .02 else 3) if lod == 1 else 3 for q in rm]; r3 = np.random.default_rng(6)
        tw = snowy(use, sides, (.010, .025, .08, .2)[lod] * (1 if name == 'hero' else 1.4), grow, (.0045, .006, .010, .020)[lod], S['bark'], r3, 1.0, (.24, .6, 0, 0)[lod]); q = tw['P']; sway = np.clip(q[:, 1] / H, 0, 1) ** 2 * .3 + np.clip(1 - tw['R'] / .05, 0, 1) * .5; tw['C'] = np.c_[sky(q), sway, tw['B'], np.clip(tw['R'] / .05, .02, 1)]; ms = [trunk, tw]
        if lod < 2:
            c, many = S['ends'][lod]; ld = (1, .55)[lod] * .35 + (1, .55)[lod] * 1.05 * frost(C[:c], foot[:c], sky(C[:c])); w = sprays(name, C[:c], foot[:c], axis[:c], crown, S['size'], many, (.0050, .0080)[lod], (.024, .06)[lod], ld, S['bark'], np.random.default_rng(1)); q = w['P']; w['C'] = np.c_[np.maximum(sky(q), .3), np.clip(q[:, 1] / H, 0, 1) ** 2 * .3 + .5, w['B'], np.clip(w['R'] / .05, .02, 1)]; ms.append(w)
        out[f'{name}_wood{lod}'] = stack(ms); c = max(2, S['lace'][lod]); lf = lace(name, C[:c], foot[:c], axis[:c], crown, reach, S['size'], np.random.default_rng(1), (5, 4, 3, 2)[lod], (1, 1.08, 1.25, 1.55)[lod], info); i = lf.pop('I'); q = lf['P']
        lf['C'] = np.c_[sky(q), np.clip(np.linalg.norm(q - foot[i], axis=1) / S['size'], 0, 1) * .6 + .3, frost(q, foot[i], sky(q)), tone[i]]; out[f'{name}_leaf{lod}'] = lf; print(lod, {k: len(m['T']) for k, m in out.items() if k.endswith(str(lod))})
    write_glb(WORK + name + '.glb', out); json.dump(dict(height=float(C[:, 1].max()), radius=float(np.percentile(np.hypot(C[:, 0], C[:, 2]), 97))), open(WORK + name + '.json', 'w')); return out

def show(name, out, png):
    """Late-sun test picture of all levels side by side at their own scale."""
    fresh(); src = SPEC[name]['src']; sheet = ROOT + '/assets/work/lace/lace.png'; wood = WORK + name + '_wood_a.png'
    mw = material('wood', diff=wood if os.path.exists(wood) else None, color=(.1, .08, .075)); ml = material('leaf', diff=sheet, translucent=.3); nt = ml.node_tree; t = next(n for n in nt.nodes if n.type == 'TEX_IMAGE'); out_ = nt.nodes['Material Output']; last = out_.inputs[0].links[0].from_socket; x = nt.nodes.new('ShaderNodeMixShader'); e = nt.nodes.new('ShaderNodeBsdfTransparent'); nt.links.new(t.outputs[1], x.inputs[0]); nt.links.new(e.outputs[0], x.inputs[1]); nt.links.new(last, x.inputs[2]); nt.links.new(x.outputs[0], out_.inputs[0]); obs = []
    for lod in range(4):
        for part, m in (('wood', mw), ('leaf', ml)): q = out[f'{name}_{part}{lod}']; o = obj(f'{part}{lod}', q['P'], q['U'], q['T']); o.data.materials.append(m); o.location.x = lod * 15; obs.append(o)
    [setattr(o, 'hide_render', True) for o in obs[2:]]; look(png, [obs[0], obs[1]], azs=(0, 90, 180, 270), size=(620, 620), samples=12, sun=(4, (1.25, 0, 2.6)), dist=2.0, threads=2); [setattr(o, 'hide_render', False) for o in obs]; look(png.replace('.png', '_lods.png'), obs, size=(1500, 480), samples=12, threads=2, sun=(4, (1.1, 0, 2.6)), dist=1.75, el=3)

if __name__ == '__main__':
    n = sys.argv[-1]; o = build(n); show(n, o, f'/tmp/claude-0/s/424807734066/scratchpad/shots/t_{n}.png')
