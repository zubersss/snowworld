"""Bakes the valley's soft light in Blender (Cycles) for one time of day: sky light, every bounce, and where the sun reaches.
Points in the air (six directions each) light trees and people; two pictures light the ground.
Run: python tools/blender/bake.py <time> <air|sun|ground|near> [samples]   -> assets/work/light/<time>_<part>.npz"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene as V
from lib import *
from scipy import ndimage as nd
TIME, PART = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 0; OUT = ROOT + '/assets/work/light/'; os.makedirs(OUT, exist_ok=True)
AIR = dict(step=4, h=[.5, 2.5, 6, 11, 17, 26]); SUN = dict(step=2, h=[.3, 1.5, 3.5, 6, 9, 13, 18, 25])       # heights above the ground
DIRS = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 'f8')              # game axes: x east, y up, z south
info = json.load(open(f'{ROOT}/public/assets/sky/{TIME}.json')); core = np.load(V.LAND + 'core.npy'); near = np.load(V.LAND + 'near.npy'); NB = V.SC['near']
def ground(x, z): q = (x > NB[0]) & (x < NB[2]) & (z > NB[1]) & (z < NB[3]); return np.where(q, nd.map_coordinates(near, [(z - NB[1]) * 4, (x - NB[0]) * 4], order=1, mode='nearest'), nd.map_coordinates(core, [z + 176, x + 176], order=1, mode='nearest'))

V.build(small=False, grow=.7); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.use_denoising = False; s.cycles.max_bounces = 4; s.cycles.transparent_max_bounces = 24; s.cycles.diffuse_bounces = 4; s.cycles.sample_clamp_indirect = 4; s.render.bake.margin = 0; s.render.bake.use_selected_to_active = False
env = np.load(f'{ROOT}/assets/work/sky/{TIME}.npy'); e = np.roll(env, env.shape[1] // 4, 1)[::-1]; im = bpy.data.images.new('env', e.shape[1], e.shape[0], float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; im.pixels.foreach_set(np.dstack([e, np.ones(e.shape[:2])]).astype('f4').ravel())
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; t = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); t.image = im; bg = w.node_tree.nodes['Background']; w.node_tree.links.new(t.outputs[0], bg.inputs[0]); w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 512
lamp = V.sun(info['az'], info['el'], 1, info['sun'])

def bake(o, W, H, sky, direct, indirect, spp):
    im = bpy.data.images.new('bake', W, H, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Linear Rec.709'; m = o.data.materials[0]; n = m.node_tree.nodes.get('target') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'target'; n.image = im; m.node_tree.nodes.active = n
    bg.inputs[1].default_value = 1 if sky else 0; lamp.hide_render = sky; s.cycles.samples = spp; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={k for k, v in (('DIRECT', direct), ('INDIRECT', indirect)) if v}, use_clear=True); a = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(H, W, 4)[..., :3]
def probe_object(P, D, W, H):
    """One tiny square per measurement; square k fills pixel k of the picture. Nothing else sees them."""
    n = len(P); a = np.where(abs(D[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]]); u = np.cross(a, D); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(D, u); c = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; X = np.stack([P + (u * i + v * j) * .01 for i, j in c], 1).reshape(-1, 3); k = np.arange(n); px, py = k % W, k // W
    U = np.stack([np.c_[(px + (i + 1) / 2) / W, 1 - (py + (j + 1) / 2) / H] for i, j in c], 1).reshape(-1, 2); q = k[:, None] * 4; T = np.concatenate([q + [0, 1, 2], q + [0, 2, 3]]); return hide(obj('probes', X.astype('f4'), U.astype('f4'), T))
def hide(o): o.data.materials.append(material('probe', color=(1, 1, 1))); [setattr(o, 'visible_' + k, False) for k in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow')]; return o
def fill(a, bad): i = nd.distance_transform_edt(bad, return_distances=False, return_indices=True) if bad.any() else None; return a if i is None else a[tuple(i)]

if PART in ('air', 'sun'):
    G = AIR if PART == 'air' else SUN; n = 352 // G['step']; c = -176 + G['step'] * (np.arange(n) + .5); Hh = np.array(G['h']); k, z, x = np.meshgrid(np.arange(len(Hh)), c, c, indexing='ij'); P = np.stack([x, np.maximum(ground(x.ravel(), z.ravel()).reshape(x.shape), 0) + Hh[k], z], -1).reshape(-1, 3)
if PART == 'air':
    PP = np.repeat(P, 6, 0); DD = np.tile(DIRS, (len(P), 1)); W = n * 6; H = len(PP) // W; o = probe_object(PP, DD, W, H); a = bake(o, W, H, True, True, True, N or 48) + bake(o, W, H, False, False, True, N or 48); a = a.reshape(len(Hh), n, n, 6, 3)
    dark = a.mean((-1, -2)) < .004; a = np.stack([fill(a[i], dark[i]) for i in range(len(Hh))]); np.savez(OUT + f'{TIME}_air.npz', a=a.astype('f4'), **{'h': Hh}); print('air', a.shape, a.mean((0, 1, 2)).round(3).tolist())
if PART == 'sun':
    az, el = np.radians(info['az']), np.radians(info['el']); d = np.array([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)]); W = n * 4; H = len(P) // W; o = probe_object(P, np.tile(d, (len(P), 1)), W, H); a = bake(o, W, H, False, True, False, N or 24).mean(-1).reshape(len(Hh), n, n) / (np.mean(info['sun']) / math.pi); np.savez(OUT + f'{TIME}_sun.npz', a=np.clip(a, 0, 1).astype('f4'), h=Hh); print('sun', a.mean((1, 2)).round(3), a.max())
if PART in ('ground', 'near'):
    if PART == 'ground': z, x0, z0, st, span, off = core.copy(), -176, -176, 1, 353., .5; q = z[NB[1] + 176:NB[3] + 177, NB[0] + 176:NB[2] + 177]; q[:] = near[::4, ::4]; R = 1024
    else: z, x0, z0, st, span, off = near, NB[0], NB[1], .25, NB[2] - NB[0], 0; R = 640
    o = V.grid('sheet', z + .025, x0, z0, st); co = np.empty(len(o.data.vertices) * 3, 'f4'); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); li = np.empty(len(o.data.loops), 'i4'); o.data.loops.foreach_get('vertex_index', li); uv = o.data.uv_layers.new(name='b'); uv.data.foreach_set('uv', np.c_[(co[li, 0] - x0 + off) / span, 1 - (-co[li, 1] - z0 + off) / span].astype('f4').ravel()); hide(o)
    a = (bake(o, R, R, True, True, True, N or 48) + bake(o, R, R, False, False, True, N or 32))[::-1]; b = bake(o, R, R, False, True, False, 12)[::-1].mean(-1) / (np.mean(info['sun']) / math.pi); gz, gx = np.gradient(z, st); az, el = np.radians(info['az']), np.radians(info['el']); nl = (-gx * np.sin(az) * np.cos(el) + np.sin(el) + gz * np.cos(az) * np.cos(el)) / np.sqrt(1 + gx ** 2 + gz ** 2)
    j = (np.arange(R) + .5) / R * span / st - off / st; J, I = np.meshgrid(j, j, indexing='ij'); nl = nd.map_coordinates(nl, [J, I], order=1, mode='nearest'); vis = np.where(nl > .04, b / np.maximum(nl, .04), 0); np.savez(OUT + f'{TIME}_{PART}.npz', a=a.astype('f4'), sun=np.clip(vis, 0, 1).astype('f4')); print(PART, a.mean((0, 1)), 'sunlit', vis.mean())
