"""Retopologises the lidar in Blender: dense grid -> light mesh that keeps the cliff and banks.
Run: python tools/blender/land.py   (bpy)"""
import bpy, os, sys
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORK = ROOT + '/assets/work/land/'
bpy.ops.wm.read_factory_settings(use_empty=True)

def grid(name, z, half, hole=0, drop=0):
    n = z.shape[0]; a = np.linspace(-half, half, n, dtype='f4')
    x, y = np.meshgrid(a, -a)                      # row 0 is north = +Y in Blender
    co = np.stack([x, y, z - drop], -1).reshape(-1, 3).astype('f4')
    i = np.arange(n * n).reshape(n, n)
    q = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], -1).reshape(-1, 4)
    if hole:
        c = co[q].mean(1); q = q[~((abs(c[:, 0]) < hole) & (abs(c[:, 1]) < hole))]
    me = bpy.data.meshes.new(name); me.from_pydata([], [], [])
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel())
    me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel().astype('i4'))
    me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype='i4'))
    me.update(calc_edges=True); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def reduce(ob, tris):
    m = ob.modifiers.new('d', 'DECIMATE'); have = len(ob.data.polygons) * 2; m.ratio = min(1, tris / have)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); me.name = ob.name
    ob.modifiers.clear(); ob.data = me
    for p in me.polygons: p.use_smooth = True
    print(ob.name, 'tris', sum(len(p.vertices) - 2 for p in me.polygons))

core = np.load(WORK + 'core.npy'); far = np.load(WORK + 'far.npy')
reduce(grid('core', core, 176), 46000)
reduce(grid('far', far, 1600, hole=168, drop=.6), 22000)
bpy.ops.export_scene.gltf(filepath=WORK + 'land.glb', export_format='GLB', export_yup=True, export_texcoords=False, export_materials='NONE', export_apply=False)
