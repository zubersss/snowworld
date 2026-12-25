"""Retopologises the lidar in Blender: dense grids -> light meshes that keep the cliff, the banks and the footpath.
near: around the first view, 25 cm detail. core: the valley. far: the hills to 1.6 km. wide: the skyline to 14 km.
Run: python tools/blender/land.py   (bpy)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from scipy import ndimage as nd
L = ROOT + '/assets/work/land/'; SC = json.load(open(ROOT + '/tools/scene.json')); NB = SC['near']; fresh(); out = {}

def patch(name, z, x0, z0, step, tris, hole=None, drop=0, lock=False, skirt=0, soft=0):
    """Height grid -> thinned mesh with the full grid's own surface directions."""
    n, m = z.shape; X, Z = np.meshgrid(x0 + np.arange(m) * step, z0 + np.arange(n) * step); P = np.stack([X, z - drop, Z], -1).reshape(-1, 3).astype('f4'); i = np.arange(n * m).reshape(n, m)
    T = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)])
    if hole: c = P[T].mean(1); T = T[~((c[:, 0] > hole[0]) & (c[:, 0] < hole[2]) & (c[:, 2] > hole[1]) & (c[:, 2] < hole[3]))]
    o = obj(name, P, None, T)
    if lock:                                             # keep the outer edge exact so neighbours meet without cracks
        g = o.vertex_groups.new(name='free'); e = (X > x0) & (X < X.max()) & (Z > z0) & (Z < Z.max()); g.add(np.flatnonzero(e.ravel()).tolist(), 1, 'REPLACE'); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / len(T); d.vertex_group = 'free'; dg = bpy.context.evaluated_depsgraph_get(); o.data = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear()
    else: reduce(o, tris, 0)
    p, _, t = arrays(o); gz, gx = np.gradient(nd.gaussian_filter(z, soft) if soft else z, step); at = [(p[:, 2] - z0) / step, (p[:, 0] - x0) / step]; N = np.c_[-nd.map_coordinates(gx, at, order=1, mode='nearest'), np.ones(len(p)), -nd.map_coordinates(gz, at, order=1, mode='nearest')]; N /= np.linalg.norm(N, axis=1, keepdims=True)
    if skirt:                                            # a short curtain hides hairline gaps
        e = np.concatenate([t[:, :2], t[:, 1:], t[:, ::-2]]); k = np.sort(e, 1); _, f, c = np.unique(k, axis=0, return_index=True, return_counts=True); b = e[f[c == 1]]; v, inv = np.unique(b, return_inverse=True); inv = inv.reshape(-1, 2) + len(p); q = p[v].copy(); q[:, 1] -= skirt; t = np.concatenate([t, np.c_[b[:, 0], inv[:, 0], b[:, 1]], np.c_[b[:, 1], inv[:, 0], inv[:, 1]]]); p = np.concatenate([p, q]); N = np.concatenate([N, N[v]])
    out[name] = dict(P=p.astype('f4'), N=N.astype('f4'), T=t.astype('i4'))

core, far, near, wide = np.load(L + 'core.npy'), np.load(L + 'far.npy'), np.load(L + 'near.npy'), np.maximum(np.load(ROOT + '/assets/raw/land/hills.npy'), 1.7)
patch('near', near, NB[0], NB[1], .25, 62000, lock=True, skirt=.4)
patch('core', core, -176, -176, 1, 46000, hole=NB, skirt=.5)
patch('far', far, -1600, -1600, 8, 26000, hole=(-170, -170, 170, 170), drop=.6)
patch('wide', wide, -14000, -14000, 25, 30000, hole=(-1560, -1560, 1560, 1560), drop=5)
write_glb(L + 'land.glb', out)
