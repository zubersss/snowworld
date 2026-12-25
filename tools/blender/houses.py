"""Museum scans of a thatched farmhouse and a shingled granary (CC0) -> hamlet houses with 4 detail levels and one picture sheet.
Run: python tools/blender/houses.py   (bpy, pillow)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from PIL import Image
H = ROOT + '/assets/raw/houses/'; OUT = ROOT + '/assets/work/houses/'; os.makedirs(OUT, exist_ok=True); fresh()
# picture sheet: 4 x 3 cells of 1024. The scans' own pictures, one per cell
CELL = dict(belki1=0, belki2=1, belka_side=2, belka_front=3, sciany=4, detale=5, detale2=6, strzecha=7, granary=8, podstawka=9); sheet = Image.new('RGB', (4096, 3072), (60, 52, 48))
for k, i in CELL.items():
    if i < 8: im = Image.open(f'{H}farmhouse/{i}.jpeg').convert('RGB')
    elif k == 'granary': im = Image.open(sorted(f for f in __import__('glob').glob(H + 'granary/*') if '/0.' in f)[0]).convert('RGB')
    else: continue
    sheet.paste(im.resize((1024, 1024), Image.LANCZOS), (i % 4 * 1024, i // 4 * 1024))
sheet.save(OUT + 'house_a.png')
def remap(U, k): i = CELL[k]; u = U - np.floor(U.min(0) + 1e-6) if (U.max(0) - U.min(0)).max() <= 1.001 else np.abs((U + 1) % 2 - 1); u = np.clip(u, .003, .997); return ((u + [i % 4, i // 4]) / [4, 3]).astype('f4')
def scan(name, length, drop=(), mat=None):
    ps = [(mt or mat, P, U, T) for _, mt, P, U, T in load(None, H + name + '.glb') if mt not in drop]; a = np.concatenate([p[1] for p in ps]); lo, hi = np.percentile(a, .05, 0), np.percentile(a, 99.95, 0); k = length / (hi[0] - lo[0]); c = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); return [((mat or m), ((P - c) * k).astype('f4'), U, T) for m, P, U, T in ps]
SHARE = {'strzecha': .5, 'sciany': .22}
def levels(name, ps, tris):
    total = sum(len(p[3]) for p in ps); out = {}
    for lod, budget in enumerate(tris):
        ms = []
        for m, P, U, T in ps:
            n = max(20, int(budget * len(T) / total)); p, u, t = arrays(reduce(obj('h', P, remap(U, m), T), n, 1e-4)); top = p[:, 1].max(); ms.append(dict(P=p, N=normals(p, t), U=u, T=t, C=np.c_[np.clip(.55 + .45 * np.minimum(p[:, 1] / 1.5, 1), 0, 1), np.full(len(p), float(m in ('strzecha',))), np.zeros(len(p)), np.ones(len(p))]))
        out[f'{name}{lod}'] = stack(ms)
    return out
def rebaked(name, ps, tris, cell):
    """The scan's picture is cut in thousands of scraps: thin the mesh, unwrap it afresh and bake the scan's colours across."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 4; m, P, U, T = ps[0][0], np.concatenate([p[1] for p in ps]), np.concatenate([p[2] for p in ps]), None
    off = np.cumsum([0] + [len(p[1]) for p in ps]); T = np.concatenate([p[3] + off[i] for i, p in enumerate(ps)]); hi = obj('hi', P, U, T); mat = bpy.data.materials.new('hi'); mat.use_nodes = True; nt = mat.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(sorted(f for f in __import__('glob').glob(H + name + '/0.*'))[0]); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(t.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0]); hi.data.materials.append(mat)
    w = weld(P, T, 2e-3); q = np.zeros((w.max() + 1, 3)); np.add.at(q, w, P); q /= np.bincount(w)[:, None]; tt = w[T]; tt = tt[(tt[:, 0] != tt[:, 1]) & (tt[:, 1] != tt[:, 2]) & (tt[:, 0] != tt[:, 2])]; lo = reduce(obj('lo', q.astype('f4'), None, tt), tris[0], 0)
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
    im = bpy.data.images.new('bake', 1024, 1024); lm = bpy.data.materials.new('lo'); lm.use_nodes = True; n = lm.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; lm.node_tree.nodes.active = n; lo.data.materials.append(lm); hi.select_set(True); bpy.context.view_layer.objects.active = lo
    bpy.ops.object.bake(type='EMIT', use_selected_to_active=True, cage_extrusion=.05, max_ray_distance=.15, margin=6); im.filepath_raw = OUT + name + '.png'; im.file_format = 'PNG'; im.save(); global sheet; sheet.paste(Image.open(OUT + name + '.png').convert('RGB'), (cell % 4 * 1024, cell // 4 * 1024)); sheet.save(OUT + 'house_a.png')
    p, u, t = arrays(lo); return levels(name, [(name, p, u, t)], tris)
out = {**levels('farmhouse', scan('farmhouse', 17.5, drop=('podstawka',)), (42000, 12000, 3200, 800)), **rebaked('granary', scan('granary', 4.6, mat='granary'), (9000, 3500, 1200, 350), CELL['granary'])}
write_glb(WORK + 'houses.glb', out); m = material('h', diff=OUT + 'house_a.png'); fresh_obs = []
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for i, (k, q) in enumerate(out.items()): o = obj(k, q['P'], q['U'], q['T']); o.data.materials.append(m); o.location = ((i % 4) * 22, -(i // 4) * 16, 0); fresh_obs.append(o)
look('/tmp/claude-0/s/424807734066/scratchpad/shots/houses.png', fresh_obs, azs=(20,), el=14, size=(1500, 640), samples=12, sun=(4, (1.0, 0, .7)), dist=1.5, threads=2)
