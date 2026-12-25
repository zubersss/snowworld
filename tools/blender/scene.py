"""Builds the planned valley in Blender: for composing pictures and for baking light.
Run: python tools/blender/scene.py look [out.png] [w h samples]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
LAND = ROOT + '/assets/work/land/'; LAY = np.load(ROOT + '/assets/work/scene/layout.npz'); SC = json.load(open(ROOT + '/tools/scene.json')); FILES = {}

def grid(name, z, x0, z0, step, drop=0, hole=0):
    n, m = z.shape; x, y = np.meshgrid(x0 + np.arange(m) * step, z0 + np.arange(n) * step); P = np.stack([x, z - drop, y], -1).reshape(-1, 3).astype('f4'); i = np.arange(n * m).reshape(n, m)
    T = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)])
    if hole: c = P[T].mean(1); T = T[~((abs(c[:, 0]) < hole) & (abs(c[:, 2]) < hole))]
    return obj(name, P, None, T)

def template(file, keys, mats):
    if file not in FILES: FILES[file] = load(None, WORK + file + '.glb')
    out = []
    for mn, _, P, U, T in FILES[file]:
        if mn in keys: o = obj(mn, P, U, T, link=False); o.data.materials.append(mats['leaf' if 'leaf' in mn else 'wood']); out.append(o)
    return out

def instances(name, obs, X, Y, Z, yaw, s, sink=.25):
    for x, y, z, a, k in zip(X, Y, Z, yaw, s):
        for o in obs: q = bpy.data.objects.new(name, o.data); q.location = (x, -z, y - sink * k); q.rotation_euler = (0, 0, a); q.scale = (k, k, k); bpy.context.collection.objects.link(q)

def camera(w, h):
    v = SC['view']; e = LAY['eye']; c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); c.location = (e[0], -e[2], e[1]); d = mathutils.Vector((v['at'][0] - e[0], -(v['at'][1] - e[2]), v['atY'] - e[1]))
    c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); c.data.sensor_fit = 'VERTICAL'; c.data.angle_y = math.radians(v['fov']); c.data.clip_end = 20000; bpy.context.collection.objects.link(c); s = bpy.context.scene; s.camera = c; s.render.resolution_x, s.render.resolution_y = w, h

def sun(az, el, power=4.5, color=(1, .72, .45)):
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); a, e = math.radians(az), math.radians(el); d = mathutils.Vector((-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), -math.sin(e)))
    l.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); l.data.energy = power; l.data.color = color; l.data.angle = .02; bpy.context.collection.objects.link(l); return l

def build():
    fresh(); leaf = material('leaf', diff=ROOT + '/assets/work/leaves/sheet.png', translucent=.45); ground = material('ground', color=(.17, .1, .055)); meadow = material('far', color=(.2, .15, .085)); water = material('water', rough=.08, color=(.03, .04, .045))
    core = np.load(LAND + 'core.npy'); grid('core', core, -176, -176, 1).data.materials.append(ground); grid('far', np.load(LAND + 'far.npy'), -1600, -1600, 8, .6, 172).data.materials.append(meadow)
    w = np.load(ROOT + '/assets/raw/land/wide.npy') - 253.0; grid('wide', w[::2, ::2], -14000, -14000, 64, 4, 1560).data.materials.append(meadow)
    obj('water', np.array([[-900, .06, -900], [900, .06, -900], [900, .06, 900], [-900, .06, 900]], 'f4'), None, np.array([[0, 2, 1], [0, 3, 2]])).data.materials.append(water)
    e = LAY['eye']; T = LAY['trees']; names = [str(n) for n in LAY['names']]; dist = np.hypot(T[:, 0] - e[0], T[:, 2] - e[2])
    for i, n in enumerate(names + ['hero']):
        mats = dict(leaf=leaf, wood=material('w_' + n, diff=WORK + ('fir' if n == 'fir2' else n) + '_wood_a.png'))
        if n == 'hero': h = SC['hero']; y = core[int(round(h['at'][1])) + 176, int(round(h['at'][0])) + 176]; instances(n, template(n, [f'{n}_wood0', f'{n}_leaf0'], mats), [h['at'][0]], [y], [h['at'][1]], [math.radians(h['turn'])], [h['scale']]); continue
        for lod, (a, b) in enumerate(((0, 45), (45, 120), (120, 260), (260, 9999))):
            q = T[(T[:, 6] == i) & (dist >= a) & (dist < b)]
            if len(q): instances(n, template(n, [f'{n}_wood{lod}', f'{n}_leaf{lod}'], mats), q[:, 0], q[:, 1], q[:, 2], q[:, 3], q[:, 4])
    print('objects', len(bpy.data.objects))

def world():
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.62, .6, .72, 1); b.inputs[1].default_value = .8

if __name__ == '__main__':
    a = sys.argv[1:]; out = a[1] if len(a) > 1 else ROOT + '/assets/work/scene/look.png'; w, h, n = (int(x) for x in a[2:5]) if len(a) > 4 else (1157, 540, 12)
    build(); world(); sun(*SC['sun']['sunset']); camera(w, h); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = n; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; s.cycles.max_bounces = 3; s.render.filepath = out; bpy.ops.render.render(write_still=True)
