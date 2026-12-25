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
        if mn in keys: o = obj(mn, P, U, T, link=False); o.data.materials.append(mats['leaf' if 'leaf' in mn or 'litter' in mn else 'wood']); out.append(o)
    return out

def instances(name, obs, q, sink=0):
    for x, y, z, a, k in q[:, :5]:
        for o in obs: i = bpy.data.objects.new(name, o.data); i.location = (x, -z, y - sink * k); i.rotation_euler = (0, 0, a); i.scale = (k, k, k); bpy.context.collection.objects.link(i)

TEX = lambda d, f: f'{RAW}{d}/textures/{f}.jpg'
# thing -> (file, mesh name with {l} for the detail level, picture, sink into the ground, distances of the detail steps, let light through)
KINDS = {k: (k, k + '_{p}{l}', WORK + ('fir' if k == 'fir2' else k) + '_wood_a.png', .25, (45, 120, 260, 9999), 0) for k in ('hero', 'oak', 'ash', 'maple', 'fir', 'fir2')}
KINDS.update({'bush_' + v: ('bush', f'bush_{v}_{{p}}{{l}}', None, .03, (18, 45, 110, 400), 0) for v in 'abc'})
KINDS.update({'fern_' + v: ('fern', f'fern_{v}{{l}}', TEX('fern_02', 'fern_02_diff_2k'), .02, (10, 25, 50, 90), .4) for v in 'ab'})
KINDS.update({f'litter{i}': ('litter', f'litter{i}_{{l}}', None, 0, (9, 18, 32, 60), 0) for i in range(3)})
KINDS.update({f'rockA{i}': ('stones', f'rockA{i}_{{l}}', TEX('rock_moss_set_01', 'rock_moss_set_01_diff_2k'), .05, (12, 40, 110, 400), 0) for i in range(6)})
KINDS.update({f'rockB{i}': ('stones', f'rockB{i}_{{l}}', TEX('rock_moss_set_02', 'rock_moss_set_02_diff_2k'), .05, (12, 40, 110, 400), 0) for i in range(7)})
KINDS.update({f'stick{i}': ('deadwood', f'stick{i}_{{l}}', TEX('dry_branches_medium_01', 'dry_branches_medium_01_diff_2k'), .0, (10, 25, 50, 90), 0) for i in range(3)})
KINDS.update({f'root{i}': ('deadwood', f'root{i}_{{l}}', TEX('root_cluster_02', 'root_cluster_02_diff_2k'), .05, (12, 40, 110, 400), 0) for i in range(2)})
KINDS.update(idol=('relics', 'idol_{l}', ROOT + '/assets/work/relics/idol_a.png', .3, (14, 34, 90, 400), 0), raven=('relics', 'raven_{l}', ROOT + '/assets/work/relics/raven_a.png', .0, (9, 26, 60, 200), 0))
KINDS.update(stump=('deadwood', 'stump0_{l}', TEX('tree_stump_01', 'tree_stump_01_diff_2k'), .05, (12, 40, 110, 400), 0),
    tussock=('grass', 'tussock{l}', TEX('grass_medium_02', 'dry_diff'), .02, (9, 22, 50, 130), .4), tuft=('grass', 'tuft{l}', TEX('grass_medium_01', 'dry_diff'), .02, (9, 20, 40, 70), .4))

def camera(w, h):
    v = SC['view']; e = LAY['eye']; c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); c.location = (e[0], -e[2], e[1]); d = mathutils.Vector((v['at'][0] - e[0], -(v['at'][1] - e[2]), v['atY'] - e[1]))
    c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); c.data.sensor_fit = 'VERTICAL'; c.data.angle_y = math.radians(v['fov']); c.data.clip_end = 20000; bpy.context.collection.objects.link(c); s = bpy.context.scene; s.camera = c; s.render.resolution_x, s.render.resolution_y = w, h

def sun(az, el, power=4.5, color=(1, .72, .45)):
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); a, e = math.radians(az), math.radians(el); d = mathutils.Vector((-math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), -math.sin(e)))
    l.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); l.data.energy = power; l.data.color = color; l.data.angle = .02; bpy.context.collection.objects.link(l); return l

PLACE = json.load(open(ROOT + '/public/assets/scene/place.json')); SPOTS = np.fromfile(ROOT + '/public/assets/scene/place.bin', '<f4').reshape(-1, 6)
def build(small=True, grow=1.0):
    """small: also the undergrowth. grow > 1 keeps finer detail further out."""
    fresh(); sheet = ROOT + '/assets/work/leaves/sheet.png'; leaf = material('leaf', diff=sheet, translucent=.45); twig = material('twig', color=(.09, .06, .055)); water = material('water', rough=.08, color=(.03, .04, .045)); meadow = material('far', color=(.46, .43, .52))
    ground = material('ground', diff=LAND + 'colour.png'); nt = ground.node_tree; t = next(n for n in nt.nodes if n.type == 'TEX_IMAGE'); t.extension = 'EXTEND'; g = nt.nodes.new('ShaderNodeNewGeometry'); m = nt.nodes.new('ShaderNodeMapping'); m.inputs['Location'].default_value = (176.5 / 353, 176.5 / 353, 0); m.inputs['Scale'].default_value = (1 / 353, 1 / 353, 1); nt.links.new(g.outputs['Position'], m.inputs[0]); nt.links.new(m.outputs[0], t.inputs[0]); fx = nt.nodes.new('ShaderNodeMix'); fx.data_type = 'RGBA'; fx.inputs['Factor'].default_value = .0; fx.inputs[7].default_value = (.74, .765, .84, 1); nt.links.new(t.outputs[0], fx.inputs[6]); nt.links.new(fx.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
    core = np.load(LAND + 'core.npy').copy(); NB = SC['near']; near = np.load(LAND + 'near.npy'); hole = core.copy(); hole[NB[1] + 177:NB[3] + 176, NB[0] + 177:NB[2] + 176] -= .6
    grid('core', hole, -176, -176, 1).data.materials.append(ground); grid('near', near, NB[0], NB[1], .25).data.materials.append(ground); grid('far', np.load(LAND + 'far.npy'), -1600, -1600, 8, .6, 172).data.materials.append(meadow)
    w = np.maximum(np.load(ROOT + '/assets/raw/land/hills.npy'), 1.7); grid('wide', w[::2, ::2], -14000, -14000, 50, 4, 1560).data.materials.append(meadow)
    obj('water', np.array([[-900, .06, -900], [900, .06, -900], [900, .06, 900], [-900, .06, 900]], 'f4'), None, np.array([[0, 2, 1], [0, 3, 2]])).data.materials.append(water)
    def cut(name, pic, limit, thin):                     # branch pictures: see-through where empty
        q = material(name, diff=pic, translucent=thin); nt = q.node_tree; im = next(n for n in nt.nodes if n.type == 'TEX_IMAGE'); mix = nt.nodes.new('ShaderNodeMixShader'); clear = nt.nodes.new('ShaderNodeBsdfTransparent'); gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = limit; O = nt.nodes['Material Output']; last = O.inputs[0].links[0].from_socket; nt.links.new(im.outputs[1], gt.inputs[0]); nt.links.new(gt.outputs[0], mix.inputs[0]); nt.links.new(clear.outputs[0], mix.inputs[1]); nt.links.new(last, mix.inputs[2]); nt.links.new(mix.outputs[0], O.inputs[0]); return q
    needles, lace = cut('needles', ROOT + '/assets/work/firs/needles.png', .45, .15), cut('lace', ROOT + '/assets/work/lace/lace.png', .3, .3); e = LAY['eye']; pics = {}
    for k, (at, n) in PLACE['items'].items():
        if k not in KINDS or (not small and k in ('tussock', 'tuft', 'fern_a', 'fern_b', 'litter0', 'litter1', 'litter2', 'stick0', 'stick1', 'stick2')): continue
        file, names, pic, sink, steps, thin = KINDS[k]; Q = SPOTS[at:at + n]; dist = np.hypot(Q[:, 0] - e[0], Q[:, 2] - e[2]); key = (pic, thin)
        if key not in pics: pics[key] = material(k, diff=pic, translucent=thin, tint=(1.0, .62, .42) if 'fern' in k else None) if pic else twig
        for l in range(4):
            q = Q[(dist < steps[l] * grow) & (dist >= (steps[l - 1] * grow if l else 0))]
            if len(q): instances(k, template(file, [names.format(p=p, l=l) for p in ('wood', 'leaf')], dict(leaf=needles if k.startswith('fir') else lace if k in ('hero', 'oak', 'ash', 'maple') else leaf, wood=pics[key])), q, sink)
    hm = material('house', diff=ROOT + '/assets/work/houses/house_a.png')
    for h in PLACE['houses']:
        o = template('houses', [h['kind'] + '0'], dict(wood=hm, leaf=hm))[0]; o.location = (h['at'][0], -h['at'][1], h['y'] - .08); o.rotation_euler = (0, 0, math.radians(-h['turn'])); a, b, c = h['scale']; o.scale = (a, c, b); bpy.context.collection.objects.link(o)
    print('objects', len(bpy.data.objects))

def world():
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.62, .6, .72, 1); b.inputs[1].default_value = .8

if __name__ == '__main__':
    a = sys.argv[1:]; out = a[1] if len(a) > 1 else ROOT + '/assets/work/scene/look.png'; w, h, n = (int(x) for x in a[2:5]) if len(a) > 4 else (1157, 540, 12)
    build(); world(); sun(*SC['sun']['sunset']); camera(w, h); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = n; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; s.cycles.max_bounces = 3; s.render.filepath = out; bpy.ops.render.render(write_still=True)
