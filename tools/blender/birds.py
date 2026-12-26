"""Museum birds (CC0 scans) made to live: raven, barn owl, starling, corn bunting, dipper and rough-legged buzzard. Each is cut from its perch, closed, thinned to four
detail levels and given bones. The buzzard stands with open wings: its own wing and tail, photographed flat from above and from below, are every bird's wings in flight.
Run: python tools/blender/birds.py [name...|wings|legs|write]   (bpy, numpy, scipy, pillow)"""
import sys, os, io; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from PIL import Image, ImageFilter
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from mathutils.bvhtree import BVHTree
R = ROOT + '/assets/raw/beasts/'; OUT = ROOT + '/assets/work/beasts/'; os.makedirs(OUT, exist_ok=True); SHOW = os.environ.get('SHOW', OUT)
lean = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); ramp = lambda a, b, x: lean((x - a) / (b - a))

def pictures(f):
    raw = open(f, 'rb').read(); jl = int.from_bytes(raw[12:16], 'little'); g = json.loads(raw[20:20 + jl]); b = raw[28 + jl:]; out = []
    def visit(n):
        nd = g['nodes'][n]
        if 'mesh' in nd:
            for p in g['meshes'][nd['mesh']]['primitives']:
                t = g['materials'][p['material']]; t = (t.get('pbrMetallicRoughness') or {}).get('baseColorTexture') or t.get('emissiveTexture') or t['extensions']['KHR_materials_pbrSpecularGlossiness']['diffuseTexture']; v = g['bufferViews'][g['images'][g['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); out.append(Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB'))
        for c in nd.get('children', []): visit(c)
    for n in g['scenes'][g.get('scene', 0)]['nodes']: visit(n)
    return out
# Every bird: which way the scan faces (x, z), its scale, and where its feet will stand (x, y, z), all in the scan turned to face +z.
# Then its joints, from the ground up: neck, head, jaw, bill tip, tail root, tail tip, shoulder, tip of the folded wing, hip (left side; right mirrored about x = 0), length of the foot bone.
BIRDS = dict(
    raven=dict(face=(.50, .55), scale=1, stand=(.005, .268, -.055), neck=(0, .345, .125), head=(0, .425, .225), jaw=(.01, .398, .272), bill=(.02, .385, .365), tail=(.015, .105, -.17), tip=(.045, -.10, -.36), shoulder=(.085, .335, .085), fold=(.035, .04, -.445), hip=(.036, .115, .0), foot=.082, tris=(6400, 2200, 640, 150), voxel=.0036, layer=0, cell=(0, 0, 1)),
    owl=dict(face=(.24, .36), scale=1, stand=(.055, .245, -.085), neck=(0, .19, .075), head=(.01, .245, .11), jaw=None, bill=(.02, .23, .175), tail=(0, .09, -.075), tip=(-.005, .01, -.17), shoulder=(.052, .185, .06), fold=(.03, .0, -.215), hip=(.024, .075, .005), foot=.062, tris=(5200, 1800, 560, 130), voxel=.0026, layer=1, cell=(0, 0, 1)),
    buzzard=dict(face=(0, 1), scale=1, stand=(.02, .18, -.02), neck=(0, .24, .13), head=(.0, .255, .20), jaw=None, bill=(.0, .20, .265), tail=(0, .135, -.20), tip=(0, .03, -.50), shoulder=(.075, .245, .05), fold=None, hip=(.05, .05, -.0), foot=.08, tris=(4200, 1500, 480, 130), voxel=.0042, layer=2, cell=(0, 0, 1)),
    starling=dict(face=(-.02, -.20), scale=1, stand=(.0, .148, -.022), neck=(0, .118, .035), head=(0, .152, .06), jaw=(0, .152, .072), bill=(.002, .158, .112), tail=(0, .043, -.038), tip=(0, .004, -.083), shoulder=(.024, .108, .015), fold=(.012, .045, -.07), hip=(.011, .040, .0), foot=.030, tris=(3000, 1100, 340, 90), voxel=.0011, layer=4, cell=(0, 0, .5)),
    bunting=dict(face=(-.35, 1.6), scale=.068, stand=(-.045, -.008, -.316), neck=(0, .088, .022), head=(-.002, .108, .034), jaw=None, bill=(-.012, .106, .052), tail=(0, .028, -.022), tip=(0, -.022, -.066), shoulder=(.021, .082, .012), fold=(.012, .015, -.046), hip=(.011, .026, .0), foot=.022, tris=(2600, 1000, 320, 90), voxel=.0010, layer=4, cell=(.5, 0, .5)),
    dipper=dict(face=(0, 1), scale=1, stand=(.0, .0, -.012), neck=(0, .118, .035), head=(.008, .132, .055), jaw=(.006, .127, .075), bill=(-.004, .124, .102), tail=(-.004, .088, -.075), tip=(-.004, .098, -.125), shoulder=(.030, .110, .025), fold=(.014, .092, -.085), hip=(.014, .036, -.002), foot=.031, tris=(3000, 1100, 340, 90), voxel=.0011, layer=4, cell=(0, .5, .5)))
BONES = ['body', 'neck', 'head', 'jaw', 'tail', 'fold_l', 'fold_r', 'shank_l', 'foot_l', 'shank_r', 'foot_r']; IX = {n: i for i, n in enumerate(BONES)}

def seg(p, a, b):
    """distance to a line piece, and how far along it"""
    a, b = np.array(a, float), np.array(b, float); t = ((p - a) @ (b - a)) / ((b - a) @ (b - a)); return np.linalg.norm(p - a - np.clip(t, 0, 1)[:, None] * (b - a), axis=1), t
def turned(k, P):
    d = BIRDS[k]; f = unit(np.array(d['face'], float)); M = np.array([[f[1], 0, -f[0]], [0, 1, 0], [f[0], 0, f[1]]]); return (P @ M.T) * d['scale'] - np.array(d['stand'])
def alive(k, q, C):
    """Which places belong to the bird and not to its perch. q: places as standing in the game, C: colours 0..255."""
    x, y, z = q.T; s = np.array(BIRDS[k]['stand']); X, Y, Z = (q + s).T
    if k == 'raven': return ~((Y < .345) & (Z > -.155)) & ~((Y < .30) & (Z > -.205)) & ~((Y < .36) & (Z > .02))
    if k == 'dipper': return y > .0345
    if k == 'starling': return ~((Y < .178) & (z > -.036)) & (Y > .10)
    if k == 'bunting': return ~((Y < .013) & (Z > -.337)) & ~((Y < .004) & (Z > -.343)) & (Y > -.04)
    if k == 'buzzard': return ((X > -.092) & (X < .128) | (Z > .14)) & (Y > .135) & (Y > .135 + .35 * np.clip(Z - .02, 0, 1)) | ((Z < -.24) & (X > -.12) & (X < .16) & (Y > .15))
    if k == 'owl':
        ok = Y > .22
        for a, b, r in [((-.04, .08, 0), (.05, .2, -.045), .03), ((.05, .2, -.045), (.1, .26, -.075), .032), ((.1, .26, -.075), (.15, .31, -.105), .034), ((.15, .31, -.105), (.22, .345, -.15), .04), ((.22, .345, -.15), (.33, .41, -.21), .05), ((.21, .34, -.14), (.24, .46, -.20), .035)]: ok &= seg(q + s, a, b)[0] > r
        return ok & ~((Y < .292) & (Z > -.16) & (Z < .05)) & (X < .165) & ~((X > .135) & (Y < .37))
def solid(name, P, T, voxel, tris, fill=True):
    """One closed skin over whatever is there, then as few triangles as asked."""
    w = weld(P, T, voxel * .25); q = np.zeros((w.max() + 1, 3)); np.add.at(q, w, P); q /= np.bincount(w)[:, None]; t = w[T]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; _, l = islands(q, t); n = np.bincount(l[t[:, 0]]); t = t[n[l[t[:, 0]]] > n.max() * .02]; o = obj(name, *pick(q.astype('f4'), np.zeros((len(q), 2), 'f4'), t, np.ones(len(t), bool)))
    if fill:
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.mesh.select_mode(type='EDGE'); bpy.ops.mesh.select_non_manifold(extend=False, use_wire=False, use_multi_face=False, use_non_contiguous=False, use_verts=False); bpy.ops.mesh.fill_holes(sides=0) if False else bpy.ops.mesh.edge_face_add() if False else bpy.ops.mesh.fill(); bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.adaptivity = 0; o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 2; o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear()
    p, u, t = arrays(o); _, l = islands(p, t); n = np.bincount(l[t[:, 0]]); p, u, t = pick(p, u, t, n[l[t[:, 0]]] == n.max()) if name != 'legs' else (p, u, t); bpy.data.objects.remove(o); return reduce(obj(name, p, None, t), tris, 0)
def unwrap(o, margin, angle=1.2):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=angle, island_margin=margin); bpy.ops.object.mode_set(mode='OBJECT')
def baked(o, his, name, px, cage, far):
    """The scan's colours and finest shape laid onto the thin mesh."""
    s_ = bpy.context.scene; s_.render.engine = 'CYCLES'; s_.cycles.device = 'CPU'; s_.cycles.samples = 1; lm = bpy.data.materials.new('lo'); lm.use_nodes = True; node = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = node; o.data.materials.clear(); o.data.materials.append(lm); bpy.ops.object.select_all(action='DESELECT')
    for h in his: h.select_set(True)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    for kind, args in (('a', dict(type='DIFFUSE', pass_filter={'COLOR'})), ('n', dict(type='NORMAL'))):
        im = bpy.data.images.new(name + kind, px, px, is_data=kind == 'n'); node.image = im; bpy.ops.object.bake(**args, use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=far, margin=10); im.filepath_raw = f'{OUT}{name}_{kind}.png'; im.file_format = 'PNG'; im.save(); filled(im.filepath_raw, kind == 'n', 150 if name == 'buzzard' else 36)
def filled(f, normal=False, dark=36):
    """Places the scan never saw take the colour of what lies round them."""
    a = np.asarray(Image.open(f).convert('RGB')).astype('f4'); w = ((a[..., 2] > 145) if normal else a.sum(2) > dark).astype('f4'); lv = [(a * w[..., None], w)]
    while len(lv[-1][1]) > 2: c, m = lv[-1]; h = len(m) // 2; lv.append((c.reshape(h, 2, h, 2, 3).sum((1, 3)), m.reshape(h, 2, h, 2).sum((1, 3))))
    c, m = lv[-1]; o = c / np.maximum(m, 1e-3)[..., None]
    for c, m in lv[-2::-1]: n = len(m); up = np.asarray(Image.fromarray(np.clip(o, 0, 255).astype('u1')).resize((n, n), Image.BILINEAR)).astype('f4'); k = np.clip(m, 0, 1)[..., None]; o = c / np.maximum(m, 1e-3)[..., None] * k + up * (1 - k)
    if normal: o = np.where((w > 0)[..., None], o, [128, 128, 255])
    Image.fromarray(np.clip(o, 0, 255).astype('u1')).save(f)
def hang(k, parts, pics, keep):
    his = []
    for i, (p, u, t) in enumerate(parts):
        t2 = t[keep(p)[t].all(1)]
        if not len(t2): continue
        o = obj(f'hi{i}', *pick(p.astype('f4'), u, t2, np.ones(len(t2), bool))); pics[i].save(f'{OUT}src_{k}_{i}.jpg', quality=97); m = bpy.data.materials.new(f'h{i}'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; x = nt.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(f'{OUT}src_{k}_{i}.jpg'); nt.links.new(x.outputs[0], b.inputs['Base Color']); o.data.materials.append(m); his.append(o)
    return his
def shade(P, T, N, reach, rays=56):
    """How open each place is to the sky around it (0 deep in a fold, 1 free)."""
    t = BVHTree.FromPolygons(P.tolist(), T.tolist()); r = np.random.default_rng(3); d = unit(r.normal(size=(rays, 3))); o = np.empty(len(P))
    for i in range(len(P)): n = mathutils.Vector(N[i]); c = mathutils.Vector(P[i]) + n * reach * .02; h = [t.ray_cast(c, mathutils.Vector(v if v @ N[i] > 0 else -v), reach)[0] is None for v in d]; o[i] = np.mean(h)
    return o
def weights(k, P):
    d = BIRDS[k]; w = np.zeros((len(P), len(BONES))); J = {n: np.array(d[n], float) for n in ('neck', 'head', 'bill', 'tail', 'tip', 'shoulder')}
    a = J['head'] - J['neck']; t = ((P - J['neck']) @ a) / (a @ a); head = ramp(.42, 1.0, t); neck = ramp(-.45, .55, t) * (1 - head)
    # in front of the head's middle everything is head: throat feathers must not tear off the bill
    fwd = ramp(.0, .35, ((P - J['head']) @ unit(J['bill'] - J['head'])) / np.linalg.norm(J['bill'] - J['head'])); neck, head = neck * (1 - fwd * head), head
    dt, tt = seg(P, J['tail'], J['tip']); tail = ramp(-.10, .30, tt); fold = np.zeros((2, len(P)))
    if d['fold']:
        for i, sg in enumerate((1, -1)):
            m = np.array([sg, 1, 1]); df, tf = seg(P, J['shoulder'] * m, np.array(d['fold']) * m); near = ramp(1.25, .75, df / np.maximum(dt, 1e-4)); side = ramp(.1, .55, P[:, 0] * sg / (abs(J['shoulder'][0]) * np.clip(1.05 - tf * .75, .25, 1))); fold[i] = ramp(.22, .72, tf) * np.maximum(near * ramp(.45, .85, tf), side * (1 - ramp(.6, .95, tf))) * (P[:, 0] * sg > -.004)
    f = fold.sum(0); fold /= np.maximum(f, 1)[None]; f = np.minimum(f, 1); w[:, 5], w[:, 6] = fold; w[:, 4] = tail * (1 - f); rest = 1 - f - w[:, 4]; w[:, 1], w[:, 2] = neck * rest, head * rest
    if d['jaw']:
        j = np.array(d['jaw']); b = J['bill'] - j; l = np.linalg.norm(b); u = b / l; al = ((P - j) @ u) / l; up = unit(np.array([0, 1, 0]) - u * u[1]); hi_ = (P - j) @ up; side_ = P[:, 0] - j[0] - u[0] * al * l; jaw = ramp(-.02, .12, al) * ramp(.03 * l, -.02 * l, hi_ - np.interp(al, [0, .5, 1], d.get('mouth', [0, .0, -.01])) ) * (np.abs(side_) < .5 * l); w[:, 3] = jaw * w[:, 2]; w[:, 2] -= w[:, 3]
    w[:, 0] = np.clip(1 - w[:, 1:].sum(1), 0, 1); return w / w.sum(1, keepdims=True)
def bird(k):
    d = BIRDS[k]; fresh(); parts = load(None, R + k + '.glb'); pics = pictures(R + k + '.glb'); px = np.asarray; turn = [(turned(k, p[2]), p[3], p[4]) for p in parts]; his = hang(k, turn, pics, lambda p: alive(k, p, None)); P = np.concatenate([p for p, _, _ in turn]); n = np.cumsum([0] + [len(p) for p, _, _ in turn]); T = np.concatenate([t + n[i] for i, (_, _, t) in enumerate(turn)]); T = T[alive(k, P, None)[T].all(1)]; P, _, T = pick(P, np.zeros((len(P), 2)), T, np.ones(len(T), bool))
    o = solid(k, P, T, d['voxel'], d['tris'][0]); unwrap(o, .006); baked(o, his, k, 1024, d['voxel'] * 5, d['voxel'] * 14); p, u, t = arrays(o); out = {}
    for l, budget in enumerate(d['tris']):
        a = (p, u, t) if l == 0 else arrays(reduce(obj('r', p, u, t), budget, 1e-6)); N = normals(a[0], a[2]); out[f'{l}'] = dict(P=a[0], U=a[1], T=a[2], N=N, W=weights(k, a[0]).astype('f4'), A=shade(a[0], a[2], N, d['voxel'] * 22))
    np.savez(f'{OUT}{k}.npz', **{f'{l}_{q}': v for l, m in out.items() for q, v in m.items()}); print(k, [len(m['T']) for m in out.values()], p.min(0).round(3), p.max(0).round(3), 'free edges closed')
def legs():
    """The dipper stands free, so its feet are whole. All the birds walk on them, each at its own size and colour. One leg: ankle at the origin's height .031, toes forward."""
    fresh(); k = 'dipper'; parts = load(None, R + k + '.glb'); pics = pictures(R + k + '.glb'); keep = lambda p: (p[:, 1] < .0405) & (p[:, 0] < .0065 - .012 + .0) if False else (p[:, 1] < .040) & (p[:, 0] > .001) & ~((p[:, 1] > .030) & (np.hypot(p[:, 0] - .013, p[:, 2] + .012) > .0062)); turn = [(turned(k, p[2]), p[3], p[4]) for p in parts]; his = hang('legs', turn, pics, keep); P = np.concatenate([p for p, _, _ in turn]); n = np.cumsum([0] + [len(p) for p, _, _ in turn]); T = np.concatenate([t + n[i] for i, (_, _, t) in enumerate(turn)]); T = T[keep(P)[T].all(1)]; P, _, T = pick(P, np.zeros((len(P), 2)), T, np.ones(len(T), bool)); print('leg points', P.min(0).round(4), P.max(0).round(4), len(T))
    w = weld(P, T, 6e-5); q = np.zeros((w.max() + 1, 3)); np.add.at(q, w, P); q /= np.bincount(w)[:, None]; t = w[T]; _, l = islands(q, t); n = np.bincount(l[t[:, 0]]); P, _, T = pick(q.astype('f4'), np.zeros((len(q), 2)), t, n[l[t[:, 0]]] == n.max()); o = reduce(obj('legs', P, None, T), 620, 6e-5); unwrap(o, .01, 1.4); baked(o, his, 'legs', 512, .0009, .003); p, u, t = arrays(o); out = {}
    for l, budget in enumerate((620, 240, 90, 26)): a = (p, u, t) if l == 0 else arrays(reduce(obj('r', p, u, t), budget, 1e-6)); out[l] = dict(P=a[0], U=a[1], T=a[2], N=normals(a[0], a[2]))
    top = p[p[:, 1] > p[:, 1].max() - .003].mean(0); print('ankle', top)
    np.savez(f'{OUT}legs.npz', **{f'{l}_{q}': v for l, m in out.items() for q, v in m.items()}); print('legs', [len(m['T']) for m in out.values()])
def wings():
    """The buzzard's right wing and its tail, seen straight on from both sides: colour, cover and relief. Kept with the places of shoulder, wrist and tip in the picture."""
    fresh(); parts = load(None, R + 'buzzard.glb'); pics = pictures(R + 'buzzard.glb'); A = np.concatenate([p[2] for p in parts]); info = {}
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 8; s.view_settings.view_transform = 'Raw'; s.render.film_transparent = True; s.cycles.use_denoising = False; C = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(C); s.camera = C; C.data.type = 'ORTHO'; C.data.clip_end = 50
    for name, keep, up, px in (('wing', lambda p: (p[:, 0] < -.088) & ((p[:, 1] > .24) | (p[:, 0] < -.2) | (p[:, 2] < -.17)), (0, 1, 0), (1024, 512)), ('tail', lambda p: (p[:, 2] < -.255) & (p[:, 0] > -.135) & (p[:, 0] < .2) & (p[:, 1] > .17), (0, 1, 0), (512, 512))):
        for o in list(bpy.data.objects):
            if o.type == 'MESH': bpy.data.objects.remove(o)
        q = A[keep(A)]; far = q[q[:, 0] < -.16] if name == 'wing' else q; c = far.mean(0); w, E = np.linalg.eigh(np.cov((far - c).T)); n = E[:, 0] * np.sign(E[1, 0]); back = E[:, 2] * -np.sign(E[2, 2])      # n up, back towards the tail
        if name == 'tail': back = unit(np.array([.06, -.35, -1.])); back = unit(back - n * (back @ n))
        side = np.cross(n, back); his = []; u, v = q @ back, q @ side; mid = np.array([(u.max() + u.min()) / 2, (v.max() + v.min()) / 2]); wide = np.ptp(u) * 1.03; print(name, 'normal', n.round(2), 'back', back.round(2), 'side', side.round(2), 'size', np.ptp(u).round(3), np.ptp(v).round(3))
        for i, (_, _, p, uv, t) in enumerate(parts):
            t2 = t[keep(p)[t].all(1)]
            if not len(t2): continue
            P, U, T = pick(p, uv, t2, np.ones(len(t2), bool)); pics[i].save(f'{OUT}src_buzzard_{i}.jpg', quality=97); his.append((obj(f'w{i}', P, U, T), i))
        for kind in 'an':
            for o, i in his:
                m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs[0]); o.data.materials.clear(); o.data.materials.append(m)
                if kind == 'a': x = nt.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(f'{OUT}src_buzzard_{i}.jpg', check_existing=True); x.image.colorspace_settings.name = 'Non-Color'; nt.links.new(x.outputs[0], em.inputs[0])
                else:
                    g = nt.nodes.new('ShaderNodeNewGeometry'); t = nt.nodes.new('ShaderNodeVectorTransform'); t.vector_type = 'NORMAL'; t.convert_from = 'WORLD'; t.convert_to = 'CAMERA'; nt.links.new(g.outputs['Normal'], t.inputs[0]); a = nt.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, .5, -.5); a.inputs[2].default_value = (.5, .5, .5); nt.links.new(t.outputs[0], a.inputs[0]); nt.links.new(a.outputs[0], em.inputs[0])
            for face, sg in (('top', 1), ('under', -1)):
                # both pictures run the same way: tail end to the right, wing tip up in the first and still up in the second (seen through, as it were)
                B = lambda v: mathutils.Vector((v[0], -v[2], v[1])); x, z = B(back), B(n * sg); y = z.cross(x); M = mathutils.Matrix((x, y, z)).transposed().to_4x4(); M.translation = B(back * mid[0] + side * mid[1] + n * (c @ n)) + z * 2; C.matrix_world = M; C.data.ortho_scale = wide; s.render.resolution_x, s.render.resolution_y = px; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = f'{OUT}{name}_{face}_{kind}.png'; bpy.ops.render.render(write_still=True)
        info[name] = dict(wide=wide, high=wide * px[1] / px[0])
    json.dump(info, open(OUT + 'wings.json', 'w')); print(info)
ANKLE = np.array([.0092, .0305, -.0205])                    # where the scanned foot was cut
WB = ['arm_l', 'mid_l', 'hand_l', 'arm_r', 'mid_r', 'hand_r', 'fan']; ALL = BONES + WB
WING = dict(shoulder=(80, 398), wrist=(62, 172), mid=(74, 285)); FAN = (58, 246)          # places in the pictures
def sheets():
    """All colours and shapes on eight sheets of 1024: raven, owl, buzzard, wings, small birds and feet, tails, dark wings."""
    from scipy.ndimage import label, gaussian_filter
    A = [np.zeros((1024, 1024, 4), 'f4') for _ in range(7)]; N = [np.full((1024, 1024, 3), (128, 128, 255), 'f4') for _ in range(7)]
    def put(layer, cell, name):
        n = int(1024 * cell[2]); x, y = int(cell[0] * 1024), int(cell[1] * 1024); A[layer][y:y + n, x:x + n, :3] = np.asarray(Image.open(f'{OUT}{name}_a.png').convert('RGB').resize((n, n), Image.LANCZOS)); A[layer][y:y + n, x:x + n, 3] = 255; N[layer][y:y + n, x:x + n] = np.asarray(Image.open(f'{OUT}{name}_n.png').convert('RGB').resize((n, n), Image.LANCZOS))
    for k, d in BIRDS.items(): put(d['layer'], d['cell'], k)
    put(4, (.5, .5, .5), 'legs')
    yy, xx = np.mgrid[0:512, 0:1024]
    def photo(name, face, cut):
        a = np.asarray(Image.open(f'{OUT}{name}_{face}_a.png').convert('RGBA')).astype('f4'); n = np.asarray(Image.open(f'{OUT}{name}_{face}_n.png').convert('RGB')).astype('f4'); m = a[..., 3] / 255; h, w = m.shape; y, x = np.mgrid[0:h, 0:w]; m = m * cut(x, y if face == 'top' else h - 1 - y); l, c = label(m > .4); big = np.bincount(l[l > 0]).argmax(); m = m * (l == big)
        col = a[..., :3]; k = m > .85; g = [gaussian_filter(col[..., i] * k, 5) for i in range(3)]; b = gaussian_filter(k.astype('f4'), 5); wide = [gaussian_filter(col[..., i] * k, 40) / np.maximum(gaussian_filter(k.astype('f4'), 40), 1e-4) for i in range(3)]; out = np.stack([np.where(k, col[..., i], np.where(b > .01, g[i] / np.maximum(b, 1e-4), wide[i])) for i in range(3)], -1)      # colour runs on past the edge, so small pictures of it stay clean
        v = n / 127.5 - 1; v = np.where(k[..., None], v, 0); f = gaussian_filter(k.astype('f4'), 16); low = np.stack([gaussian_filter(v[..., i], 16) / np.maximum(f, 1e-3) for i in range(2)], -1); d = np.where(k[..., None], v[..., :2] - low, 0) * 1.25; q = np.dstack([d, np.sqrt(np.clip(1 - (d ** 2).sum(-1), .1, 1))]); return out, m * 255, (q * .5 + .5) * 255
    wing = lambda x, y: y < 406 + (x - 68) * .10; tail = lambda x, y: ~((x < 128) & (y < 128)) & (x > 12)
    for i, face in enumerate(('top', 'under')):
        c, m, n = photo('wing', face, wing); y = i * 512; A[3][y:y + 512, :, :3], A[3][y:y + 512, :, 3], N[3][y:y + 512] = c, m, n
        lum = c.mean(-1); ink = lum / np.maximum(gaussian_filter(lum, 26), 1); ink = np.clip(ink, .55, 1.6) ** 1.15; A[6][y:y + 512, :, :3], A[6][y:y + 512, :, 3], N[6][y:y + 512] = ink[..., None] * np.array([64, 62, 70]), m, n
        c, m, n = photo('tail', face, tail); x = i * 512; A[5][:512, x:x + 512, :3], A[5][:512, x:x + 512, 3], N[5][:512, x:x + 512] = c, m, n; lum = c.mean(-1); ink = np.clip(lum / np.maximum(gaussian_filter(lum, 26), 1), .55, 1.6) ** 1.15; A[5][512:, x:x + 512, :3], A[5][512:, x:x + 512, 3], N[5][512:, x:x + 512] = ink[..., None] * np.array([64, 62, 70]), m, n
    for i, (a, n) in enumerate(zip(A, N)): Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(f'{OUT}sheet{i}_a.png'); Image.fromarray(np.clip(n, 0, 255).astype('u1')).save(f'{OUT}sheet{i}_n.png')
def sail(cells, m, alpha, at, ctr, fan=False):
    """A thin sheet of cells over the picture, empty ones left out. at: place in the picture -> metres (out, up, ahead) from the joint."""
    nx, ny = cells; h, w = alpha.shape; gx, gy = np.linspace(0, w - 1, nx + 1), np.linspace(0, h - 1, ny + 1); X, Y = np.meshgrid(gx, gy); T = []
    for j in range(ny):
        for i in range(nx):
            if (alpha[int(gy[j]):int(gy[j + 1]) + 1, int(gx[i]):int(gx[i + 1]) + 1] > 100).mean() > .004: a = j * (nx + 1) + i; b = a + nx + 1; T += [[a, a + 1, b], [a + 1, b + 1, b]]
    T = np.array(T); used, inv = np.unique(T, return_inverse=True); return X.ravel()[used], Y.ravel()[used], inv.reshape(-1, 3)
def write():
    """Everything the game loads: meshes, bones, and what each bird measures."""
    sheets(); info = json.load(open(OUT + 'wings.json')); blob = bytearray(); parts = {}; kinds = {}
    def add(key, a):
        while len(blob) % 4: blob.append(0)
        parts[key] = [len(blob), int(a.size), a.dtype.name]; blob.extend(a.tobytes())
    def mesh(key, P, N, A, U, L, W, T):
        i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w = w / w.sum(1, keepdims=True); add(key + '_pos', P.astype('<f4')); add(key + '_nor', np.c_[np.round(np.clip(N, -1, 1) * 127), np.round(np.clip(A, 0, 1) * 127)].astype('i1')); add(key + '_uvl', np.c_[U, L].astype('<f4')); add(key + '_bones', i.astype('u1')); add(key + '_weights', np.round(w * 255).astype('u1')); add(key + '_tri', T.astype('<u2').ravel()); return len(T)
    leg = np.load(OUT + 'legs.npz')
    for k, d in BIRDS.items():
        z = np.load(f'{OUT}{k}.npz'); n = []; hip = np.array(d['hip'], float); s = d['foot'] / ANKLE[1]; an = np.array([hip[0] * 1.05, d['foot'], hip[2] - d['foot'] * .25]); thick = 1.45 if k in ('raven', 'owl', 'buzzard') else 1.1
        for l in range(4):
            P, W = z[f'{l}_P'], np.c_[z[f'{l}_W'], np.zeros((len(z[f'{l}_P']), len(WB)))]; U = z[f'{l}_U'] * d['cell'][2] + np.array(d['cell'][:2]); Q = [(P, z[f'{l}_N'], z[f'{l}_A'], U, np.c_[np.full(len(P), d['layer']), np.ones(len(P))], W, z[f'{l}_T'])]
            for side, sg in ((8, 1), (10, -1)):          # the shin inside the feathers follows the leg
                h = hip * [sg, 1, 1]; a = an * [sg, 1, 1]; dist, t = seg(P, h, a); m = ramp(d['foot'] * .55, d['foot'] * .22, dist) * ramp(-.1, .55, t); W[:, side - 1] = m; W[:, :side - 1] *= (1 - m)[:, None]
                if k == 'buzzard' or (k != 'raven' and l == 3): continue
                p = leg[f'{l}_P'] - ANKLE; p = p * s; up = np.clip(p[:, 1] / d['foot'] + 1, 0, 1)[:, None]; p[:, [0, 2]] *= 1 + (thick - 1) * ramp(.0, .25, up); p = p * [sg, 1, 1] + a; nn = leg[f'{l}_N'] * [sg, 1, 1]; w = np.zeros((len(p), len(ALL))); w[:, side] = 1; t_ = leg[f'{l}_T']; Q.append((p, nn, np.full(len(p), .8), leg[f'{l}_U'] * .5 + .5, np.c_[np.full(len(p), 4.), np.full(len(p), dict(raven=.22, starling=.8, dipper=.9, owl=1.35, bunting=1.5).get(k, 1))], w, t_ if sg > 0 else t_[:, ::-1]))
            off = np.cumsum([0] + [len(q[0]) for q in Q]); n.append(mesh(f'{k}_{l}', *[np.concatenate([q[i] for q in Q]) for i in range(6)], np.concatenate([q[6] + off[i] for i, q in enumerate(Q)])))
        kinds[k] = dict(tris=n, pitch=float(math.atan2(d['neck'][1] - d['tail'][1], d['neck'][2] - d['tail'][2])), ankle=an.tolist(), size=float(np.linalg.norm(np.array(d['bill']) - d['tip'])), **{q: d[q] for q in ('neck', 'head', 'jaw', 'bill', 'tail', 'tip', 'shoulder', 'fold', 'hip', 'foot')})
    # open wings: x outward, y up, z ahead, in metres from the shoulder; the feathers of the hand turn about the wrist, those between half as far
    m = info['wing']['wide'] / 1024; mt = info['tail']['wide'] / 512; al = np.asarray(Image.open(OUT + 'sheet3_a.png'))[:512, :, 3]; at_ = np.asarray(Image.open(OUT + 'sheet5_a.png'))[:512, :512, 3]; sh = np.array(WING['shoulder'], float); un = []
    for l, (cw, ct) in enumerate((((13, 9), (5, 4)), ((6, 4), (3, 2)))):
        Q = []; X, Y, T = sail(cw, m, al, None, None); o, b = (sh[1] - Y) * m, (X - sh[0]) * m; along = np.clip(X / 560, 0, 1); y = .030 * np.sin(np.pi * np.clip(along * 1.1 + .08, 0, 1)) * (1 - .5 * np.clip((230 - Y) / 230, 0, 1)); hand = ramp(300, 205, Y); arm = ramp(275, 385, Y); mid = np.clip(1 - hand - arm, 0, 1)
        for sg, first in ((1, 0), (-1, 3)): w = np.zeros((len(X), len(ALL))); w[:, 11 + first], w[:, 12 + first], w[:, 13 + first] = arm, mid, hand; P = np.c_[o * sg, y, -b]; N = np.tile([0, 1, 0], (len(X), 1)); Q.append((P, N, np.ones(len(X)), np.c_[(X + .5) / 1024, (Y + .5) / 1024], np.c_[np.full(len(X), 3.), np.ones(len(X))], w, T))
        X, Y, T = sail(ct, mt, at_, None, None); w = np.zeros((len(X), len(ALL))); w[:, 17] = 1; Q.append((np.c_[(Y - FAN[1]) * mt, .008 * np.cos((Y - FAN[1]) / 200) - .008, -(X - FAN[0]) * mt], np.tile([0, 1, 0], (len(X), 1)), np.ones(len(X)), np.c_[(X + .5) / 1024, (Y + .5) / 1024], np.c_[np.full(len(X), 5.), np.ones(len(X))], w, T)); off = np.cumsum([0] + [len(q[0]) for q in Q]); un.append(mesh(f'wings_{l}', *[np.concatenate([q[i] for q in Q]) for i in range(6)], np.concatenate([q[6] + off[i] for i, q in enumerate(Q)])))
    j = lambda p: [float((sh[1] - p[1]) * m), 0, float(-(p[0] - sh[0]) * m)]; json.dump(dict(bones=ALL, parts=parts, kinds=kinds, wings=dict(tris=un, wrist=j(WING['wrist']), mid=j(WING['mid']), long=float(sh[1] * m), fan=float((512 - FAN[0]) * mt))), open(OUT + 'birds.json', 'w')); open(OUT + 'birds.bin', 'wb').write(blob); print('birds.bin', len(blob) // 1024, 'KB', {k: v['tris'] for k, v in kinds.items()}, 'wings', un)
if __name__ == '__main__':
    for k in sys.argv[1:] or [*BIRDS, 'legs', 'wings', 'write']: dict(legs=legs, wings=wings, write=write).get(k, lambda: bird(k))()
