"""Scanned trees -> light late-autumn trees with 4 detail levels.
Trunk: the scan, thinned. Twigs: re-meshed as light tubes along the scanned twigs. Leaves: real leaf cut-outs hung where the scanned leaves were.
Run: python tools/blender/trees.py hero|ash|lime|...   (bpy, numpy, scipy)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy import ndimage as nd
L = json.load(open(ROOT + '/assets/work/leaves/leaves.json')); STRIP = .25          # left quarter of each wood picture is plain bark that repeats upward

SPEC = {
    # leaf: which scanned leaf, how many to keep, length in metres. tris: trunk triangles per detail level
    'hero': dict(src='island_tree_01', scale=2.9, leaf='oak', keep=15000, size=.135, tris=(15000, 5000, 1500, 400), twig=(1, .55, .16, .04), bark=.9, clump=1.0, seed=3),
    'oak': dict(src='island_tree_02', scale=3.1, leaf='oak', keep=9000, size=.15, tris=(9000, 3000, 900, 260), twig=(.8, .4, .12, .03), bark=.9, clump=.8, seed=5),
    'ash': dict(src='tree_small_02', scale=3.5, leaf='elm', keep=6500, size=.15, tris=(7000, 2400, 800, 220), twig=(1, 1, .5, .15), bark=.8, clump=1.2, seed=7),
    'maple': dict(src='jacaranda_tree', scale=.82, leaf='maple', keep=8000, size=.16, tris=(9000, 3000, 900, 260), twig=(.1, .04, .012, .003), bark=.8, clump=.9, seed=9),
    'fir': dict(src='fir_sapling_medium', part='medium_a', scale=2.05, leaf='fir', keep=9000, size=.5, tris=(1500, 600, 240, 90), twig=(1, .8, .3, .06), bark=.8, clump=0, seed=11, needles=True),
    'fir2': dict(src='fir_sapling_medium', part='medium_c', scale=2.0, leaf='fir', keep=6000, size=.46, tris=(1500, 600, 240, 90), twig=(1, .8, .3, .06), bark=.8, clump=0, seed=12, needles=True),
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

def build(name):
    S = SPEC[name]; rs = np.random.default_rng(S['seed']); k = S['scale']; parts = {}
    for mn, m, P, U, T in load(S['src']):
        if S.get('part', '') not in mn or 'dead' in m: continue
        parts['leaf' if 'leav' in m or 'twigs' in m else 'twig' if 'branch' in m else 'trunk'] = (P * k, U, T)
    if 'trunk' not in parts:                            # firs: the tallest tube is the trunk
        P, U, T = parts['twig']; n, l = islands(P, T); t = max(range(n), key=lambda i: np.ptp(P[l == i, 1])); parts['trunk'] = pick(P, U, T, l[T[:, 0]] == t); parts['twig'] = pick(P, U, T, l[T[:, 0]] != t)
    tP, tU, tT = parts['trunk']; low = tP[tP[:, 1] < tP[:, 1].min() + .15 * k * 1.5]; mid = np.r_[np.median(low[:, 0]), 0, np.median(low[:, 2])]; ground = np.percentile(tP[:, 1], .2)
    move = lambda P: (P - mid - [0, ground, 0]).astype('f4'); tP = move(tP); P, U, T = parts['twig']; sk = skeletons(move(P), T); lP, lU, lT = parts['leaf']; C, A, F, _ = leaf_frames(move(lP), lU, lT, np.concatenate([c for c, _, _ in sk] + [tP[::7]]), rs)
    size = np.array([LL * r.max() ** .5 for c, r, LL in sk]); order = np.argsort(-size); sk = [sk[i] for i in order]; H = max(tP[:, 1].max(), C[:, 1].max()); crown = np.r_[C[:, 0].mean(), np.percentile(C[:, 1], 30), C[:, 2].mean()]; reach = np.linalg.norm(C - crown, axis=1); print(name, 'height', C[:, 1].max().round(1), 'twigs', len(sk), 'scan leaves', len(C))
    # late autumn: leaves left in clumps, fewer at the windy top and tips
    score = rs.normal(size=len(C)) if S.get('needles') else noise3(C, 1.1, S['seed']) * S['clump'] * 1.6 - reach / reach.max() * .9 - C[:, 1] / C[:, 1].max() * .35 + rs.normal(size=len(C)) * .3; pickd = np.argsort(-score)[:S['keep']]; pickd = pickd[rs.permutation(len(pickd))]; C, A, F = C[pickd], A[pickd], F[pickd]
    A = A * (.95 if S.get('needles') else .75) + np.array([0, -.18 if S.get('needles') else -.62, 0]) + rs.normal(size=A.shape) * .22; A /= np.linalg.norm(A, axis=1, keepdims=True); F = F - A * (F * A).sum(1, keepdims=True); F /= np.linalg.norm(F, axis=1, keepdims=True) + 1e-9
    ln = S['size'] * rs.uniform(.7, 1.25, len(C)); tone = np.clip(noise3(C, .9, S['seed'] + 50) * .75 + .5 + rs.normal(size=len(C)) * .2, 0, .999); box = (np.minimum(tP.min(0), C.min(0)) - 1, np.maximum(tP.max(0), C.max(0)) + 1)
    allc = np.concatenate([c for c, _, _ in sk]); allr = np.concatenate([np.r_[np.linalg.norm(np.diff(c, axis=0), axis=1), 0] * r * 2 for c, r, _ in sk]); sky = openness(C, ln ** 2 * .45, allc, allr, box)
    out = {}
    for lod in range(4):
        fresh(); m = reduce(obj('t', tP, tU, tT), S['tris'][lod]); p, u, t = arrays(m); u = u.copy(); u[:, 0] = STRIP + .008 + u[:, 0] * (1 - STRIP - .008)
        trunk = dict(P=p, N=normals(p, t), U=u, T=t); trunk['C'] = np.c_[sky(p), np.clip(p[:, 1] / H, 0, 1) ** 2 * .3, np.zeros(len(p)), np.ones(len(p))]
        n = max(6, int(len(sk) * S['twig'][lod])); use = sk[:n]; grow = (1, 1.15, 1.6, 2.6)[lod]; rm = np.array([r.max() for _, r, _ in use]); big = np.quantile(rm, .93); sides = [(7 if q > big * 1.8 else 5 if q > big else 3) if lod == 0 else (5 if q > big * 1.6 else 3) if lod == 1 else 3 for q in rm]
        tw = tubes(use, sides, (.012, .03, .09, .25)[lod] * (1 if name == 'hero' else 1.5), grow, (.0035, .006, .012, .024)[lod], S['bark']); q = tw['P']; tw['C'] = np.c_[sky(q), np.clip(q[:, 1] / H, 0, 1) ** 2 * .3 + np.clip(1 - tw['R'] / .05, 0, 1) * .5, rs.random(len(q)) * 0 + .5, np.ones(len(q))]
        out[f'{name}_wood{lod}'] = stack([trunk, tw])
        c = int(len(C) * (1, .55, .24, .1)[lod]); lf = leaves(S['leaf'], C[:c], A[:c], F[:c], ln[:c] * (1, 1.32, 1.95, 2.9)[lod], tone[:c], 'full' if lod == 0 and name == 'hero' else 'mid' if lod == 0 else 'kite', np.random.default_rng(1), crown); i = lf.pop('I')
        lf['C'] = np.c_[sky(C[i]), np.full(len(i), .9), rs.random(len(C))[i], tone[i]]; out[f'{name}_leaf{lod}'] = lf
    write_glb(WORK + name + '.glb', out); json.dump(dict(height=float(C[:, 1].max()), radius=float(np.percentile(np.hypot(C[:, 0], C[:, 2]), 97))), open(WORK + name + '.json', 'w')); return out

def show(name, out, png):
    """Late-sun test picture of all levels side by side at their own scale."""
    fresh(); src = SPEC[name]['src']; sheet = ROOT + '/assets/work/leaves/sheet.png'; wood = WORK + name + '_wood_a.png'
    mw = material('wood', diff=wood if os.path.exists(wood) else None, color=(.1, .08, .075)); ml = material('leaf', diff=sheet, translucent=.45); obs = []
    for lod in range(4):
        for part, m in (('wood', mw), ('leaf', ml)): q = out[f'{name}_{part}{lod}']; o = obj(f'{part}{lod}', q['P'], q['U'], q['T']); o.data.materials.append(m); o.location.x = lod * 15; obs.append(o)
    [setattr(o, 'hide_render', True) for o in obs[2:]]; look(png, [obs[0], obs[1]], azs=(0, 90, 180, 270), size=(620, 620), samples=12, sun=(4, (1.25, 0, 2.6)), dist=2.0, threads=2); [setattr(o, 'hide_render', False) for o in obs]; look(png.replace('.png', '_lods.png'), obs, size=(1500, 480), samples=12, threads=2, sun=(4, (1.1, 0, 2.6)), dist=1.75, el=3)

if __name__ == '__main__':
    n = sys.argv[-1]; o = build(n); show(n, o, f'/tmp/claude-0/s/424807734066/scratchpad/shots/t_{n}.png')
