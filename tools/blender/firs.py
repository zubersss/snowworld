"""The big scanned fir (Poly Haven fir_tree_01, 4 million needle triangles) -> light firs.
Its real boughs are photographed from above and from the side, and those pictures hang where the scanned boughs were.
Run: python tools/blender/firs.py sheet | trees   (bpy, numpy, scipy)"""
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

def sheet():
    D = scan('a'); bs = choose(boughs(D)); fresh(); s = bpy.context.scene; P, U, T, lab = (D['twig' + k] for k in 'PUTL'); tl = lab[T[:, 0]]
    def mat(n, tex):
        m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(tex); a = N('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = .09; a.samples = 8; e = N('ShaderNodeEmission'); o = N('ShaderNodeOutputMaterial'); nt.links.new(i.outputs[0], a.inputs['Color']); nt.links.new(a.outputs['Color'], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0]); return m
    mt, mb = mat('twig', SRC + 'twig_diff_2k.jpg'), mat('bark', SRC + 'bark_diff_2k.jpg'); info = []
    for i, b in enumerate(bs):
        cx, cy = i % TW, TH - 1 - i // TW; parts = [(*pick(P, U, T, b['who'][tl]), mt)]; bl = D['barkL'][D['barkT'][:, 0]]; parts.append((*pick(D['barkP'], D['barkU'], D['barkT'], np.isin(bl, b['twigs'])), mb)); info.append({k: float(b[k]) for k in 'LWY'})
        for p, u, t, m in parts:
            if not len(t): continue
            q = local(b, p); S = 1 / b['L']
            for view in (0, 1):                            # sheet plane is x right, y up (Blender), camera above
                x = cx + np.clip(q[:, 0] * S, -.02, 1) * .97 + .02; v, z = (q[:, 1] / b['W'], q[:, 2]) if view == 0 else (q[:, 2] / b['Y'], q[:, 1]); y = cy + (1 - TOPV / 2 if view == 0 else (1 - TOPV) / 2) + v * (TOPV / 2 if view == 0 else (1 - TOPV) / 2) * .97; ok = (np.abs(v) < 1) & (q[:, 0] < b['L']) & (q[:, 0] > -.03 * b['L'])
                o = obj('o', np.stack([x, z * S * .5, -y], 1).astype('f4'), u, t[ok[t].all(1)]); o.data.materials.append(m)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = TW; cam.location = (TW / 2, TH / 2, 20); s.collection.objects.link(cam); s.camera = cam; s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = TW * 512, TH * 512; s.cycles.filter_width = 1.1; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'; s.view_settings.view_transform = 'Standard'; s.render.filepath = CACHE + 'raw.png'; bpy.ops.render.render(write_still=True)
    im = np.asarray(Image.open(CACHE + 'raw.png').convert('RGBA')).astype('f4'); a = im[..., 3]; ix = nd.distance_transform_edt(a < 110, return_distances=False, return_indices=True); c = im[..., :3][ix[0], ix[1]]; a = np.clip((a / 255) ** .72 * 255, 0, 255); Image.fromarray(np.dstack([c, a]).astype('u1'), 'RGBA').save(CACHE + 'needles.png'); json.dump(info, open(CACHE + 'needles.json', 'w')); bg = Image.new('RGBA', (2048, 1024), (205, 198, 210, 255)); bg.alpha_composite(Image.open(CACHE + 'needles.png')); bg.convert('RGB').save(CACHE + 'check.png')
    # trunk picture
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
    c = ax(np.array(H - 1.25)); out.append(dict(j=-1, o=np.array([c[0], H - 1.25, c[1]]), d=np.array([0, 1, 0.]), side=np.array([1, 0, 0.]), up=np.array([0, 0, 1.]), L=1.35, W=.42, Y=.42, k=np.zeros(2))); return out

def trees():
    info = json.load(open(CACHE + 'needles.json')); A = scan('a'); axA, _ = axis(A['trunkP']); HA = A['trunkP'][:, 1].max(); lens = np.array([q['L'] for q in info[:7]])
    for name, H, R, low, seed in (('fir', 18.0, 4.5, 1.5, 3), ('fir2', 12.0, 3.5, .45, 4)):
        rs = np.random.default_rng(seed); tP = A['trunkP'].copy(); g = np.percentile(tP[:, 1], .1); bend = .45; ax = lambda y: axA(np.asarray(y) / H * HA) * bend; h1 = H - .3
        y = (tP[:, 1] - g) / HA * h1; k = H / 18.8 * 1.02; tP = np.c_[ax(y)[:, 0] + (tP[:, 0] - axA(tP[:, 1])[:, 0]) * k, y, ax(y)[:, 1] + (tP[:, 2] - axA(tP[:, 1])[:, 1]) * k].astype('f4'); out = {}; D = A; dead = skeletons(D['deadP'], D['deadT']); dead = [(c * [H / 18.8 * .6] * 3, r, l) for c, r, l in dead if c[:, 1].max() * H / 18.8 * .6 < low * 1.7]; dead.sort(key=lambda q: -q[2]); bs = hang(ax, H, R, low, rs); order = [bs[-1]] + [bs[i] for i in rs.permutation(len(bs) - 1)]
        for lod in range(4):
            fresh(); m = reduce(obj('t', tP, A['trunkU'], A['trunkT']), (1800, 600, 200, 70)[lod]); p, u, t = arrays(m); hh = np.clip(p[:, 1] / H, 0, 1); tr = dict(P=p, N=normals(p, t), U=u, T=t, C=np.c_[np.where(p[:, 1] > low, .55, .9), hh ** 2 * .3, np.zeros(len(p)), np.ones(len(p))]); parts = [tr]
            if lod < 2 and dead: q = tubes(dead[:(73, 12)[lod]], [3] * 73, .05, 1.6, .008, .8); q['U'] = q['U'] * [.2, .3]; q['C'] = np.tile([.8, .15, 0, 1.], (len(q['P']), 1)); q.pop('R'); parts.append(q)
            out[f'{name}_wood{lod}'] = stack(parts); Ps, Ns, Us, Cs, Ts, n = [], [], [], [], [], 0
            seg = (3, 2, 1, 1)[lod]; use = order[:int(len(order) * (1, 1, .85, .42)[lod])]; wide = (1.0, 1.05, 1.18, 1.7)[lod]
            for b in use:
                i = 7 if b['j'] < 0 else int(rs.integers(0, 7)); cx, cy = i % TW, i // TW; flip = rs.choice([-1, 1]); tone = rs.random(); s = np.linspace(0, 1, seg + 1); at = lambda s, w, y: b['o'] + np.outer(s * b['L'], b['d']) + np.outer(w, b['side']) + np.outer(y + (b['k'][0] * s * b['L'] + b['k'][1] * (s * b['L']) ** 2), b['up'])
                reach = np.hypot(*(b['o'][[0, 2]] - ax(b['o'][1]))); ao = lambda s: np.clip(.42 + .62 * s, 0, 1) * (.78 + .22 * (b['o'][1] - low) / (H - low)); sway = np.clip(b['o'][1] / H, 0, 1) ** 2 * .35 + s * .5
                across = (-1, 0, 1) if lod < 1 else (-1, 1)
                for a in across: w = np.full(seg + 1, a * b['W'] * wide); drop = -.16 * b['W'] * abs(a) * np.ones(seg + 1) * (b['j'] >= 0); Ps.append(at(s, w, drop)); nn = b['up'] * (.75 if b['j'] >= 0 else .1) + b['side'] * a * .55 + np.outer(.25 + s * .4, b['d']); Ns.append(nn); Us.append(np.c_[(cx + .02 + s * .97) / TW, np.full(seg + 1, (cy + TOPV / 2 - a * flip * TOPV / 2 * .97) / TH)]); Cs.append(np.c_[ao(s), sway, np.full(seg + 1, tone), np.ones(seg + 1)])
                c = len(across); q = np.arange(seg + 1); f = lambda a0, a1: np.concatenate([np.stack([q[:-1] + a0, q[1:] + a0, q[1:] + a1], 1), np.stack([q[:-1] + a0, q[1:] + a1, q[:-1] + a1], 1)])
                for z in range(c - 1): Ts.append(f(n + z * (seg + 1), n + (z + 1) * (seg + 1)))
                n += c * (seg + 1)
                if True:                                     # the same bough seen from the side
                    for a in (-1, 1): Ps.append(at(s, np.zeros(seg + 1), np.full(seg + 1, a * b['Y'] * wide))); Ns.append(b['up'] * (.55 + .2 * a) + np.outer(.3 + s * .4, b['d'])); Us.append(np.c_[(cx + .02 + s * .97) / TW, np.full(seg + 1, (cy + TOPV + (1 - TOPV) / 2 - a * (1 - TOPV) / 2 * .97) / TH)]); Cs.append(np.c_[ao(s) * (.8 + .2 * a), sway, np.full(seg + 1, tone), np.ones(seg + 1)])
                    Ts.append(f(n, n + seg + 1)); n += 2 * (seg + 1)
            if lod < 3:                                      # snow lying along the boughs in long lobes, as the weight of it settles
                r4 = np.random.default_rng(seed + 20); m_ = (7, 5, 3)[lod]; Ps_, Ts_, Cs_, Us_, k_ = [], [], [], [], 0
                for b in use:
                    if b['j'] < 0: continue
                    for turn, len_, wd in ((0, 1.0, .25), (-.42, .72, .17), (.42, .72, .17))[:(3, 3, 1)[lod]]:
                        if r4.random() < .30: continue
                        s = np.linspace(.10 if turn else .16, len_ * r4.uniform(.84, 1.0), m_); a4 = np.array([-1, -.45, .45, 1]) if lod < 2 else np.array([-1, 0, 1]); fat = np.sin(np.pi * np.clip((np.arange(m_) + .35) / (m_ - .3), 0, 1)) ** .6 * (1 + r4.uniform(-.35, .35, m_)); mid = turn * (s - s[0]) * b['L'] * .8; hw = b['W'] * wd * fat * (1, 1.05, 1.9)[lod]; hi = np.clip(b['L'] * .034 + .018, .03, .11) * fat
                        for i4 in range(m_):
                            base = b['o'] + s[i4] * b['L'] * b['d'] + (b['k'][0] * s[i4] * b['L'] + b['k'][1] * (s[i4] * b['L']) ** 2) * b['up']; w4 = mid[i4] + a4 * hw[i4]; Ps_.append(base + np.outer(w4, b['side']) + np.outer(-.16 * np.abs(w4) + hi[i4] * (1 - a4 ** 2) + .004, b['up'])); Cs_.append(np.c_[np.full(len(a4), np.clip(.45 + .6 * s[i4], 0, 1)), np.full(len(a4), np.clip(b['o'][1] / H, 0, 1) ** 2 * .35 + s[i4] * .5), np.ones(len(a4)), np.ones(len(a4))]); Us_.append(np.c_[a4 * .5 + .5, np.full(len(a4), s[i4])])
                        c4 = len(a4); q4 = np.arange(m_ - 1)[:, None] * c4 + np.arange(c4 - 1) + k_; q4 = q4.ravel(); Ts_ += [np.stack([q4, q4 + c4, q4 + 1], 1), np.stack([q4 + 1, q4 + c4, q4 + c4 + 1], 1)]; k_ += m_ * c4
                P_ = np.concatenate(Ps_).astype('f4'); T_ = np.concatenate(Ts_).astype('i4'); N_ = normals(P_, T_)
                if N_[:, 1].mean() < 0: T_ = T_[:, ::-1]; N_ = -N_
                out[f'{name}_wood{lod}'] = stack([out[f'{name}_wood{lod}'], dict(P=P_, N=N_, U=np.concatenate(Us_).astype('f4'), T=T_, C=np.concatenate(Cs_))])
            N = np.concatenate(Ns); N /= np.linalg.norm(N, axis=1, keepdims=True); out[f'{name}_leaf{lod}'] = dict(P=np.concatenate(Ps).astype('f4'), N=N.astype('f4'), U=np.concatenate(Us).astype('f4'), C=np.concatenate(Cs), T=np.concatenate(Ts).astype('i4'))
        write_glb(WORK + name + '.glb', out); json.dump(dict(height=float(H), radius=float(R)), open(WORK + name + '.json', 'w'))
        if name == 'fir':
            fresh(); mw = material('w', diff=WORK + 'fir_wood_a.png'); ml = material('l', diff=CACHE + 'needles.png', translucent=.2); nt = ml.node_tree; im = next(x for x in nt.nodes if x.type == 'TEX_IMAGE'); mix = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .5; nt.links.new(im.outputs[1], gt.inputs[0]); O = nt.nodes['Material Output']; last = O.inputs[0].links[0].from_socket; nt.links.new(gt.outputs[0], mix.inputs[0]); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(last, mix.inputs[2]); nt.links.new(mix.outputs[0], O.inputs[0]); obs = []
            for lod in range(4):
                for part, m in (('wood', mw), ('leaf', ml)): q = out[f'{name}_{part}{lod}']; o = obj(part, q['P'], q['U'], q['T']); o.data.materials.append(m); o.location.x = lod * 7.5; obs.append(o)
            look('/tmp/claude-0/s/424807734066/scratchpad/shots/firs.png', obs, size=(1500, 860), samples=12, sun=(4, (1.1, 0, .6)), dist=2.45, el=3)
if __name__ == '__main__': dict(sheet=sheet, trees=trees)[sys.argv[-1]]()
