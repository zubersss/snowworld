"""Shared helpers: read scans as arrays, build and thin meshes, quick test pictures."""
import bpy, json, math, os, mathutils
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW, WORK = ROOT + '/assets/raw/models/', ROOT + '/assets/work/models/'
os.makedirs(WORK, exist_ok=True)
rng = np.random.default_rng(11)

def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)

def load(name, file=None):
    """Reads a scan's glTF or GLB primitives as arrays: [(mesh, material, position, uv, triangles)], Y up, node transforms applied."""
    if file:
        raw = open(file, 'rb').read(); jl = int.from_bytes(raw[12:16], 'little'); g = json.loads(raw[20:20 + jl]); b = np.frombuffer(raw, 'u1', offset=20 + jl + 8)
    else:
        d = f'{RAW}{name}/'; g = json.load(open(d + name + '.gltf')); b = np.memmap(d + g['buffers'][0]['uri'], mode='r')
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]); st = v.get('byteStride', 0) or c * t.itemsize
        if st == c * t.itemsize: return np.frombuffer(b[o:o + a['count'] * st].tobytes(), t).reshape(-1, c)
        r = np.frombuffer(b[o:o + (a['count'] - 1) * st + c * t.itemsize].tobytes(), 'u1'); ix = np.arange(a['count'])[:, None] * st + np.arange(c * t.itemsize); return np.frombuffer(r[ix].tobytes(), t).reshape(-1, c)
    out = []
    def visit(n, M):
        nd = g['nodes'][n]
        if 'matrix' in nd: L = np.array(nd['matrix']).reshape(4, 4).T
        else:
            L = np.eye(4); x, y, z, w = nd.get('rotation', (0, 0, 0, 1)); s = nd.get('scale', (1, 1, 1))
            L[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * s; L[:3, 3] = nd.get('translation', (0, 0, 0))
        W = M @ L
        if 'mesh' in nd:
            for p in g['meshes'][nd['mesh']]['primitives']:
                P = acc(p['attributes']['POSITION']); P = (P @ W[:3, :3].T + W[:3, 3]).astype('f4'); mt = g['materials'][p['material']]['name'] if 'material' in p else ''
                out.append((nd.get('name') or g['meshes'][nd['mesh']].get('name', ''), mt, P, acc(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(P), 2), 'f4'), acc(p['indices']).reshape(-1, 3).astype('i4')))
        for c in nd.get('children', []): visit(c, W)
    for n in g['scenes'][g.get('scene', 0)]['nodes']: visit(n, np.eye(4))
    return out

def islands(P, T):
    e = np.concatenate([T[:, :2], T[:, 1:]]); return connected_components(coo_matrix((np.ones(len(e), 'i1'), (e[:, 0], e[:, 1])), shape=(len(P),) * 2), directed=False)

def weld(P, T, eps=1e-4):
    """Joins vertices at the same place; returns the shared index per vertex."""
    q = np.round(P / eps).astype('i8'); _, inv = np.unique(q, axis=0, return_inverse=True); return inv.reshape(-1)

def pick(P, U, T, keep):
    T = T[keep]; used, inv = np.unique(T, return_inverse=True); return P[used], U[used], inv.reshape(-1, 3)

def obj(name, P, U, T, normals=None, colors=None, link=True):
    """glTF arrays (Y up) -> Blender mesh object (Z up)."""
    me = bpy.data.meshes.new(name); co = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype('f4')
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(T.size); me.loops.foreach_set('vertex_index', T.ravel().astype('i4'))
    me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, dtype='i4'))
    if U is not None: uv = me.uv_layers.new(name='UVMap'); q = U[T.ravel()].astype('f4').copy(); q[:, 1] = 1 - q[:, 1]; uv.data.foreach_set('uv', q.ravel())
    if colors is not None: c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', colors.astype('f4').ravel())
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    if normals is not None: me.normals_split_custom_set_from_vertices(np.stack([normals[:, 0], -normals[:, 2], normals[:, 1]], 1).tolist())
    ob = bpy.data.objects.new(name, me)
    if link: bpy.context.collection.objects.link(ob)
    return ob

def arrays(ob):
    """Blender mesh (any polygons) -> glTF arrays with one vertex per distinct position+uv."""
    dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); M = np.array(ob.matrix_world)
    co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    lt = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', lt); vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi)
    if me.uv_layers: uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2).copy(); uv[:, 1] = 1 - uv[:, 1]
    else: uv = np.zeros((len(me.loops), 2), 'f4')
    key = np.c_[vi, np.round(uv * 65536).astype('i8')]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p = co[vi[first]]
    r = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype('f4'), uv[first], inv.reshape(-1)[lt].reshape(-1, 3).astype('i4'); e.to_mesh_clear(); return r

def reduce(ob, tris, merge=1e-4):
    if merge: w = ob.modifiers.new('w', 'WELD'); w.merge_threshold = merge
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / max(1, len(ob.data.polygons)))
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me; return ob

def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    obs[0].name = name; return obs[0]

def save(name, obs=None, colors=False):
    if obs is not None:
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=WORK + name + '.glb', export_format='GLB', export_yup=True, export_materials='NONE', use_selection=obs is not None, export_vertex_color='ACTIVE' if colors else 'NONE', export_all_vertex_colors=False)
    for o in sorted(obs or bpy.data.objects, key=lambda o: o.name): print('LOD', o.name, len(o.data.polygons), 'tris', [round(x, 2) for x in o.dimensions])

def material(name, diff=None, rough=.85, color=(.5, .5, .5), alpha=None, tint=None, translucent=0, normal=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Base Color'].default_value = (*color, 1); src = None
    def img(f, cs='sRGB'): t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); t.image.colorspace_settings.name = cs; return t
    if diff:
        src = img(diff).outputs['Color']
        if tint: x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1; nt.links.new(src, x.inputs[6]); x.inputs[7].default_value = (*tint, 1); src = x.outputs[2]
        nt.links.new(src, b.inputs['Base Color'])
    if normal: n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img(normal, 'Non-Color').outputs['Color'], n.inputs['Color']); nt.links.new(n.outputs[0], b.inputs['Normal'])
    if alpha: nt.links.new(img(alpha, 'Non-Color').outputs['Color'], b.inputs['Alpha'])
    if translucent:
        t = nt.nodes.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value = (*color, 1)
        if src: nt.links.new(src, t.inputs[0])
        a = nt.nodes.new('ShaderNodeMixShader'); a.inputs[0].default_value = translucent; nt.links.new(b.outputs[0], a.inputs[1]); nt.links.new(t.outputs[0], a.inputs[2]); nt.links.new(a.outputs[0], nt.nodes['Material Output'].inputs[0])
    return m

def look(out, obs=None, azs=(30,), el=8, size=(560, 560), samples=16, threads=0, dist=2.6, lens=50, sun=(3.5, (.9, 0, .6)), at=None, r=None):
    """Quick test pictures of some objects."""
    s = bpy.context.scene; obs = obs or [o for o in s.objects if o.type == 'MESH' and not o.hide_render]
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.transparent_max_bounces = 96; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
    if threads: s.render.threads_mode = 'FIXED'; s.render.threads = threads
    bpy.context.view_layer.update(); pts = [o.matrix_world @ mathutils.Vector(c) for o in obs for c in o.bound_box]; lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
    c = mathutils.Vector(at) if at else (lo + hi) / 2; r = r or (hi - lo).length / 2
    if not s.world: w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .68, .8, 1)
    l = bpy.data.objects.new('look_sun', bpy.data.lights.new('look_sun', 'SUN')); l.data.energy = sun[0]; l.data.angle = .03; l.rotation_euler = sun[1]; s.collection.objects.link(l)
    cam = bpy.data.objects.new('look_cam', bpy.data.cameras.new('look_cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.lens = lens; cam.data.clip_end = r * 30
    fs = []
    for i, az in enumerate(azs):
        a, e = math.radians(az), math.radians(el); d = mathutils.Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        cam.location = c + d * r * dist; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); f = out.replace('.png', f'_{i}.png') if len(azs) > 1 else out; s.render.filepath = f; bpy.ops.render.render(write_still=True); fs.append(f)
    bpy.data.objects.remove(l); bpy.data.objects.remove(cam); return fs

def normals(P, T, smooth=True):
    """Area-weighted normals, shared across seams."""
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); w = weld(P, T); n = np.zeros((w.max() + 1, 3))
    for k in range(3): np.add.at(n, w[T[:, k]], f)
    n = n[w]; return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)).astype('f4')

def write_glb(path, meshes):
    """meshes: {name: dict(P, N, U, T, C)} -> one GLB, one node per mesh. C is 0..1 RGBA, stored as bytes."""
    g = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[]); blob = bytearray()
    def add(a, kind, comp, target, norm=False):
        while len(blob) % 4: blob.append(0)
        b = a.tobytes(); g['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b), target=target)); blob.extend(b)
        c = dict(bufferView=len(g['bufferViews']) - 1, componentType=comp, count=len(a) if kind != 'SCALAR' else a.size, type=kind)
        if norm: c['normalized'] = True
        if kind == 'VEC3' and target == 34962: c['min'] = a.min(0).tolist(); c['max'] = a.max(0).tolist()
        g['accessors'].append(c); return len(g['accessors']) - 1
    for name, m in meshes.items():
        at = dict(POSITION=add(m['P'].astype('<f4'), 'VEC3', 5126, 34962), NORMAL=add(m['N'].astype('<f4'), 'VEC3', 5126, 34962))
        if m.get('U') is not None: at['TEXCOORD_0'] = add(m['U'].astype('<f4'), 'VEC2', 5126, 34962)
        if m.get('C') is not None: at['COLOR_0'] = add((np.clip(m['C'], 0, 1) * 255 + .5).astype('u1'), 'VEC4', 5121, 34962, True)
        i = add(m['T'].astype('<u4').ravel(), 'SCALAR', 5125, 34963); g['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=i)])); g['nodes'].append(dict(name=name, mesh=len(g['meshes']) - 1)); g['scenes'][0]['nodes'].append(len(g['nodes']) - 1)
        print('  mesh', name, len(m['T']), 'tris', len(m['P']), 'verts')
    g['buffers'] = [dict(byteLength=len(blob))]; j = json.dumps(g).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as f: f.write(b'glTF' + (2).to_bytes(4, 'little') + (28 + len(j) + len(blob)).to_bytes(4, 'little') + len(j).to_bytes(4, 'little') + b'JSON' + j + len(blob).to_bytes(4, 'little') + b'BIN\0' + blob)

def stack(ms):
    o = {}; off = np.cumsum([0] + [len(m['P']) for m in ms])
    for k in ('P', 'N', 'U', 'C'): o[k] = np.concatenate([m[k] for m in ms])
    o['T'] = np.concatenate([m['T'] + off[i] for i, m in enumerate(ms)]).astype('i4'); return o
