"""Turns Poly Haven scans into game models: 4 detail levels each, in Blender.
Run: python tools/blender/models.py boulder|tree|grass   (bpy, numpy, scipy)"""
import bpy, json, os, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW, WORK = ROOT + '/assets/raw/models/', ROOT + '/assets/work/models/'
os.makedirs(WORK, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(11)

def load(name):
    """Reads a scan's glTF primitives as arrays (position, uv, triangles)."""
    d = f'{RAW}{name}/'; g = json.load(open(d + name + '.gltf')); b = np.memmap(d + g['buffers'][0]['uri'], mode='r')
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]
        return np.frombuffer(b[o:o + a['count'] * c * np.dtype(t).itemsize].tobytes(), t).reshape(-1, c)
    out = []
    for m in g['meshes']:
        for p in m['primitives']:
            out.append((m['name'], acc(p['attributes']['POSITION']), acc(p['attributes']['TEXCOORD_0']), acc(p['indices']).reshape(-1, 3).astype('i4')))
    return out

def islands(P, T):
    e = np.concatenate([T[:, :2], T[:, 1:]])
    return connected_components(coo_matrix((np.ones(len(e), 'i1'), (e[:, 0], e[:, 1])), shape=(len(P),) * 2), directed=False)

def pick(P, U, T, keep):
    T = T[keep]; used, inv = np.unique(T, return_inverse=True); return P[used], U[used], inv.reshape(-1, 3)

def obj(name, P, U, T, normals=None):
    """glTF arrays (Y up) -> Blender mesh object (Z up)."""
    me = bpy.data.meshes.new(name); co = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype('f4')
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel())
    me.loops.add(T.size); me.loops.foreach_set('vertex_index', T.ravel().astype('i4'))
    me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, dtype='i4'))
    uv = me.uv_layers.new(name='UVMap'); q = U[T.ravel()].copy(); q[:, 1] = 1 - q[:, 1]; uv.data.foreach_set('uv', q.astype('f4').ravel())
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    if normals is not None:
        nn = np.stack([normals[:, 0], -normals[:, 2], normals[:, 1]], 1); me.normals_split_custom_set_from_vertices(nn.tolist())
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def reduce(ob, tris, weld=True):
    if weld: w = ob.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / max(1, len(ob.data.polygons)))
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me; return ob

def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; return obs[0]

def cards(P, U, T, count, grow):
    """Each scanned frond is a bent strip of ~21 triangles. Fit a flat 2-triangle card to a random share of them."""
    n, l = islands(P, T); order = np.argsort(l, kind='stable'); start = np.searchsorted(l[order], np.arange(n + 1))
    c = (P.min(0) + P.max(0)) / 2 - [0, 2.5, 0]; vp, vu, vt, vn = [], [], [], []
    for i in rng.choice(n, count, replace=False):
        v = order[start[i]:start[i + 1]]; p, u = P[v].astype('f8'), U[v].astype('f8')
        if len(v) < 4 or np.ptp(u, 0).min() < .02: continue
        A, *_ = np.linalg.lstsq(np.c_[u, np.ones(len(u))], p, rcond=None); lo, hi = u.min(0), u.max(0); mid = (lo + hi) / 2
        q = np.array([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]]); pq = np.c_[q, np.ones(4)] @ A; cen = np.r_[mid, 1] @ A
        k = len(vp) * 4; vp.append(cen + (pq - cen) * grow); vu.append(q); vt.append([[k, k + 1, k + 2], [k, k + 2, k + 3]])
        o = cen - c; o /= np.linalg.norm(o); vn.append(np.repeat(o[None], 4, 0))
    return np.concatenate(vp), np.concatenate(vu), np.concatenate(vt).astype('i4'), np.concatenate(vn)

def save(name):
    bpy.ops.export_scene.gltf(filepath=WORK + name + '.glb', export_format='GLB', export_yup=True, export_materials='NONE')
    for o in sorted(bpy.data.objects, key=lambda o: o.name): print('LOD', o.name, len(o.data.polygons), 'tris', [round(x, 2) for x in o.dimensions])

what = sys.argv[-1]
if what == 'boulder':
    _, P, U, T = load('boulder_01')[0]
    for i, t in enumerate((10000, 3600, 1200, 320)): reduce(obj(f'boulder_lod{i}', P, U, T), t)
elif what == 'grass':
    parts = load('grass_medium_02')
    for i, (blades, t) in enumerate(((34, 240), (22, 96), (13, 40), (7, 14))):
        obs = []
        for j, (_, P, U, T) in enumerate(parts[:2]):
            n, l = islands(P, T); size = np.array([np.ptp(P[l == k], 0).max() for k in range(n)])
            top = np.argsort(-size)[:max(6, n // 2)]; keep = rng.choice(top, min(blades // 2 + 1, len(top)), replace=False)
            p, u, q = pick(P, U, T, np.isin(l[T[:, 0]], keep)); p = p - [p[:, 0].mean(), 0, p[:, 2].mean()]
            obs.append(obj(f'g{i}{j}', p * [1.25, 1, 1.25], u, q))
        reduce(join(f'grass_lod{i}', obs), t, weld=False)
elif what == 'tree':
    (_, bP, bU, bT), (_, tP, tU, tT), (_, lP, lU, lT) = load('jacaranda_tree')
    n, l = islands(bP, bT); a = np.linalg.norm(bP[bT[:, 1]] - bP[bT[:, 0]], axis=1); ln = np.bincount(l[bT[:, 0]], weights=a, minlength=n); big = np.argsort(-ln)
    for i, (tr, twigs, br, leaf, grow) in enumerate(((4200, 420, 4800, 5200, 1.75), (1700, 170, 1600, 2500, 2.4), (650, 60, 420, 950, 3.6), (220, 14, 90, 380, 5.4))):
        a = reduce(obj(f'a{i}', tP, tU, tT), tr); b = reduce(obj(f'b{i}', *pick(bP, bU, bT, np.isin(l[bT[:, 0]], big[:twigs]))), br, weld=False); print('  parts', len(a.data.polygons), len(b.data.polygons))
        join(f'tree_wood_lod{i}', [a, b])
        p, u, t, nn = cards(lP, lU, lT, leaf, grow); obj(f'tree_leaf_lod{i}', p, u, t, nn)
save(what)
