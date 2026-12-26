"""Far-away picture versions: every tree seen from 8 sides, and groves of trees for the distant hills.
One sheet, 8 x 8 tiles of 384 px. Three maps: colour + cover, surface direction, shade + leafiness.
Snow on firs is stored a little green, so the game can tell it from frost on bare crowns.
Run: python tools/blender/pictures.py [colour facing shade open]   (bpy)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from PIL import Image
KINDS = ['oak', 'ash', 'maple', 'fir', 'fir2']; TILE = 384; OUT = ROOT + '/assets/work/pictures/'; os.makedirs(OUT, exist_ok=True)
fresh(); s = bpy.context.scene

def emit(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); build(nt, e.inputs[0]); return m
CUT = {'fir', 'fir2'}; NEEDLES, LACE = ROOT + '/assets/work/firs/needles.png', ROOT + '/assets/work/lace/lace.png'
def cut(m, sheet):                                             # needles: see through where the bough picture is empty
    nt = m.node_tree; o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); last = o.inputs[0].links[0].from_socket; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(sheet, check_existing=True); g = nt.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .45 if sheet == NEEDLES else .22; x = nt.nodes.new('ShaderNodeMixShader'); e = nt.nodes.new('ShaderNodeBsdfTransparent'); nt.links.new(t.outputs[1], g.inputs[0]); nt.links.new(g.outputs[0], x.inputs[0]); nt.links.new(e.outputs[0], x.inputs[1]); nt.links.new(last, x.inputs[2]); nt.links.new(x.outputs[0], o.inputs[0]); return m
def pic(f, tint=(1, 1, 1)):
    def go(nt, into):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); x = nt.nodes.new('ShaderNodeVectorMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = tint; nt.links.new(t.outputs[0], x.inputs[0]); nt.links.new(x.outputs[0], into)
    return go
def wood(f):                                            # bark, white where snow lies or is stuck
    def go(nt, into):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); x = nt.nodes.new('ShaderNodeVectorMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = (.92, .74, .92); nt.links.new(t.outputs[0], x.inputs[0]); a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; p = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a.outputs[0], p.inputs[0]); g = nt.nodes.new('ShaderNodeNewGeometry'); s_ = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Normal'], s_.inputs[0]); r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .15; r.inputs[2].default_value = .6; nt.links.new(s_.outputs[2], r.inputs[0]); h = nt.nodes.new('ShaderNodeMath'); h.operation = 'MAXIMUM'; nt.links.new(p.outputs[2], h.inputs[0]); nt.links.new(r.outputs[0], h.inputs[1]); m = nt.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.inputs[7].default_value = (.74, .76, .82, 1); nt.links.new(h.outputs[0], m.inputs[0]); nt.links.new(x.outputs[0], m.inputs[6]); nt.links.new(m.outputs[2], into)
    return go
def lacy(f):                                            # the same recipe as the game: plum twigs, white only where the frost gathers
    def go(nt, into):
        N, K = nt.nodes.new, nt.links.new; t = N('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); b = N('ShaderNodeRGBToBW'); K(t.outputs[0], b.inputs[0]); w = N('ShaderNodeMapRange'); w.inputs[1].default_value = .08; w.inputs[2].default_value = .55; w.interpolation_type = 'SMOOTHSTEP'; K(b.outputs[0], w.inputs[0]); a = N('ShaderNodeVertexColor'); a.layer_name = 'Color'; p = N('ShaderNodeSeparateColor'); K(a.outputs[0], p.inputs[0])
        x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (*PLUM[1], 1); x.inputs[7].default_value = (.76, .79, .86, 1); z = N('ShaderNodeMapRange'); z.inputs[1].default_value = .30; z.inputs[2].default_value = .95; z.interpolation_type = 'SMOOTHSTEP'; K(p.outputs[2], z.inputs[0]); K(z.outputs[0], x.inputs[0]); y = N('ShaderNodeMix'); y.data_type = 'RGBA'; y.inputs[6].default_value = (*PLUM[0], 1); K(x.outputs[2], y.inputs[7]); K(w.outputs[0], y.inputs[0]); K(y.outputs[2], into)
    return go
PLUM = ((.070, .040, .060), (.150, .108, .150))
def facing(nt, into):                                   # direction seen from the camera: right, up, towards
    g = nt.nodes.new('ShaderNodeAttribute'); g.attribute_name = 'facing'; g.attribute_type = 'GEOMETRY'; v = nt.nodes.new('ShaderNodeVectorTransform'); v.vector_type = 'NORMAL'; v.convert_from = 'OBJECT'; v.convert_to = 'WORLD'; nt.links.new(g.outputs['Vector'], v.inputs[0])
    m = nt.nodes.new('ShaderNodeMapping'); m.inputs['Location'].default_value = (.5, .5, .5); m.inputs['Scale'].default_value = (.5, -.5, .5); n = nt.nodes.new('ShaderNodeVectorMath'); n.operation = 'NORMALIZE'; nt.links.new(v.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], m.inputs[0]); nt.links.new(m.outputs[0], into)
def shade(leaf):
    def go(nt, into):
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; p = nt.nodes.new('ShaderNodeSeparateColor'); c = nt.nodes.new('ShaderNodeCombineColor'); nt.links.new(a.outputs[0], p.inputs[0]); nt.links.new(p.outputs[0], c.inputs[0]); c.inputs[1].default_value = leaf; nt.links.new(c.outputs[0], into)
    return go

def load_col(file):
    raw = open(file, 'rb').read(); jl = int.from_bytes(raw[12:16], 'little'); g = json.loads(raw[20:20 + jl]); b = np.frombuffer(raw, 'u1', offset=28 + jl); out = {}
    for m in g['meshes']:
        p = m['primitives'][0]; r = []
        for k, t, c in (('POSITION', '<f4', 3), ('NORMAL', '<f4', 3), ('TEXCOORD_0', '<f4', 2), ('COLOR_0', 'u1', 4)): a = g['accessors'][p['attributes'][k]]; v = g['bufferViews'][a['bufferView']]; r.append(np.frombuffer(b[v['byteOffset']:v['byteOffset'] + v['byteLength']].tobytes(), t).reshape(-1, c))
        a = g['accessors'][p['indices']]; v = g['bufferViews'][a['bufferView']]; r.append(np.frombuffer(b[v['byteOffset']:v['byteOffset'] + v['byteLength']].tobytes(), '<u4').reshape(-1, 3)); out[m['name']] = r
    return out
def make(name, r, col):
    P, N, U, C, T = r; o = obj(name, P, U, T, colors=C / 255., link=False); a = o.data.attributes.new('facing', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).astype('f4').ravel()); col.objects.link(o); return o

def white(nt, into):                                    # plain white, lit from straight above: shows what lies open to the sky
    d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1); t = nt.nodes.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value = (1, 1, 1, 1); a = nt.nodes.new('ShaderNodeAddShader'); nt.links.new(d.outputs[0], a.inputs[0]); nt.links.new(t.outputs[0], a.inputs[1]); nt.links.new(a.outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
mats = {}; maps = ('colour', 'facing', 'shade', 'open'); lib = {}; info = {}
hidden = bpy.data.collections.new('src')
for k in KINDS:
    M = load_col(WORK + k + '.glb'); lib[k] = {}
    for lod in (0, 1): lib[k][lod] = [(make(f'{k}_{p}{lod}', M[f'{k}_{p}{lod}'], hidden), p) for p in ('wood', 'leaf')]
    a = np.concatenate([M[f'{k}_{p}1'][0] for p in ('wood', 'leaf')]); r = float(np.percentile(np.hypot(a[:, 0], a[:, 2]), 99.5)); info[k] = dict(half=round(float(max(r, a[:, 1].max() / 2)) * 1.03, 3), height=round(float(a[:, 1].max()), 3))
    keep = lambda m, p: cut(m, NEEDLES if k in CUT else LACE) if p == 'leaf' else m; mats[k] = {(m, p): keep(emit(f'{k}{m}{p}', (pic(NEEDLES, (.80, 1, 1)) if k in CUT else lacy(LACE)) if m == 'colour' and p == 'leaf' else wood(WORK + ('fir' if k == 'fir2' else k) + '_wood_a.png') if m == 'colour' else facing if m == 'facing' else white if m == 'open' else shade(1.0 if p == 'leaf' else 0.0)), p) for m in maps for p in ('wood', 'leaf')}
placed = []
def put(k, lod, x, z, yaw, sc, y=0.):
    for o, p in lib[k][lod]: q = bpy.data.objects.new('i', o.data); q.location = (x, y, z); q.rotation_euler = (0, 0, yaw); q.scale = (sc,) * 3; s.collection.objects.link(q); q.data.materials.clear(); q.data.materials.append(None); q.material_slots[0].link = 'OBJECT'; placed.append((q, k, p))
# tiles are laid out as 10 x 10 squares: column = side, row = kind; feet stand on the tile's lower edge
for r, k in enumerate(KINDS):
    h = info[k]['half']; sc = 4.6 / h; info[k]['half'] = round(h * 5 / 4.6, 3)
    for c in range(8): put(k, 0, c * 10 + 5, 70 - r * 10 + .4, -c * math.pi / 4, sc)
rs = np.random.default_rng(6); G = []                    # groves: 40 m wide strips, 2 tiles x 1 tile, 4 to a row, 3 rows
for i in range(12):
    row = 5 + i // 4; x0 = (i % 4) * 20; mix = [(.12, .34, .16, .21, .17), (.08, .24, .30, .21, .17), (.02, .07, .05, .49, .37), (.06, .28, .14, .29, .23)][i % 4]; w = 50.; sc = 20 / w; n = 34
    for j in range(n): d = rs.uniform(-1, 1); k = KINDS[rs.choice(5, p=mix)]; t = rs.uniform(.7, 1.1); e = max(0, 1 - (abs(j / (n - 1) * 2 - 1)) ** 4); put(k, 1, x0 + 2.2 + (j + rs.uniform(-.4, .4)) / (n - 1) * 15.6, 70 - row * 10 + .4 + (d + 1) * .4, rs.uniform(0, 6.28), sc * t * (.55 + .45 * e), y=d * 3 + 4)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 80; cam.location = (40, -60, 40); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.clip_end = 200; s.collection.objects.link(cam); s.camera = cam
s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.cycles.transparent_max_bounces = 200; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 8 * TILE; s.cycles.filter_width = 1.2; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'
lamp = bpy.data.objects.new('above', bpy.data.lights.new('above', 'SUN')); lamp.data.angle = math.radians(75); lamp.data.energy = math.pi; s.collection.objects.link(lamp)        # shines straight down
for m in [q for q in maps if not sys.argv[1:] or q in sys.argv[1:]]:      # one or more maps by name: only those are taken again
    for q, k, p in placed: q.material_slots[0].material = mats[k][(m, p)]
    s.view_settings.view_transform = 'Standard' if m == 'colour' else 'Raw'; s.cycles.samples = 8 if m == 'open' else 16; s.render.filepath = OUT + m + '.png'; bpy.ops.render.render(write_still=True)
from scipy import ndimage as nd
def spread(f):                                           # carry colour past the edges, so shrunken copies have no dark rim
    im = np.asarray(Image.open(OUT + f + '.png').convert('RGBA')).astype('f4'); a = im[..., 3]; i = nd.distance_transform_edt(a < 90, return_distances=False, return_indices=True); c = im[..., :3][i[0], i[1]]; return c, a
c, a = spread('colour'); n, _ = spread('facing'); h, _ = spread('shade'); o, _ = spread('open'); h[..., 0] = np.clip(h[..., 0] * .30 + (o[..., 0] / 255.) ** .8 * 255 * .85, 0, 255); u8 = lambda x: np.clip(x + .5, 0, 255).astype('u1')
Image.fromarray(np.dstack([u8(c), u8(a)]), 'RGBA').save(OUT + 'pic_a.png'); Image.fromarray(np.dstack([u8(n[..., :2]), u8(h[..., 0]), u8(h[..., 1])]), 'RGBA').save(OUT + 'pic_n.png'); json.dump(info, open(OUT + 'pictures.json', 'w')); print(info)
bg = Image.new('RGBA', (8 * TILE, 8 * TILE), (150, 155, 175, 255)); bg.alpha_composite(Image.open(OUT + 'pic_a.png')); bg.convert('RGB').resize((1400, 1400)).save(OUT + 'check.jpg')
