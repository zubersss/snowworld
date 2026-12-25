"""Frost lace: real branch ends of the scanned trees, laid flat and photographed with rime along their upper side.
The pictures hang where such branch ends grow, so bare winter crowns stay feathery and cheap.
Run: python tools/blender/lace.py   -> assets/work/lace/lace.png (colour + cover)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import trees, pickle
from scipy.spatial import cKDTree
from scipy import ndimage as nd
from PIL import Image
OUT = ROOT + '/assets/work/lace/'; os.makedirs(OUT, exist_ok=True); COLS, ROWS, TILE = 4, 2, 512

def family(sk):
    """Which thicker twig each twig grows from, and how far each one reaches with everything on it."""
    P = np.concatenate([c for c, _, _ in sk]); who = np.repeat(np.arange(len(sk)), [len(c) for c, _, _ in sk]); r = np.array([q.max() for _, q, _ in sk]); rank = np.argsort(np.argsort(-r + np.arange(len(r)) * 1e-9)); k = cKDTree(P); d, i = k.query(np.array([c[0] for c, _, _ in sk]), k=24); w = who[i]; ok = (rank[w] < rank[:, None]) & (d < .22); up = np.where(ok.any(1), w[np.arange(len(sk)), ok.argmax(1)], -1)
    kids = [[] for _ in sk]
    for j, u in enumerate(up):
        if u >= 0: kids[u].append(j)
    all_ = [None] * len(sk)
    for j in np.argsort(-rank): all_[j] = [j] + [x for q in kids[j] for x in (all_[q] or [])]
    reach = np.array([max(np.linalg.norm(sk[x][0] - sk[j][0][0], axis=1).max() for x in all_[j]) for j in range(len(sk))]); return up, all_, reach

def ends(sk, lo, hi, most=.02):
    """Separate branch ends between lo and hi metres long: (members, foot, reach)."""
    up, whole, reach = family(sk); out = []
    for j in range(len(sk)):
        if lo <= reach[j] <= hi and sk[j][1].max() < most and (up[j] < 0 or reach[up[j]] > hi or sk[up[j]][1].max() >= most): out.append((whole[j], sk[j][0][0], reach[j]))
    return out

def frame(sk, who):
    """Along the branch end, across its flat side, and out of it."""
    P = np.concatenate([sk[j][0] for j in who]); o = sk[who[0]][0][0]; q = P - o; x = q.mean(0); x /= np.linalg.norm(x) + 1e-9; q2 = q - np.outer(q @ x, x); w, v = np.linalg.eigh(q2.T @ q2); y = v[:, 2]; y = y if y[1] >= 0 else -y; return o, x, y, np.cross(x, y), P

def choose():
    """The eight best branch ends of all scans: score, tree, members, width."""
    best = []
    for n in ('hero', 'maple', 'ash', 'oak'):
        sk = trees.traced(n)[3]
        for who, foot, reach in ends(sk, *{'ash': (1.6, 5.5), 'oak': (1.6, 3.6)}.get(n, (1.8, 4.2)), .09):
            if len(who) < {'ash': 18, 'maple': 160}.get(n, 60): continue
            o, x, y, z, P = frame(sk, who); q = P - o; a, b, c = q @ x, q @ y, q @ z; wide = np.ptp(b) / reach; flat = c.std() / (b.std() + 1e-6); mid = abs(b.mean()) / reach; best.append((min(sum(sk[j][2] for j in who) / reach ** 1.0, 30) / 14 + 1.2 * min(wide, .9) - .5 * flat - 1.5 * mid, n, who, wide))
    best.sort(key=lambda q: -q[0]); pick_ = []
    for q in best:                                        # eight that differ: not two from the same bough
        if sum(p[1] == q[1] for p in pick_) < 3 and not any(p[1] == q[1] and set(p[2]) & set(q[2]) for p in pick_): pick_.append(q)
        if len(pick_) == COLS * ROWS: break
    print('ends', len(best), [(q[1], len(q[2]), round(q[3], 2)) for q in pick_]); return pick_

def solid():
    """The same eight ends as centre lines, one long, foot at the origin: x along, y across, z out."""
    f = OUT + 'ends.pkl'
    if not os.path.exists(f):
        out = []
        for _, n, who, _ in choose():
            sk = trees.traced(n)[3]; o, x, y, z, P = frame(sk, who); L = ((P - o) @ x).max(); e = []
            for j in who: c, r, LL = sk[j]; p = c - o; e.append((np.stack([p @ x, p @ y, p @ z], 1) / L, r / L, LL / L))
            e.sort(key=lambda q: -q[2] * q[1].max() ** .35); out.append(e)
        pickle.dump(out, open(f, 'wb'))
    return pickle.load(open(f, 'rb'))

def sheet():
    pick_ = choose(); fresh(); s = bpy.context.scene; rs = np.random.default_rng(4)
    def mat(n, c, near):
        m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); a = nt.nodes.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = near; a.samples = 6; a.inputs['Color'].default_value = (*c, 1); g = nt.nodes.new('ShaderNodeNewGeometry'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Normal'], sp.inputs[0]); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1; mr.inputs[3].default_value = .62; mr.inputs[4].default_value = 1.05; nt.links.new(sp.outputs[1], mr.inputs[0]); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(a.outputs['Color'], e.inputs[0]); nt.links.new(mr.outputs[0], e.inputs[1]); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); return m
    wood, rime = mat('wood', (.105, .072, .078), .02), mat('rime', (.80, .81, .86), .03)
    wides = []
    for i, (_, n, who, _) in enumerate(pick_):
        sk = trees.traced(n)[3]; o, x, y, z, P = frame(sk, who); q = P - o; L = (q @ x).max() * 1.03; W = np.percentile(abs(q @ y), 99.7) * 1.06; W = max(W, L * .36); wides.append(float(2 * W / L)); px = L / TILE; cx, cy = i % COLS, ROWS - 1 - i // COLS; W_, R_ = [], []
        for j in who:
            c, r, LL = sk[j]; p = c - o; p = np.stack([p @ x, p @ y, p @ z], 1); m = max(4, int(LL / (1.6 * px))); t = np.linspace(0, len(p) - 1, m); f = np.stack([np.interp(t, np.arange(len(p)), p[:, k]) for k in range(3)], 1); f += nd.gaussian_filter1d(rs.normal(size=f.shape), 3, axis=0) * 1.2 * px; rr = np.interp(t, np.arange(len(r)), np.minimum(np.maximum(r, .42 * px), 3.2 * px)); W_.append((f, rr, LL))
            g = np.clip(nd.gaussian_filter1d(rs.normal(size=m), 1.6) * 1.1 + nd.gaussian_filter1d(rs.normal(size=m), 7) * 2.0 + .62, 0, 1.5); tip = np.linspace(0, 1, m); lie = f + np.array([0, 1, .5]) * (rr * .7 + px * .35 * g)[:, None]; fr = np.where(g > .08, (.42 + .95 * g * (.55 + .45 * tip)) * px + rr * .35, .02 * px); R_.append((lie, fr, LL))
        for ms, m, sides in ((W_, wood, 5), (R_, rime, 6)):
            tb = trees.tubes([(a, b, c) for a, b, c in ms], [sides] * len(ms), .25 * px, 1, .0001, 1); q = tb['P']; ob = obj('t', np.stack([cx + .015 + q[:, 0] / L * .97, q[:, 2] * .4 / L, -(cy + .5 + q[:, 1] / W * .485)], 1).astype('f4'), None, tb['T']); ob.data.materials.append(m)
        if i in (2, 7):                                  # a few russet leaves that never fell
            from bpy import data as D_
            if 'last' not in D_.materials:
                m = D_.materials.new('last'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeTexImage'); t.image = D_.images.load(ROOT + '/assets/work/leaves/sheet.png'); v = nt.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = (.95, .72, .70); e = nt.nodes.new('ShaderNodeEmission'); k = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(t.outputs[0], v.inputs[0]); nt.links.new(v.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], k.inputs[0])
            tips = np.array([sk[j][0][-1] for j in who if sk[j][1].max() < .012]); tips = tips[rs.permutation(len(tips))[:16]] - o; c = np.stack([tips @ x, tips @ y, tips @ z + .1], 1); d = np.array([0, -1., 0]) + rs.normal(size=(len(c), 3)) * [.5, .2, .1]; d /= np.linalg.norm(d, axis=1, keepdims=True); f = np.array([0, 0, 1.]) + rs.normal(size=(len(c), 3)) * [.4, .1, 0]; f -= d * (f * d).sum(1, keepdims=True); f /= np.linalg.norm(f, axis=1, keepdims=True); lf = trees.leaves('oak', c, d, f, rs.uniform(13, 21, len(c)) * px, rs.uniform(0, .999, len(c)), 'mid', rs, np.zeros(3)); q = lf['P']; ob = obj('l', np.stack([cx + .015 + q[:, 0] / L * .97, q[:, 2] * .4 / L + .05, -(cy + .5 + q[:, 1] / W * .485)], 1).astype('f4'), lf['U'], lf['T']); ob.data.materials.append(D_.materials['last'])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = COLS; cam.location = (COLS / 2, ROWS / 2, 20); s.collection.objects.link(cam); s.camera = cam; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = COLS * TILE, ROWS * TILE; s.cycles.filter_width = 1.2; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'; s.view_settings.view_transform = 'Standard'; s.render.filepath = OUT + 'raw.png'; bpy.ops.render.render(write_still=True)
    im = np.asarray(Image.open(OUT + 'raw.png').convert('RGBA')).astype('f4'); a = im[..., 3]; ix = nd.distance_transform_edt(a < 100, return_distances=False, return_indices=True); c = im[..., :3][ix[0], ix[1]]; a = np.clip((a / 255) ** .8 * 255, 0, 255); Image.fromarray(np.dstack([c, a]).astype('u1'), 'RGBA').save(OUT + 'lace.png'); env = []                                                # how far the picture reaches above and below its middle, at 13 places along it
    for i in range(COLS * ROWS):
        t = a[(i // COLS) * TILE:(i // COLS + 1) * TILE, (i % COLS) * TILE:(i % COLS + 1) * TILE] > 60; c = np.arange(13) / 12 * TILE; row = []
        for q in c:
            m = t[:, max(0, int(q - TILE / 24) - 2):int(q + TILE / 24) + 3].any(1); y = np.flatnonzero(m); row.append([float(y.min() / TILE), float((y.max() + 1) / TILE)] if len(y) else [.49, .51])
        env.append(row)
    json.dump(dict(cols=COLS, rows=ROWS, kind=[q[1] for q in pick_], env=env, wide=wides), open(OUT + 'lace.json', 'w'))
    bg = Image.new('RGBA', (COLS * TILE, ROWS * TILE), (150, 138, 160, 255)); bg.alpha_composite(Image.open(OUT + 'lace.png')); bg.convert('RGB').save(OUT + 'check.png'); print('cover', (a > 128).mean())
if __name__ == '__main__': sheet()
