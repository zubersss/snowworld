"""The big scanned fir (Poly Haven fir_tree_01, 4 million needle triangles) -> light firs.
Its real boughs are photographed from above and from the side, and those pictures hang where the scanned boughs were.
Run: python tools/blender/firs.py sheet | relief | develop | trees   (bpy, numpy, scipy)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from trees import skeletons, tubes, simplify
from scipy.spatial import cKDTree
from scipy import ndimage as nd
from PIL import Image
SRC = RAW + 'fir_tree_01/textures/fir_tree_01_'; CACHE = ROOT + '/assets/work/firs/'; os.makedirs(CACHE, exist_ok=True); TW, TH = 4, 2; TOPV = .6875   # share of a tile used by the view from above

def scan(v):
    """Tree a or b, foot of the trunk at the origin."""
    f = f'{CACHE}{v}.npz'
    if not os.path.exists(f):
        d = {}
        for mn, m, P, U, T in load('fir_tree_01'):
            if f'01_{v}_' in mn: k = 'trunk' if 'trunk' in m else m.split('01_')[1].split('_')[0]; n, l = islands(P, T); d.update({k + 'P': P, k + 'U': U, k + 'T': T, k + 'L': l})
        t = d['trunkP']; c = t[t[:, 1] < .5]; o = np.r_[np.median(c[:, 0]), 0, np.median(c[:, 2])].astype('f4')
        for k in ('trunk', 'bark', 'twig', 'dead'): d[k + 'P'] = d[k + 'P'] - o
        np.savez(f, **d)
    return dict(np.load(f))
def axis(t):
    h = np.arange(0, t[:, 1].max(), .4); c = np.array([np.median(t[np.abs(t[:, 1] - y) < .35][:, [0, 2]], 0) for y in h]); r = np.array([np.linalg.norm(t[np.abs(t[:, 1] - y) < .35][:, [0, 2]] - q, axis=1).mean() for y, q in zip(h, c)]); return lambda y: np.stack([np.interp(y, h, c[:, 0]), np.interp(y, h, c[:, 1])], -1), lambda y: np.interp(y, h, r)
def boughs(D):
    """Every needle and twig goes to the nearest main bough; each bough gets its own straightened frame."""
    ax, _ = axis(D['trunkP']); B, L, T = D['barkP'], D['barkL'], D['barkT']; n = L.max() + 1; prim = [i for i in range(n) if np.linalg.norm(np.ptp(B[L == i], 0)) > .95]
    P, lab = D['twigP'], D['twigL']; m = lab.max() + 1; cnt = np.bincount(lab, minlength=m); C = np.stack([np.bincount(lab, P[:, k], m) / cnt for k in range(3)], 1)
    small = [i for i in range(n) if i not in set(prim)]; sc = np.array([B[L == i].mean(0) for i in small]); PP = np.concatenate([B[L == i] for i in prim]); own = np.concatenate([np.full((L == i).sum(), j) for j, i in enumerate(prim)]); dist, near = cKDTree(PP).query(C); who = own[near]; ds, ns = cKDTree(PP).query(sc); ws = own[ns]
    H = P[:, 1].max(); top = max(B[L == i][:, 1].max() for i in prim); lead = (C[:, 1] > H - 1.7) & (np.linalg.norm(C[:, [0, 2]] - ax(C[:, 1]), axis=1) < (H - C[:, 1]) * .5 + .12); who[lead] = -1; out = []
    for j in list(range(len(prim))) + [-1]:
        q = who == j
        if q.sum() < 60: continue
        c = C[q]
        if j >= 0: b = B[L == prim[j]]; o = b[np.argmin(np.linalg.norm(b[:, [0, 2]] - ax(b[:, 1]), axis=1))]; d = c.mean(0) - o; d[1] = 0; d /= np.linalg.norm(d); up = np.array([0, 1, 0.]); side = np.cross(d, up)
        else: o = np.r_[ax(H - 1.7), 0][[0, 2, 1]].astype(float); o[1] = H - 1.7; d = np.array([0, 1, 0.]); up = np.array([0, 0, 1.]); side = np.cross(d, up)
        e = c - o; s, w, y = e @ d, e @ side, e @ up; Ls = np.percentile(s, 99.7) * 1.03; M = np.stack([s, s * s], 1); k = np.linalg.lstsq(M, y, rcond=None)[0] if j >= 0 else np.zeros(2); y = y - M @ k
        out.append(dict(j=j, who=q, o=o, d=d, side=side, up=up, L=Ls, W=np.percentile(np.abs(w), 99.3) * 1.04, Y=np.percentile(np.abs(y), 99.3) * 1.05, k=k, n=int(q.sum()), twigs=[small[i] for i in np.flatnonzero(ws == j)] + ([prim[j]] if j >= 0 else [])))
    return out
def local(b, P): e = P - b['o']; s = e @ b['d']; return np.stack([s, e @ b['side'], e @ b['up'] - b['k'][0] * s - b['k'][1] * s * s], 1)

def choose(bs):
    r = sorted([b for b in bs if b['j'] >= 0], key=lambda b: b['L']); d = [b['n'] / (b['L'] * b['W']) for b in r]; out = []
    for i in range(7): a, z = int(len(r) * i / 7), int(len(r) * (i + 1) / 7); out.append(r[a + int(np.argmax(d[a:z]))])   # the fullest bough of each length
    return out + [b for b in bs if b['j'] < 0]

def fallen(q, L, W, seed, cell=.0032, much=.42):
    """A fall of snow on one bough. q = needles in the bough's own frame (along, across, up). It lies along the backs of the twigs, bridges them where they stand close, and drops through where they are thin or where one spray ends above another."""
    ns, nw = int(L * 1.02 / cell), int(2 * W / cell); i, j = (q[:, 0] / cell).astype(int), ((q[:, 1] + W) / cell).astype(int); ok = (i >= 0) & (j >= 0) & (i < ns) & (j < nw); top = np.full((ns, nw), -9., 'f4'); np.maximum.at(top, (i[ok], j[ok]), q[ok, 2]); m = (top > -8).astype('f4'); rs = np.random.default_rng(seed); g = lambda a, r: nd.gaussian_filter(a, r / cell)
    lump = lambda r: (lambda a: a / a.std())(g(rs.standard_normal((ns, nw)), r)); up = nd.maximum_filter(np.where(m > 0, top, -9), size=5); m5 = (up > -8).astype('f4'); mean = lambda r: g(np.where(m5 > 0, up, 0), r) / np.maximum(g(m5, r), 1e-3); E, wide = mean(.010), mean(.045); close = g(m, .012); close /= max(np.percentile(close[m5 > 0], 85), .05)
    gx, gy = np.gradient(E, cell); steep = np.hypot(gx, gy); n1, n2, n3 = lump(.06), lump(.018), lump(.16); along = np.linspace(0, 1, ns)[:, None]; k = np.clip(close, 0, 1.3) * .8 + np.clip((E - wide) / .022, -1.2, 1.2) * .34 + n1 * .20 + n2 * .07 + n3 * .24 - np.interp(along, [0, .12, .3, 1], [.7, .3, 0, 0]) - np.clip(steep - .9, 0, 2) * .8; k = np.where(m5 > 0, k, k - 1.2); lim = np.quantile(k[m5 > 0], 1 - much)
    T = nd.gaussian_filter(np.clip((k - lim) / .42, 0, 1), 1.6); T = np.where(steep < 2.2, T, 0); T = np.clip(T - .10, 0, 1) / .9; thick = np.sqrt(T) * (.020 + .008 * L) * (1 + n1 * .25 + n2 * .16); y = E - .004 + np.maximum(thick, 0)
    on = thick > .001; near = nd.binary_dilation(on, iterations=1); idx = np.full((ns, nw), -1); idx[near] = np.arange(near.sum()); I, J = np.nonzero(near); y = np.where(on, y, E - .010); P = np.c_[(I + .5) * cell, (J + .5) * cell - W, y[I, J]]; A, B, C, D_ = idx[:-1, :-1], idx[1:, :-1], idx[:-1, 1:], idx[1:, 1:]; flat = np.maximum.reduce([np.abs(y[1:, :-1] - y[:-1, :-1]), np.abs(y[:-1, 1:] - y[:-1, :-1]), np.abs(y[1:, 1:] - y[:-1, :-1])]) < .014; f = (A >= 0) & (B >= 0) & (C >= 0) & (D_ >= 0) & flat; T_ = np.concatenate([np.stack([A[f], B[f], C[f]], 1), np.stack([C[f], B[f], D_[f]], 1)]); return P.astype('f4'), T_, float((on & (m5 > 0)).sum() / m5.sum())

def sheet():
    """Eight boughs under snow, each from above and from the side: colour with the light that finds its way in, and beside it how the surface lies and what is snow."""
    D = scan('a'); bs = choose(boughs(D)); fresh(); s = bpy.context.scene; P, U, T, lab = (D['twig' + k] for k in 'PUTL'); tl = lab[T[:, 0]]; PX = 1024; both = []
    def mat(n, tex, near=.09, tint=None):
        m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; a = N('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = near; a.samples = 6; e = N('ShaderNodeEmission'); o = N('ShaderNodeOutputMaterial')
        if tex: i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(tex); nt.links.new(i.outputs[0], a.inputs['Color'])
        else: a.inputs['Color'].default_value = tint
        nt.links.new(a.outputs['Color'], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0]); return m
    lay = bpy.data.materials.new('lay'); lay.use_nodes = True; nt = lay.node_tree; nt.nodes.clear(); c_ = nt.nodes.new('ShaderNodeVertexColor'); c_.layer_name = 'Color'; e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(c_.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
    mt, mb, ms = mat('twig', SRC + 'twig_diff_2k.jpg'), mat('bark', SRC + 'bark_diff_2k.jpg'), mat('snow', None, .10, (.90, .90, .90, 1)); info = []
    for i, b in enumerate(bs):
        cx, cy = i % TW, TH - 1 - i // TW; parts = [(*pick(P, U, T, b['who'][tl]), mt)]; bl = D['barkL'][D['barkT'][:, 0]]; parts.append((*pick(D['barkP'], D['barkU'], D['barkT'], np.isin(bl, b['twigs'])), mb)); info.append({k: float(b[k]) for k in 'LWY'}); parts = [(local(b, p), u, t, m) for p, u, t, m in parts if len(t)]
        if b['j'] >= 0: q = parts[0][0]; t = parts[0][2]; q = np.concatenate([q, q[t].mean(1), (q[t[:, 0]] + q[t[:, 1]]) / 2, (q[t[:, 1]] + q[t[:, 2]]) / 2]); sp, st, share = fallen(q, b['L'], b['W'], 40 + i); print('bough', i, round(b['L'], 2), 'snow on', round(share, 2), len(st)); parts.append((sp, np.zeros((len(sp), 2), 'f4'), st, ms))
        for q, u, t, m in parts:
            S = 1 / b['L']; r = q[:, [0, 2, 1]] * [1, 1, -1]; n = normals(r.astype('f4'), t); n = np.c_[n[:, 0], -n[:, 2], n[:, 1]]     # along, across, up
            for view in (0, 1):                            # sheet plane is x right, y up (Blender), camera above
                x = cx + np.clip(q[:, 0] * S, -.02, 1) * .97 + .02; v, z = (q[:, 1] / b['W'], q[:, 2]) if view == 0 else (q[:, 2] / b['Y'], q[:, 1]); y = cy + (1 - TOPV / 2 if view == 0 else (1 - TOPV) / 2) + v * (TOPV / 2 if view == 0 else (1 - TOPV) / 2) * .97; ok = (np.abs(v) < 1) & (q[:, 0] < b['L']) & (q[:, 0] > -.03 * b['L'])
                a, bb, to = (n[:, 0], n[:, 1], n[:, 2]) if view == 0 else (n[:, 0], n[:, 2], n[:, 1]); f = np.where(to < 0, -1, 1); c = np.c_[a * f * .5 + .5, bb * f * .5 + .5, np.full(len(q), 1. if m is ms else 0.), np.ones(len(q))]
                o = obj('o', np.stack([x, z * S * .5, -y], 1).astype('f4'), u, t[ok[t].all(1)], colors=c); o.data.materials.append(m); both.append(o)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = TW; cam.location = (TW / 2, TH / 2, 20); s.collection.objects.link(cam); s.camera = cam; s.render.engine = 'CYCLES'; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = TW * PX, TH * PX; s.cycles.filter_width = 1.1; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'
    s.view_settings.view_transform = 'Standard'; s.cycles.samples = 20; s.render.filepath = CACHE + 'raw.png'; bpy.ops.render.render(write_still=True)
    for o in both: o.data.materials.clear(); o.data.materials.append(lay)
    s.view_settings.view_transform = 'Raw'; s.cycles.samples = 10; s.render.filepath = CACHE + 'raw_n.png'; bpy.ops.render.render(write_still=True); json.dump(info, open(CACHE + 'needles.json', 'w')); develop()

def relief():
    """How high the needles of each photographed bough lie, on a net of five by five: the cards that carry the pictures are bent to it."""
    D = scan('a'); bs = choose(boughs(D)); info = json.load(open(CACHE + 'needles.json')); P, T, tl = D['twigP'], D['twigT'], D['twigL'][D['twigT'][:, 0]]
    for b, o in zip(bs, info):
        q = local(b, P[np.unique(T[b['who'][tl]])]); s, w = q[:, 0] / b['L'], q[:, 1] / b['W']; net = []
        for i in range(5):
            for j in range(5): k = np.exp(-((s - i / 4) / .13) ** 2 - ((w - (j / 2 - 1)) / .26) ** 2); a = k.sum(); net.append(float((k * q[:, 2]).sum() / max(a, 1e-6) * min(1, a / 400) / b['L']))
        o['net'] = [round(x, 4) for x in net]
    json.dump(info, open(CACHE + 'needles.json', 'w')); print([(min(o['net']), max(o['net'])) for o in info])

def develop():
    im = np.asarray(Image.open(CACHE + 'raw.png').convert('RGBA')).astype('f4'); nm = np.asarray(Image.open(CACHE + 'raw_n.png').convert('RGBA')).astype('f4'); a = im[..., 3]; ix = nd.distance_transform_edt(a < 110, return_distances=False, return_indices=True); c = im[..., :3][ix[0], ix[1]]; n = nm[..., :3][ix[0], ix[1]]
    # every needle told from the next, and hoar on the needles that stand up round the snow, so that it has no cut edge
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); rs = np.random.default_rng(5); solid = (n[..., 2] / 255).astype('f4'); lum = c.mean(-1); dark = np.where(solid > .5, np.nan, lum); w = (solid < .5).astype('f4'); mean = nd.gaussian_filter(np.where(solid > .5, 0, lum), 9) / np.maximum(nd.gaussian_filter(w, 9), .02); part = np.clip(lum / np.maximum(mean, 4), .25, 2.6); high = ss(.75, 1.6, part) * w; grit = nd.gaussian_filter(rs.standard_normal(solid.shape).astype('f4'), 1.6); grit /= grit.std()
    c = c * (part ** .9)[..., None] * w[..., None] + c * (1 - w[..., None]); near = nd.gaussian_filter(solid, 11); far = nd.gaussian_filter(solid, 24)
    sh = [np.roll(x, (173, 1024 + 61), (0, 1)) for x in (high, w, c)]; through = sh[0] * sh[1] * ss(.98, .60, near) * w.__rsub__(1); c = c * (1 - through[..., None]) + sh[2] * through[..., None]      # needles come through where the snow lies thin
    snow = np.maximum(ss(.12, .55, nd.gaussian_filter(solid, 1.8) + grit * .10) * (1 - through), ss(.10, .50, far) * ss(.85, 1.55, part) * w * .75)[..., None]; n = n.copy(); n[..., 2] = snow[..., 0] * 255
    green = c * np.array([.62, .80, .92]); green = green * .55 + green.mean(-1, keepdims=True) * .45 * np.array([.80, 1.0, 1.02]); c = green * (1 - snow) + np.maximum(c * .86 + 30, (150 + 60 * high)[..., None] * w[..., None]) * snow; a = np.clip((a / 255) ** .72 * 255, 0, 255); Image.fromarray(np.dstack([np.clip(c, 0, 255), a]).astype('u1'), 'RGBA').save(CACHE + 'needles.png'); Image.fromarray(np.dstack([n, np.full(a.shape, 255)]).astype('u1'), 'RGBA').save(CACHE + 'needles_n.png')
    bg = Image.new('RGBA', (TW * 1024, TH * 1024), (120, 118, 132, 255)); bg.alpha_composite(Image.open(CACHE + 'needles.png')); bg.convert('RGB').resize((2048, 1024), Image.LANCZOS).save(CACHE + 'check.png')
    g = lambda n: np.asarray(Image.open(SRC + f'trunk_a_{n}_2k.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)); d, r, n = g('diff'), g('arm'), g('nor_gl'); Image.fromarray(d).save(WORK + 'fir_wood_a.png'); Image.fromarray(np.dstack([d, r[..., 1]]), 'RGBA').save(WORK + 'fir_wood_ar.png'); Image.fromarray(np.dstack([n[..., :2], r[..., 0], d.mean(-1).astype('u1')]), 'RGBA').save(WORK + 'fir_wood_n.png')

def hang(ax, H, R, low, rs):
    """The scanned boughs in a spruce's order: whorls up the trunk, long and drooping below, short and rising near the top."""
    out = []; y = low; turn = 0
    while y < H - .75:
        t = (y - low) / (H - low); n = int(round(np.interp(t, [0, .15, .7, 1], [5, 6, 5, 4]))); turn += 2.4
        for i in range(n):
            if rs.random() < .06: continue
            a = turn + (i + rs.uniform(-.28, .28)) / n * 2 * np.pi; h = y + rs.uniform(-.16, .16); L = R * (1 - t) ** .82 * np.interp(t, [0, .1], [.82, 1]) * rs.uniform(.78, 1.16) + .32; d = np.array([np.cos(a), 0, np.sin(a)]); up = np.array([0, 1, 0.]); c = ax(np.array(h)); fall = np.interp(t, [0, .45, .8, 1], [-.52, -.34, .05, .75]) + rs.uniform(-.09, .09)
            out.append(dict(j=0, o=np.array([c[0], h, c[1]]), d=d, side=np.cross(d, up), up=up, L=L, W=L * rs.uniform(.27, .36) + .10 + .14 * t, Y=L * .15 + .13 + .07 * t, k=np.array([fall, np.interp(t, [0, .5, 1], [.20, .16, 0]) / L])))
        y += np.interp(t, [0, 1], [.50, .24]) * rs.uniform(.85, 1.15)
    for b in list(out):                                  # smaller boughs that leave the big ones on either side, a little above and below
        if b['L'] < .9: continue
        for z in (-1, 1):
            if rs.random() < .40: continue
            s = rs.uniform(.26, .50) * b['L']; o = b['o'] + s * b['d'] + (b['k'][0] * s + b['k'][1] * s * s) * b['up']; w = z * rs.uniform(.55, .95); d = b['d'] * np.cos(w) + b['side'] * np.sin(w); L = b['L'] * rs.uniform(.46, .62); up = np.array([0, 1, 0.]); out.append(dict(j=0, sub=1, o=o + up * rs.uniform(-.05, .07), d=d, side=np.cross(d, up), up=up, L=L, W=L * rs.uniform(.32, .42) + .05, Y=L * .15 + .08, k=np.array([b['k'][0] + rs.uniform(-.22, .06), b['k'][1] * 1.3])))
    c = ax(np.array(H - 1.25)); out.append(dict(j=-1, o=np.array([c[0], H - 1.25, c[1]]), d=np.array([0, 1, 0.]), side=np.array([1, 0, 0.]), up=np.array([0, 0, 1.]), L=1.35, W=.42, Y=.42, k=np.zeros(2))); return out

def trees():
    info = json.load(open(CACHE + 'needles.json')); A = scan('a'); axA, _ = axis(A['trunkP']); HA = A['trunkP'][:, 1].max(); lens = np.array([q['L'] for q in info[:7]])
    for name, H, R, low, seed in (('fir', 18.0, 4.5, 1.5, 3), ('fir2', 12.0, 3.5, .45, 4)):
        rs = np.random.default_rng(seed); tP = A['trunkP'].copy(); g = np.percentile(tP[:, 1], .1); bend = .45; ax = lambda y: axA(np.asarray(y) / H * HA) * bend; h1 = H - .3
        y = (tP[:, 1] - g) / HA * h1; k = H / 18.8 * 1.02; tP = np.c_[ax(y)[:, 0] + (tP[:, 0] - axA(tP[:, 1])[:, 0]) * k, y, ax(y)[:, 1] + (tP[:, 2] - axA(tP[:, 1])[:, 1]) * k].astype('f4'); out = {}; D = A; dead = skeletons(D['deadP'], D['deadT']); dead = [(c * [H / 18.8 * .6] * 3, r, l) for c, r, l in dead if c[:, 1].max() * H / 18.8 * .6 < low * 1.7]; dead.sort(key=lambda q: -q[2]); bs = hang(ax, H, R, low, rs); big = [b for b in bs[:-1] if 'sub' not in b]; small = [b for b in bs[:-1] if 'sub' in b]; order = [bs[-1]] + [big[i] for i in rs.permutation(len(big))] + small
        for lod in range(4):
            fresh(); m = reduce(obj('t', tP, A['trunkU'], A['trunkT']), (1800, 600, 200, 70)[lod]); p, u, t = arrays(m); hh = np.clip(p[:, 1] / H, 0, 1); tr = dict(P=p, N=normals(p, t), U=u, T=t, C=np.c_[np.where(p[:, 1] > low, .55, .9), hh ** 2 * .3, np.zeros(len(p)), np.ones(len(p))]); parts = [tr]
            if lod < 2 and dead: q = tubes(dead[:(73, 12)[lod]], [3] * 73, .05, 1.6, .008, .8); q['U'] = q['U'] * [.2, .3]; q['C'] = np.tile([.8, .15, 0, 1.], (len(q['P']), 1)); q.pop('R'); parts.append(q)
            out[f'{name}_wood{lod}'] = stack(parts); Ps, Ns, Us, Cs, Ts, n = [], [], [], [], [], 0
            seg = (4, 2, 1, 1)[lod]; use = order[:(len(order), len(order), int(len(big) * .92), int(len(big) * .46))[lod]]; wide = (1.0, 1.05, 1.18, 1.7)[lod]
            for b in use:
                i = 7 if b['j'] < 0 else int(rs.integers(0, 7)); cx, cy = i % TW, i // TW; b = dict(b); b['W'], b['Y'] = (b['W'], b['Y']) if b['j'] < 0 else (b['L'] * min(.62, info[i]['W'] / info[i]['L']) * (.80 if 'sub' in b else .74), b['L'] * min(.24, info[i]['Y'] / info[i]['L']) * .85); flip = rs.choice([-1, 1]); tone = rs.random(); s = np.linspace(0, 1, seg + 1); at = lambda s, w, y: b['o'] + np.outer(s * b['L'], b['d']) + np.outer(w, b['side']) + np.outer(y + (b['k'][0] * s * b['L'] + b['k'][1] * (s * b['L']) ** 2), b['up'])
                reach = np.hypot(*(b['o'][[0, 2]] - ax(b['o'][1]))); ao = lambda s: np.clip(.42 + .62 * s, 0, 1) * (.78 + .22 * (b['o'][1] - low) / (H - low)); sway = np.clip(b['o'][1] / H, 0, 1) ** 2 * .35 + s * .5
                across = (-1, -.5, 0, .5, 1) if lod < 1 else (-1, 0, 1) if lod < 2 else (-1, 1); net = np.array(info[i]['net']).reshape(5, 5)
                for a in across: w = np.full(seg + 1, a * b['W'] * wide); drop = -(.16 + .34 * s) * b['W'] * abs(a) * (b['j'] >= 0) + (nd.map_coordinates(net, [s * 4, np.full(seg + 1, a * flip * 2 + 2.)], order=1) * b['L'] * .9 if b['j'] >= 0 and lod < 2 else 0); Ps.append(at(s, w, drop)); nn = b['up'] * (.75 if b['j'] >= 0 else .1) + b['side'] * a * .55 + np.outer(.25 + s * .4, b['d']); Ns.append(nn); Us.append(np.c_[(cx + .02 + s * .97) / TW, np.full(seg + 1, (cy + TOPV / 2 - a * flip * TOPV / 2 * .97) / TH)]); Cs.append(np.c_[ao(s), sway, np.full(seg + 1, tone), np.ones(seg + 1)])
                c = len(across); q = np.arange(seg + 1); f = lambda a0, a1: np.concatenate([np.stack([q[:-1] + a0, q[1:] + a0, q[1:] + a1], 1), np.stack([q[:-1] + a0, q[1:] + a1, q[:-1] + a1], 1)])
                for z in range(c - 1): Ts.append(f(n + z * (seg + 1), n + (z + 1) * (seg + 1)))
                n += c * (seg + 1)
                if True:                                     # the same bough seen from the side
                    for a in (-1, 1): Ps.append(at(s, np.zeros(seg + 1), np.full(seg + 1, a * b['Y'] * wide))); Ns.append(b['up'] * (.55 + .2 * a) + np.outer(.3 + s * .4, b['d'])); Us.append(np.c_[(cx + .02 + s * .97) / TW, np.full(seg + 1, (cy + TOPV + (1 - TOPV) / 2 - a * (1 - TOPV) / 2 * .97) / TH)]); Cs.append(np.c_[ao(s) * (.8 + .2 * a), sway, np.full(seg + 1, tone), np.ones(seg + 1)])
                    Ts.append(f(n, n + seg + 1)); n += 2 * (seg + 1)
            N = np.concatenate(Ns); N /= np.linalg.norm(N, axis=1, keepdims=True); out[f'{name}_leaf{lod}'] = dict(P=np.concatenate(Ps).astype('f4'), N=N.astype('f4'), U=np.concatenate(Us).astype('f4'), C=np.concatenate(Cs), T=np.concatenate(Ts).astype('i4'))
        write_glb(WORK + name + '.glb', out); json.dump(dict(height=float(H), radius=float(R)), open(WORK + name + '.json', 'w'))
        if name == 'fir':
            fresh(); mw = material('w', diff=WORK + 'fir_wood_a.png'); ml = material('l', diff=CACHE + 'needles.png', translucent=.2); nt = ml.node_tree; im = next(x for x in nt.nodes if x.type == 'TEX_IMAGE'); mix = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .5; nt.links.new(im.outputs[1], gt.inputs[0]); O = nt.nodes['Material Output']; last = O.inputs[0].links[0].from_socket; nt.links.new(gt.outputs[0], mix.inputs[0]); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(last, mix.inputs[2]); nt.links.new(mix.outputs[0], O.inputs[0]); obs = []
            for lod in range(4):
                for part, m in (('wood', mw), ('leaf', ml)): q = out[f'{name}_{part}{lod}']; o = obj(part, q['P'], q['U'], q['T']); o.data.materials.append(m); o.location.x = lod * 7.5; obs.append(o)
            look('/tmp/claude-0/s/424807734066/scratchpad/shots/firs.png', obs, size=(1500, 860), samples=12, sun=(4, (1.1, 0, .6)), dist=2.45, el=3)
if __name__ == '__main__': dict(sheet=sheet, relief=relief, develop=develop, trees=trees)[sys.argv[-1]]()
