"""Scanned undergrowth, stones and fallen wood -> solid cut-outs and thinned meshes with 4 detail levels.
See-through cards are cut along their own opacity picture, so nothing in the game needs blending or discard.
Run: python tools/blender/plants.py grass|fern|bush|stones|deadwood   (bpy, numpy, scipy, pillow)"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from lib import *
from outline import outline
from PIL import Image, ImageDraw
from scipy import ndimage as nd
N = 1024

def alpha(src): return np.asarray(Image.open(f'{RAW}{src}/textures/Alpha.jpg').convert('L').resize((N, N), Image.BOX)).astype('f4') / 255

_cache = {}
def cut_piece(P, U, T, A, k, widen=1):
    """One flat piece of a scan -> k-cornered outline lying on the same surface."""
    lo, hi = U.min(0), U.max(0); key = (id(A), k, *np.round(np.r_[lo, hi] * 300).astype(int)); u0 = np.floor(lo)
    if key not in _cache:
        x0, y0 = np.floor((lo - u0) * N).astype(int) - 1; x1, y1 = np.ceil((hi - u0) * N).astype(int) + 2; im = Image.new('L', (x1 - x0, y1 - y0)); d = ImageDraw.Draw(im)
        for t in T: d.polygon([tuple((U[i] - u0) * N - [x0, y0]) for i in t], fill=1)
        yy, xx = np.mgrid[y0:y1, x0:x1]; m = (np.asarray(im) > 0) & (A[np.clip(yy, 0, N - 1), np.clip(xx, 0, N - 1)] > .42); lab, n = nd.label(m); _cache[key] = None
        if n:
            s = nd.sum(m, lab, range(1, n + 1)); m = lab == 1 + np.argmax(s)
            if s.max() > 12: _cache[key] = (outline(m, k) + [x0, y0]) / N
    q = _cache[key]
    if q is None: return None
    q = q + u0; tri = U[T]; a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]; v0, v1 = b - a, c - a; den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; den = np.where(abs(den) < 1e-12, 1e-12, den); X = []
    for p in q:                                          # lift each corner back onto the scanned surface
        v2 = p - a; s = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / den; t = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / den; out = np.maximum(np.maximum(-s, -t), s + t - 1); i = np.argmin(out); X.append(P[T[i, 0]] * (1 - s[i] - t[i]) + P[T[i, 1]] * s[i] + P[T[i, 2]] * t[i])
    X = np.array(X); t = np.array(mathutils.geometry.tessellate_polygon([[mathutils.Vector((x, y, 0)) for x, y in q]]))
    if len(t) == 0: return None
    if widen != 1: X = X.mean(0) + (X - X.mean(0)) * widen
    return X, q, t

def cut(parts, A, k, keep=1.0, widen=1.0, rs=None, order=None):
    Ps, Us, Ts, Is, n, idn = [], [], [], [], 0, 0
    for P, U, T in parts:
        m, l = islands(P, T); size = np.zeros(m); o = np.argsort(l, kind='stable'); st = np.searchsorted(l[o], np.arange(m + 1)); tl = l[T[:, 0]]; to = np.argsort(tl, kind='stable'); ts = np.searchsorted(tl[to], np.arange(m + 1))
        size = np.array([np.linalg.norm(np.ptp(P[o[st[i]:st[i + 1]]], 0)) for i in range(m)]); use = np.argsort(-size * (rs.uniform(.55, 1, m) if rs else 1))[:max(1, int(round(m * keep)))]
        for i in use:
            v = o[st[i]:st[i + 1]]; back = np.full(len(P), -1); back[v] = np.arange(len(v)); r = cut_piece(P[v], U[v], back[T[to[ts[i]:ts[i + 1]]]], A, k, widen)
            if r is None: continue
            Ps.append(r[0]); Us.append(r[1]); Ts.append(r[2] + n); Is.append(np.full(len(r[0]), idn)); n += len(r[0]); idn += 1
    return dict(P=np.concatenate(Ps), U=np.concatenate(Us), T=np.concatenate(Ts), I=np.concatenate(Is))

def finish(m, H, up=.75, rs=None):
    """Soft upward normals, darker roots, sway by height, a tone per blade."""
    P = m['P']; n = normals(P, m['T']); n[n[:, 1] < 0] *= -1; n = n * (1 - up) + np.array([0, up, 0]) + np.c_[P[:, 0], P[:, 0] * 0, P[:, 2]] * .5 / H; m['N'] = n / np.linalg.norm(n, axis=1, keepdims=True); h = np.clip(P[:, 1] / H, 0, 1); I = m.pop('I'); t = (rs or np.random.default_rng(3)).random(I.max() + 1)[I]
    m['C'] = np.c_[.25 + .75 * h ** .7, h ** 1.5, t, np.ones(len(P))]; return m

def meshes(src, match, scale=1.0):
    out = []
    for mn, mt, P, U, T in load(src):
        if match(mn): out.append((mn, mt, P * scale, U, T))
    return out
def centred(ps):
    a = np.concatenate([p[2] for p in ps]); lo, hi = a.min(0), a.max(0); c = np.array([(lo[0] + hi[0]) / 2, max(lo[1], 0), (lo[2] + hi[2]) / 2]); return [(P - c, U, T) for _, _, P, U, T in ps]

def grass():
    rs = np.random.default_rng(5); out = {}; A2, A1 = alpha('grass_medium_02'), alpha('grass_medium_01')
    # tussock: long scanned straw; tuft: short mixed grass; both keep their own scan sheet
    for name, src, A, picks, sc in (('tussock', 'grass_medium_02', A2, ('_e', '_d'), 1.55), ('tuft', 'grass_medium_01', A1, ('tall_a', 'tall_c', 'mid_a'), 1.5)):
        ps = [q for p in picks for q in centred(meshes(src, lambda n, p=p: p in n, sc))]; H = max(p[0][:, 1].max() for p in ps)
        for lod, (k, keep, w) in enumerate(((9, .8, 1), (6, .42, 1.25), (4, .2, 1.7), (3, .09, 2.6))): out[f'{name}{lod}'] = finish(cut(ps, A, k, keep, w, np.random.default_rng(8)), H)
    return out

def fern():
    """The scanned fronds as they are, with their see-through edges; only the bend loses detail."""
    out = {}
    for v, src, tris in (('a', '_c', (900, 400, 160, 64)), ('b', '_b', (1100, 460, 180, 70))):
        P, U, T = centred(meshes('fern_02', lambda n: n.endswith(src), 1.45))[0]; P = P.astype('f4'); H = P[:, 1].max()
        for lod in range(4):
            fresh(); p, u, t = arrays(reduce(obj('f', P, U, T), tris[lod])); _, i = islands(p, t); out[f'fern_{v}{lod}'] = finish(dict(P=p, U=u, T=t, I=i), H, .6)
    return out

def bush():
    """Bare twiggy shrubs with a few leaves left: twigs re-meshed like the trees'."""
    import trees; out = {}
    for v, src, part, sc, kind, keep, size in (('a', 'searsia_lucida', '_a_', 1.0, 'beech', 260, .085), ('b', 'searsia_lucida', '_c_', 1.05, 'maple', 200, .085), ('c', 'searsia_lucida', '_e_', 1.0, 'oak', 90, .08)):
        ps = meshes(src, lambda n: part in n, sc); wood = [q for q in ps if 'leaves' not in q[1]]; leaf = [q for q in ps if 'leaves' in q[1]][0]; allP = np.concatenate([q[2] for q in ps]); c = np.array([allP[:, 0].mean(), 0, allP[:, 2].mean()]); sk = []
        for _, mt, P, U, T in wood:
            w = weld(P, T, 2e-3); q = np.zeros((w.max() + 1, 3)); np.add.at(q, w, P); q /= np.bincount(w)[:, None]; t = w[T]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; used, inv = np.unique(t, return_inverse=True); sk += trees.skeletons((q[used] - c).astype('f4'), inv.reshape(-1, 3))
        sk = [(q, np.minimum(r, min(.016, .03 * n + .002)), n) for q, r, n in sk if n > .06]; sk.sort(key=lambda s: -s[2] * max(s[1]) ** .5); C, A, F, _ = trees.leaf_frames(leaf[2] - c, leaf[3], leaf[4], np.concatenate([s[0] for s in sk]), None); rs = np.random.default_rng(4); i = rs.permutation(len(C))[:keep]; C, A, F = C[i], A[i], F[i]; H = C[:, 1].max(); A = A + [0, -.5, 0]; A /= np.linalg.norm(A, axis=1, keepdims=True); F -= A * (F * A).sum(1, keepdims=True); F /= np.linalg.norm(F, axis=1, keepdims=True); print(v, 'twigs', len(sk), 'height', H)
        for lod in range(4):
            use = sk[:max(5, int(len(sk) * (1, .6, .25, .08)[lod]))]; tw = trees.tubes(use, [4 if max(r) > .008 and lod == 0 else 3 for _, r, _ in use], (.01, .03, .08, .2)[lod], (1, 1.3, 1.9, 3)[lod], (.0025, .004, .008, .015)[lod], .8); y = np.clip(tw['P'][:, 1] / H, 0, 1); tw['C'] = np.c_[.35 + .6 * y, y ** 1.5 * .8, np.full(len(y), .5), np.ones(len(y))]; out[f'bush_{v}_wood{lod}'] = tw
            n = int(keep * (1, .6, .3, .12)[lod]); lf = trees.leaves(kind, C[:n], A[:n], F[:n], np.full(n, size) * rs.uniform(.7, 1.2, n) * (1, 1.3, 1.9, 2.8)[lod], rs.uniform(0, .999, n), 'mid' if lod == 0 else 'kite', np.random.default_rng(2), np.array([0, H * .4, 0])); j = lf.pop('I'); lf['C'] = np.c_[.5 + .5 * np.clip(C[j, 1] / H, 0, 1), np.full(len(j), .9), rs.random(n)[j], rs.random(n)[j]]; out[f'bush_{v}_leaf{lod}'] = lf
    return out

def pillow(P, T, depth, tris):
    """The snow lying on a stone: what a straight fall of snow would cover, as a real body with a thick rounded lip."""
    from mathutils.bvhtree import BVHTree
    b = BVHTree.FromPolygons([tuple(p) for p in P.astype('f8')], T.tolist()); lo, hi = P.min(0) - .12, P.max(0) + .12; st = max((hi - lo)[[0, 2]]) / 72; xs, zs = np.arange(lo[0], hi[0], st), np.arange(lo[2], hi[2], st); h = np.full((len(zs), len(xs)), np.nan); up = np.zeros_like(h)
    for i, z in enumerate(zs):
        for j, x in enumerate(xs):
            q = b.ray_cast(mathutils.Vector((x, hi[1] + 1, z)), mathutils.Vector((0, -1, 0)))
            if q[0] is not None: h[i, j] = q[0].y; up[i, j] = abs(q[1].y)
    hit = ~np.isnan(h); ix = nd.distance_transform_edt(~hit, return_distances=False, return_indices=True); f = h[ix[0], ix[1]]; g = lambda a, s: nd.gaussian_filter(a, s / st)
    w = g(np.where(hit, up, 0), .06); sm = g(f, .10); gy, gx = np.gradient(sm, st); steep = np.hypot(gx, gy); on = hit & (w > .22) & (steep < 1.45) & (f > lo[1] + .12 + (hi[1] - lo[1]) * .34); on = nd.binary_fill_holes(nd.binary_closing(on, iterations=4)) & hit; on = g(on.astype('f4'), .15) > .46; lab, n = nd.label(on)
    if n: s = nd.sum(on, lab, range(1, n + 1)) * st * st; on = np.isin(lab, 1 + np.flatnonzero(s > .05))
    if not on.any(): return None
    d = nd.distance_transform_edt(on) * st; rs = np.random.default_rng(len(P)); lump = nd.gaussian_filter(rs.standard_normal(h.shape), .20 / st); lump /= lump.std(); body = depth * (.42 + .58 * np.sqrt(1 - np.clip(1 - d / (depth * 1.8), 0, 1) ** 2)) * (1 + .15 * lump)
    top = np.maximum(sm, f) * .8 + f * .2 + body; top = nd.gaussian_filter(np.where(on, top, f), 1.0) * .4 + top * .6; low = f - .06; i = np.full(h.shape, -1); i[on] = np.arange(on.sum()); m = int(on.sum()); X, Z = np.meshgrid(xs, zs); V = np.concatenate([np.stack([X, top, Z], -1)[on], np.stack([X, low, Z], -1)[on]]); a, b_, c, e = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]; ok = (a >= 0) & (b_ >= 0) & (c >= 0) & (e >= 0); t = np.concatenate([np.stack([a, b_, c], -1)[ok], np.stack([a, c, e], -1)[ok]])
    ed = np.concatenate([t[:, :2], t[:, 1:], t[:, ::-2]]); key = np.sort(ed, 1); _, fi, ct = np.unique(key, axis=0, return_index=True, return_counts=True); r = ed[fi[ct == 1]]; t = np.concatenate([t, t[:, ::-1] + m, np.c_[r[:, 1], r[:, 0], r[:, 0] + m], np.c_[r[:, 1], r[:, 0] + m, r[:, 1] + m]])
    o = obj('snow', V.astype('f4'), None, t); q = o.modifiers.new('v', 'REMESH'); q.mode = 'VOXEL'; q.voxel_size = max(st * .9, .014); q = o.modifiers.new('s', 'SMOOTH'); q.factor = .5; q.iterations = 16; q = o.modifiers.new('f', 'DISPLACE'); q.strength = depth * .16; q.mid_level = 0; q = o.modifiers.new('d', 'DECIMATE'); dg = bpy.context.evaluated_depsgraph_get(); q.show_viewport = False; bpy.context.view_layer.update(); full = len(bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())).polygons) * 2; q.show_viewport = True; q.ratio = min(1, tris / full); bpy.context.view_layer.update(); p, u, t = arrays(o); N = normals(p, t)
    under = np.array([b.ray_cast(mathutils.Vector(x + n * .02), mathutils.Vector((0, 1, 0)))[0] is not None for x, n in zip(p.astype('f8'), N.astype('f8'))]); t = t[~(under[t].all(1) & (N[t][:, :, 1].mean(1) < -.3))]            # what rests on the stone is never seen
    return dict(P=p, N=N, U=p[:, [0, 2]] * .5, T=t, C=np.c_[np.clip(.80 + N[:, 1] * .2, .55, 1), np.zeros(len(p)), np.ones(len(p)), np.ones(len(p))])

def solids(src, match, prefix, tris, scale=1.0, sink=.0, snow=0):
    out = {}
    for i, (mn, mt, P, U, T) in enumerate(meshes(src, match, scale)):
        lo, hi = P.min(0), P.max(0); P = P - [(lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * sink, (lo[2] + hi[2]) / 2]
        for lod, t in enumerate(tris):
            p, u, q = arrays(reduce(obj('s', P, U, T), t)); H = np.ptp(p[:, 1]); out[f'{prefix}{i}_{lod}'] = dict(P=p, N=normals(p, q), U=u, T=q, C=np.c_[np.clip(.45 + (p[:, 1] - p[:, 1].min()) / H, 0, 1), np.zeros(len(p)), np.zeros(len(p)), np.ones(len(p))])
            if snow:
                c = pillow(P, T, snow, (3600, 1700, 420, 90)[lod])
                if c: out[f'{prefix}{i}_{lod}'] = stack([out[f'{prefix}{i}_{lod}'], c])
    return out
def stones(): return {**solids('rock_moss_set_01', lambda n: True, 'rockA', (4200, 1300, 380, 90), sink=.18, snow=.24), **solids('rock_moss_set_02', lambda n: True, 'rockB', (3200, 1000, 300, 80), sink=.12, snow=.20)}
def deadwood(): return {**solids('tree_stump_01', lambda n: True, 'stump', (6000, 2000, 500, 120), 1.25, .22, snow=.13), **solids('dry_branches_medium_01', lambda n: True, 'stick', (900, 300, 100, 30), 1.6, .1), **solids('root_cluster_02', lambda n: n[-2:] in ('_a', '_f', '_b'), 'root', (6000, 1800, 500, 120), 2.2, .15, snow=.07)}

def shrub():
    """A young bare shrub at the path's edge: the scans' own branch ends as stems, thick with clumped snow."""
    import trees, lace; E = lace.solid(); out = {}
    for v, tiles, n, seed in (('0', (4, 5, 5, 4, 5, 4, 2), 7, 21), ('1', (5, 4, 7, 5, 4), 5, 33)):
        rs = np.random.default_rng(seed); sk, ld = [], []
        for i in range(n):
            a = i / n * 6.283 + rs.uniform(-.4, .4); lean = rs.uniform(.16, .60) if i else .06; D = np.array([np.cos(a) * np.sin(lean), np.cos(lean), np.sin(a) * np.sin(lean)]); F = rs.normal(size=3); F -= D * (F @ D); F /= np.linalg.norm(F); W = np.cross(D, F); ln = rs.uniform(1.25, 2.1); foot = np.array([np.cos(a), 0, np.sin(a)]) * rs.uniform(.03, .16)
            for j, (c, r, LL) in enumerate(E[tiles[i]][:26]):
                q = c * ln; q = foot + D * q[:, :1] + W * q[:, 1:2] * .9 + F * q[:, 2:] * .9; q[:, 1] += .10 * np.hypot(q[:, 0], q[:, 2]) ** 2 - .12; sk.append((q, np.clip(r * ln * 1.15, .0036, .016), LL * ln)); ld.append(rs.uniform(.5, 1.9))
        o = np.argsort([-q[2] * q[1].max() ** .3 for q in sk]); sk = [sk[i] for i in o]; ld = np.array(ld)[o]
        for lod in range(4):
            m = max(6, int(len(sk) * (1, .7, .4, .16)[lod])); use = sk[:m]; tw = trees.snowy(use, [(6 if q[1].max() > .012 else 5) if lod == 0 else 4 if lod == 1 else 3 for q in use], (.006, .015, .05, .12)[lod], (1, 1.05, 1.3, 2)[lod], (.0045, .006, .010, .018)[lod], .5, np.random.default_rng(3), ld[:m], (.06, .10, .3, 0)[lod], 1.5); y = np.clip(tw['P'][:, 1] / 2, 0, 1)
            tw['C'] = np.c_[.45 + .55 * y, y ** 1.5 * .7, tw['B'], np.clip(tw['R'] / .05, .02, 1)]; tw.pop('R'); tw.pop('B'); out[f'shrub{v}_{lod}'] = tw
    return out

def litter():
    """Square metres of fallen leaves: the same scanned leaves, lying flat and curled."""
    import trees; out = {}
    for v, mix in enumerate((('oak', 'beech'), ('maple', 'beech', 'oak'), ('oak', 'elm', 'maple'))):
        rs = np.random.default_rng(40 + v); n = 64; xy = rs.normal(size=(n, 2)) * .34; a = rs.uniform(0, 6.283, n); A = np.c_[np.cos(a), rs.uniform(-.25, .3, n), np.sin(a)]; A /= np.linalg.norm(A, axis=1, keepdims=True); F = np.c_[rs.normal(size=n) * .22, np.ones(n), rs.normal(size=n) * .22]; F -= A * (F * A).sum(1, keepdims=True); F /= np.linalg.norm(F, axis=1, keepdims=True); C = np.c_[xy[:, 0], rs.uniform(.012, .05, n), xy[:, 1]]; ln = rs.uniform(.075, .13, n); tone = rs.uniform(0, .999, n); kind = rs.integers(0, len(mix), n)
        for lod in range(4):
            c = (64, 44, 22, 8)[lod]; ms = []
            for q in range(len(mix)):
                j = np.flatnonzero(kind[:c] == q); m = trees.leaves(mix[q], C[j], A[j], F[j], ln[j] * (1, 1.2, 1.6, 2.5)[lod], tone[j], 'full' if lod == 0 else 'mid' if lod == 1 else 'kite', np.random.default_rng(3), np.array([0, -3, 0])); i = m.pop('I'); m['P'][:, 1] = np.maximum(m['P'][:, 1], .004); m['C'] = np.c_[.45 + .55 * np.clip(m['P'][:, 1] / .06, 0, 1), np.zeros(len(i)), rs.random(len(j))[i], tone[j][i]]; ms.append(m)
            out[f'litter{v}_{lod}'] = stack(ms)
    return out

def show(name, out):
    fresh(); T = {'tussock': RAW + 'grass_medium_02/textures/dry_diff.jpg', 'tuft': RAW + 'grass_medium_01/textures/dry_diff.jpg', 'fern': RAW + 'fern_02/textures/fern_02_diff_2k.jpg', 'rockA': RAW + 'rock_moss_set_01/textures/rock_moss_set_01_diff_2k.jpg', 'rockB': RAW + 'rock_moss_set_02/textures/rock_moss_set_02_diff_2k.jpg', 'log': RAW + 'dead_tree_trunk_02/textures/dead_tree_trunk_02_diff_2k.jpg', 'stump': RAW + 'tree_stump_01/textures/tree_stump_01_diff_2k.jpg', 'stick': RAW + 'dry_branches_medium_01/textures/dry_branches_medium_01_diff_2k.jpg', 'root': RAW + 'root_cluster_02/textures/root_cluster_02_diff_2k.jpg'}
    M = {}; x = {}; obs = []; lead = 0; cols = sorted({k[:-1] for k in out})
    for k, m in out.items():
        key = next((q for q in T if k.startswith(q)), 'leaf' if 'leaf' in k or 'litter' in k else 'wood'); lod = int(k[-1]); stem = k[:-1].replace('_wood', '').replace('_leaf', '')
        if key not in M: M[key] = material(key, diff=ROOT + '/assets/work/leaves/sheet.png' if key == 'leaf' else T.get(key), color=(.12, .08, .07), translucent=0 if key in ('rockA', 'rockB', 'log', 'stump', 'stick', 'root', 'wood') else .35)
        w = max(np.ptp(m['P'][:, 0]), np.ptp(m['P'][:, 2]), .1) * 1.15
        if stem not in x: x[stem] = lead; lead += w
        o = obj(k, m['P'], m['U'], m['T']); o.data.materials.append(M[key]); o.location = (x[stem] + w / 2, -lod * w * 1.0, 0); obs.append(o)
    look(f'/tmp/claude-0/s/424807734066/scratchpad/shots/p_{name}.png', obs, azs=(0,), el=28, size=(1700, 620), samples=14, sun=(4, (.95, 0, 2.6)), dist=1.45, threads=2)

if __name__ == '__main__':
    n = sys.argv[-1]; o = globals()[n](); write_glb(WORK + n + '.glb', o); show(n, o)
