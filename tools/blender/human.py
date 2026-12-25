"""A human body from the MakeHuman base mesh (CC0, shipped with the MPFB extension): age, build and features mixed from its scanned-and-sculpted targets.
Gives arrays in metres, Y up, facing +Z, with the game skeleton and skin weights."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gzip, json, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D = ROOT + '/assets/raw/mpfb/x/data/'

def base():
    V, VT, F, FT, G, g = [], [], [], [], [], ''
    for l in open(D + '3dobjs/base.obj'):
        k = l.split()
        if not k: continue
        if k[0] == 'v': V.append([float(x) for x in k[1:4]])
        elif k[0] == 'vt': VT.append([float(x) for x in k[1:3]])
        elif k[0] == 'g': g = k[1]
        elif k[0] == 'f': q = [x.split('/') for x in k[1:]]; F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 for x in q]); G.append(g)
    return np.array(V), np.array(VT), np.array(F), np.array(FT), np.array(G)

def target(name):
    a = np.array([[float(x) for x in l.split()] for l in gzip.open(D + 'targets/' + name + '.target.gz', 'rt') if l.strip() and l[0] != '#']).reshape(-1, 4); return a[:, 0].astype(int), a[:, 1:]

def shape(V, age=.72, muscle='averagemuscle', weight='averageweight', tall=.55, features={}):
    """age 0 = 25 years, 1 = 90 years; tall 0..1 above average; features: target -> strength (l-/r- pairs may be written once as '*-')."""
    V = V.copy(); mix = {'macrodetails/caucasian-male-young': 1 - age, 'macrodetails/caucasian-male-old': age}
    for a, k in (('young', 1 - age), ('old', age)): mix[f'macrodetails/universal-male-{a}-{muscle}-{weight}'] = k; mix[f'macrodetails/height/male-{a}-{muscle}-{weight}-maxheight'] = k * tall
    for n, k in features.items():
        d, f = n.split('/')
        for m in ([f] if '*' not in f else [f.replace('*', s) for s in 'lr']): mix[f'{d}/{m}'] = k
    for n, k in mix.items():
        if k: i, d = target(n); V[i] += d * k
    return V

def skeleton(V, F, G):
    """name -> (head, tail, parent), places taken from the joint markers inside the mesh."""
    r = json.load(open(D + 'rigs/standard/rig.game_engine.json')); r = r.get('bones', r); B = {}
    vg = json.load(open(D + 'mesh_metadata/basemesh_vertex_groups.json')); cube = lambda n: np.mean([V[a:b + 1].mean(0) for a, b in vg[n]], 0)
    def at(q):
        s = q.get('strategy', '')
        if s == 'CUBE': return cube(q['cube_name'])
        if s == 'MEAN': return V[q['vertex_indices']].mean(0)
        if s == 'VERTEX': return V[q['vertex_index']]
        x, y, z = q['default_position']; return np.array([x, z, -y]) * 10
    for n, b in r.items(): B[n] = (at(b['head']), at(b['tail']), b['parent'] or None)
    return B

def weights(n, names):
    w = json.load(open(D + 'rigs/standard/weights.game_engine.json'))['weights']; W = np.zeros((n, len(names)))
    for k, q in w.items():
        if k in names:
            q = np.array(q); i = q[:, 0].astype(int); ok = i < n; W[i[ok], names.index(k)] = q[ok, 1]
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)

FACE = {'nose/nose-hump-incr': .55, 'nose/nose-scale-vert-incr': .35, 'nose/nose-point-down': .30, 'nose/nose-scale-depth-incr': .30, 'nose/nose-width2-decr': .25, 'cheek/*-cheek-bones-incr': .75, 'cheek/*-cheek-volume-decr': .55, 'cheek/*-cheek-inner-decr': .35, 'chin/chin-prominent-incr': .25, 'chin/chin-bones-incr': .30,
        'eyebrows/eyebrows-trans-down': .45, 'eyebrows/eyebrows-trans-forward': .45, 'eyebrows/eyebrows-angle-down': .15, 'eyes/*-eye-eyefold-down': .30, 'eyes/*-eye-bag-incr': .35, 'forehead/forehead-scale-vert-incr': .25, 'forehead/forehead-temple-decr': .35, 'mouth/mouth-angles-down': .25, 'mouth/mouth-scale-horiz-decr': .15, 'head/head-rectangular': .35, 'head/head-fat-decr': .45, 'neck/neck-scale-horiz-decr': .15, 'ears/*-ear-scale-incr': .30, 'hands/*-hand-fingers-length-incr': .30, 'hands/*-hand-fingers-diameter-decr': .25}

if __name__ == '__main__':
    from lib import *
    V, VT, F, FT, G = base(); V = shape(V, .70, 'averagemuscle', 'averageweight', .75, FACE); V = V * .1; V[:, 1] -= V[:13380, 1].min(); B = skeleton(V * 10, F, G); print('height', V[:13380, 1].max(), {k: np.round(np.array(v[0]) / 10, 3).tolist() for k, v in B.items() if k in ('pelvis', 'head', 'hand_l', 'foot_l', 'upperarm_l', 'lowerarm_l')}); fresh()
    keep = np.isin(G, ['body', 'helper-l-eye', 'helper-r-eye']); f = F[keep]; T = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); o = obj('body', V.astype('f4'), None, T); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; o.data.materials.append(material('skin', color=(.62, .42, .33), rough=.55))
    S = '/tmp/claude-0/s/424807734066/scratchpad/shots/'; h = V[:13380, 1].max(); look(S + 'm_body.png', [o], azs=(20,), el=4, size=(420, 760), samples=10, dist=2.4, threads=1); look(S + 'm_face.png', [o], azs=(35,), el=2, size=(620, 760), samples=14, at=(0, -.02, h - .13), r=.17, dist=3.6, threads=1, sun=(3, (.9, 0, .9)))
