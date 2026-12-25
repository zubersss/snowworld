"""Two museum scans (CC0, Virtual Museums of Malopolska): the Zbruch idol, a stone pillar with a face on every side, and a raven.
Thinned to 4 detail levels, unwrapped afresh, colours and surface directions baked across. The raven's museum perch is cut away.
Run: python tools/blender/relics.py [idol|raven]   (bpy, numpy, scipy, pillow)"""
import sys, os, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
R = ROOT + '/assets/raw/relics/'; OUT = ROOT + '/assets/work/relics/'; os.makedirs(OUT, exist_ok=True); SHOW = '/tmp/claude-0/s/424807734066/scratchpad/shots/'

def pictures(f):
    """The scan's colour picture for every part, in the order load() returns the parts."""
    raw = open(f, 'rb').read(); jl = int.from_bytes(raw[12:16], 'little'); g = json.loads(raw[20:20 + jl]); b = raw[28 + jl:]; out = []
    for m in g['meshes']:
        for p in m['primitives']:
            t = g['materials'][p['material']]; t = (t.get('pbrMetallicRoughness') or {}).get('baseColorTexture') or t['extensions']['KHR_materials_pbrSpecularGlossiness']['diffuseTexture']; v = g['bufferViews'][g['images'][g['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); out.append(Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB'))
    return out
def perch(parts, pics):
    """Which triangles are the wooden perch: warm brown, joined up, below the bird."""
    P = np.concatenate([p[2] for p in parts]); n = np.cumsum([0] + [len(p[2]) for p in parts]); col = np.concatenate([np.asarray(im)[np.clip((p[3][:, 1] % 1 * im.height).astype(int), 0, im.height - 1), np.clip((p[3][:, 0] % 1 * im.width).astype(int), 0, im.width - 1)] for p, im in zip(parts, pics)]).astype('f4'); T = np.concatenate([p[4] + n[i] for i, p in enumerate(parts)])
    w = weld(P, T, 5e-4); m = w.max() + 1; warm = np.bincount(w, col[:, 0] - col[:, 2], m) / np.bincount(w, minlength=m); lum = np.bincount(w, col.mean(1), m) / np.bincount(w, minlength=m); q = np.stack([np.bincount(w, P[:, i], m) for i in range(3)], 1) / np.bincount(w, minlength=m)[:, None]; t = w[T]; e = np.concatenate([t[:, :2], t[:, 1:], t[:, ::2]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (m, m)).tocsr(); A = A + A.T; d = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    s = np.clip((warm - 14) / 22, -1, 1) + np.clip((lum - 62) / 60, -1, 1) * .5
    for _ in range(40): s = s * .3 + .7 * (A @ s) / d
    wood = (s[t].mean(1) >= 0) & (q[t].mean(1)[:, 1] < np.percentile(q[:, 1], 45)); c = connected_components(coo_matrix((np.ones(wood.sum() * 2), (np.r_[t[wood][:, 0], t[wood][:, 1]], np.r_[t[wood][:, 1], t[wood][:, 2]])), (m, m)), directed=False)[1]; big = np.bincount(c[t[wood][:, 0]]).argmax(); return q, t, wood & (c[t[:, 0]] == big)      # one joined piece: the branch
def prepare(name):
    parts = load(None, R + name + '.glb'); pics = pictures(R + name + '.glb')
    for i, (p, im) in enumerate(zip(parts, pics)): im.save(f'{OUT}{name}_{i}.jpg', quality=95)
    return parts, pics
def make(name, high, tris, size, px=1024):
    parts, pics = prepare(name); P = np.concatenate([p[2] for p in parts]); lo, hi = np.percentile(P, .02, 0), np.percentile(P, 99.98, 0); keep = None
    if name == 'raven': q, t, wood = perch(parts, pics); bird = ~wood; keep = bird; near_, _ = cKDTree(q[np.unique(t[wood])]).query(q[np.unique(t[bird])]); feet = q[np.unique(t[bird])][near_ < .012]; c = np.array([np.median(feet[:, 0]), np.percentile(feet[:, 1], 35), np.median(feet[:, 2])]); print('feet', c, len(feet)); k = 1.0
    else: k = high / (hi[1] - lo[1]); c = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    fresh(); s_ = bpy.context.scene; s_.render.engine = 'CYCLES'; s_.cycles.samples = 1; his = []; at = 0; AP, AT, n = [], [], 0
    for i, (_, _, p, u, t) in enumerate(parts):
        if keep is not None: t2 = t[keep[at:at + len(t)]]; at += len(t)
        else: t2 = t
        if not len(t2): continue
        g = ((p - c) * k).astype('f4'); o = obj(f'hi{i}', *pick(g, u, t2, np.ones(len(t2), bool))); m = bpy.data.materials.new(f'h{i}'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; x = nt.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(f'{OUT}{name}_{i}.jpg'); nt.links.new(x.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 1; o.data.materials.append(m); his.append(o); AP.append(g); AT.append(t2 + n); n += len(g)
    P, T = np.concatenate(AP), np.concatenate(AT); w = weld(P, T, 2e-3 if name == 'idol' else 1.2e-3); q = np.zeros((w.max() + 1, 3)); np.add.at(q, w, P); q /= np.bincount(w)[:, None]; tt = w[T]; tt = tt[(tt[:, 0] != tt[:, 1]) & (tt[:, 1] != tt[:, 2]) & (tt[:, 0] != tt[:, 2])]
    _, l = islands(q, tt); big = np.bincount(l[tt[:, 0]]); tt = tt[big[l[tt[:, 0]]] > 40]; base = reduce(obj('lo', *pick(q.astype('f4'), np.zeros((len(q), 2), 'f4'), tt, np.ones(len(tt), bool))), tris[0], 0)
    stages = [base]
    if name == 'raven':                                      # the simpler birds start from a closed skin, so they thin without tearing
        c = base.copy(); c.data = base.data.copy(); bpy.context.collection.objects.link(c); m = c.modifiers.new('s', 'SOLIDIFY'); m.thickness = .006; m = c.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0055; c.data = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get())); c.modifiers.clear(); stages.append(reduce(c, tris[1], 0))
    sheets = {'a': [], 'n': []}
    for b_ in stages:
        bpy.ops.object.select_all(action='DESELECT'); b_.select_set(True); bpy.context.view_layer.objects.active = b_; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15 if b_ is base else 1.35, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
        lm = bpy.data.materials.new('lo'); lm.use_nodes = True; node = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = node; b_.data.materials.clear(); b_.data.materials.append(lm)
        for o in his: o.select_set(True)
        bpy.context.view_layer.objects.active = b_; ray = dict(use_selected_to_active=True, cage_extrusion=.02, max_ray_distance=.05, margin=8)
        for kind, args in (('a', dict(type='DIFFUSE', pass_filter={'COLOR'})), ('n', dict(type='NORMAL'))):
            im = bpy.data.images.new(name + kind, px, px, is_data=kind == 'n'); node.image = im; bpy.ops.object.bake(**args, **ray); im.filepath_raw = f'{OUT}part.png'; im.file_format = 'PNG'; im.save(); sheets[kind].append(Image.open(f'{OUT}part.png').convert('RGB').copy())
    for kind, q_ in sheets.items(): im = Image.new('RGB', (px * len(q_), px)); [im.paste(a_, (px * i_, 0)) for i_, a_ in enumerate(q_)]; im.resize((px * len(q_), px * len(q_))).save(f'{OUT}{name}_{kind}.png')
    for o in his: bpy.data.objects.remove(o)
    A = [arrays(b_) for b_ in stages]; A = [(p, (u + [i_, 0]) / [len(A), 1], t) for i_, (p, u, t) in enumerate(A)]; A = [(p, u.astype('f4'), t) for p, u, t in A]; p, u, t = A[0]; out = {}
    for lod, budget in enumerate(tris):
        if lod and len(A) > 1: p, u, t = A[1]
        pp, uu, tt = arrays(reduce(obj('r', p, u, t), budget, 1e-5)) if lod > len(A) - 1 else (p, u, t)
        ao = np.clip(.5 + pp[:, 1] / .5, 0, 1) if name == 'idol' else np.clip(.6 + pp[:, 1] / .4, 0, 1); out[f'{name}_{lod}'] = dict(P=pp, N=normals(pp, tt), U=uu, T=tt, C=np.c_[ao, np.zeros(len(pp)), np.zeros(len(pp)), np.ones(len(pp))])
    if name == 'idol':                                       # a thousand winters have pushed it over a little
        c, k = math.cos(.075), math.sin(.075); M_ = np.array([[c, -k, 0], [k, c, 0], [0, 0, 1]], 'f4'); [v.update(P=v['P'] @ M_, N=v['N'] @ M_) for v in out.values()]
    print(name, [len(v['T']) for v in out.values()], 'size', np.ptp(p, 0).round(3)); return out
if __name__ == '__main__':
    out = {**make('idol', 2.75, (9000, 2800, 800, 200), None), **make('raven', None, (7000, 2400, 700, 160), None)}; write_glb(WORK + 'relics.glb', out); fresh(); obs = []
    for name, x in (('idol', 0), ('raven', 3)):
        m = material(name, diff=OUT + name + '_a.png')
        for l in (0, 1, 2): q = out[f'{name}_{l}']; o = obj(name, q['P'] * (1 if name == 'idol' else 3), q['U'], q['T']); o.data.materials.append(m); o.location.x = x + l * (1 if name == 'idol' else 2.2); obs.append(o)
    look(SHOW + 'relics.png', obs, azs=(20, 160), size=(1000, 480), samples=12, dist=1.3, el=6)
