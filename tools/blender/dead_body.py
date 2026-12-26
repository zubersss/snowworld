"""The four kinds of the dead: bodies from the MakeHuman base mesh (CC0), starved, long in the arm and clawed. Same bones as the magus, other lengths.
Run: python tools/blender/dead_body.py          (writes assets/work/dead/<kind>_skeleton.json, needs only numpy)
     python tools/blender/dead_body.py look out.png   (test pictures, needs bpy)"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path[:0] = [HERE, os.path.dirname(HERE) + '/motion', os.path.dirname(HERE)]
import json, numpy as np
import human
from motion.skeleton import ORDER
OUT = ROOT + '/assets/work/dead/'; N = 13380
unit = lambda v: np.asarray(v, 'f8') / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
KIND = {
    'walker': dict(tall=1.80, mix={'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-minmuscle-minweight': .85, 'macrodetails/universal-male-old-averagemuscle-minweight': .15, 'cheek/*-cheek-volume-decr': 1.0, 'cheek/*-cheek-inner-decr': 1.0, 'cheek/*-cheek-bones-incr': .9, 'head/head-fat-decr': 1, 'head/head-age-incr': .8, 'eyes/*-eye-trans-in': .15, 'eyes/*-eye-push1-in': .8, 'eyes/*-eye-push2-in': .8, 'eyes/*-eye-bag-in': .8, 'eyebrows/eyebrows-trans-forward': .35, 'eyebrows/eyebrows-trans-down': .3, 'nose/nose-scale-depth-decr': .5, 'nose/nose-width2-decr': .7, 'expression/units/caucasian/mouth-open': .55, 'neck/neck-scale-horiz-decr': .5, 'arms/*-lowerarm-fat-decr': .8, 'arms/*-upperarm-fat-decr': .8, 'legs/*-lowerleg-fat-decr': .5},
        long=dict(upperarm=1.03, lowerarm=1.09, hand=1.08, f1=1.12, f2=1.16, f3=1.45), thin=.90),
    # bare, starved and frozen: the oldest, thinnest body there is
    'husk': dict(tall=1.80, mix={'macrodetails/caucasian-male-old': 1, 'head/head-scale-horiz-incr': .35, 'head/head-scale-vert-incr': .30, 'head/head-scale-depth-incr': .35, 'macrodetails/universal-male-old-minmuscle-minweight': 1.0, 'cheek/*-cheek-volume-decr': 1.0, 'cheek/*-cheek-inner-decr': .9, 'cheek/*-cheek-bones-incr': 1.0, 'head/head-fat-decr': 1, 'head/head-age-incr': 1, 'eyes/*-eye-push1-in': 1, 'eyes/*-eye-push2-in': 1, 'eyes/*-eye-bag-in': 1, 'eyebrows/eyebrows-trans-forward': .35, 'eyebrows/eyebrows-trans-down': .3, 'nose/nose-scale-depth-decr': 1, 'nose/nose-width2-decr': 1, 'expression/units/caucasian/mouth-open': .60, 'neck/neck-scale-horiz-decr': .5, 'arms/*-lowerarm-fat-decr': 1, 'arms/*-upperarm-fat-decr': 1, 'legs/*-lowerleg-fat-decr': .35},
        long=dict(upperarm=1.04, lowerarm=1.10, hand=1.07, f1=1.10, f2=1.15, f3=1.40), thin=.86),
    # bare and whole: it died last week. Lean and strong, the jaw hanging
    'runner': dict(tall=1.84, mix={'macrodetails/caucasian-male-young': .7, 'macrodetails/caucasian-male-old': .3, 'macrodetails/universal-male-young-maxmuscle-minweight': .55, 'macrodetails/universal-male-young-averagemuscle-minweight': .45, 'head/head-scale-horiz-incr': .30, 'head/head-scale-vert-incr': .30, 'head/head-scale-depth-incr': .35, 'cheek/*-cheek-volume-decr': .6, 'cheek/*-cheek-inner-decr': .4, 'cheek/*-cheek-bones-incr': .8, 'head/head-fat-decr': .9, 'eyes/*-eye-push1-in': .8, 'eyes/*-eye-push2-in': .8, 'eyes/*-eye-bag-in': .7, 'eyebrows/eyebrows-trans-forward': .25, 'eyebrows/eyebrows-trans-down': .3, 'nose/nose-scale-depth-decr': .7, 'nose/nose-width2-decr': .8, 'expression/units/caucasian/mouth-open': .75},
        long=dict(upperarm=1.01, lowerarm=1.04, hand=1.04, f1=1.04, f2=1.07, f3=1.25), thin=.95),
    'wraith': dict(tall=1.68, mix={'macrodetails/caucasian-female-old': .75, 'macrodetails/caucasian-female-young': .25, 'macrodetails/universal-female-old-minmuscle-minweight': 1, 'cheek/*-cheek-volume-decr': .7, 'cheek/*-cheek-inner-decr': .35, 'cheek/*-cheek-bones-incr': .9, 'head/head-fat-decr': 1, 'eyes/*-eye-push1-in': 1, 'eyes/*-eye-push2-in': 1, 'eyes/*-eye-bag-in': 1, 'expression/units/caucasian/mouth-open': .45, 'neck/neck-scale-horiz-decr': .4, 'arms/*-lowerarm-fat-decr': 1, 'arms/*-upperarm-fat-decr': 1, 'arms/*-upperarm-scale-horiz-decr': .5},
        long=dict(upperarm=1.03, lowerarm=1.10, hand=1.08, f1=1.12, f2=1.18, f3=1.45), thin=.86)}

def make(kind):
    """V in metres with feet on the ground, quads, groups, skin weights, bone places, parents, bone ends"""
    K = KIND[kind]; V, VT, F, FT, G = human.base(); V = V.copy()
    for n, k in K['mix'].items():
        d, f = n.rsplit('/', 1)
        for m in ([f] if '*' not in f else [f.replace('*', s) for s in 'lr']):
            p = f"{human.D}targets/{d}/{m}.target.gz"
            if not os.path.exists(p): print('no target', d, m); continue
            i, q = human.target(f'{d}/{m}'); V[i] += q * k
    g = V[:N, 1].min(); k = K['tall'] / (V[:N, 1].max() - g); B = human.skeleton(V, F, G); fit = lambda p: (np.asarray(p) - [0, g, 0]) * k; V = fit(V); at = np.array([fit(B[n][0]) for n in ORDER]); end = np.array([fit(B[n][1]) for n in ORDER]); par = [ORDER.index(B[n][2]) if B[n][2] in ORDER else -1 for n in ORDER]
    W = np.zeros((len(V), len(ORDER))); W[:N] = human.weights(N, ORDER); eyes = np.unique(F[np.isin(G, ['helper-l-eye', 'helper-r-eye'])]); W[eyes, ORDER.index('head')] = 1; teeth = np.unique(F[np.isin(G, ['helper-upper-teeth', 'helper-lower-teeth', 'helper-tongue'])]); W[teeth, ORDER.index('head')] = 1
    # longer bones, thinner fingers that end in points
    L = K['long']; d = unit(end - at); s = np.ones(len(ORDER)); c = np.ones(len(ORDER))
    for i, n in enumerate(ORDER):
        for q in ('upperarm', 'lowerarm', 'hand'): 
            if n.startswith(q): s[i] = L[q]
        for j in '123':
            if f'_0{j}_' in n: s[i] = L['f' + j] if not n.startswith('thumb') else 1 + (L['f' + j] - 1) * .6; c[i] = K['thin']
        if n.startswith('hand'): c[i] = .5 + .5 * K['thin']
        if n.startswith('lowerarm'): c[i] = .94
    P = at.copy(); E = end.copy(); out = np.zeros_like(V)
    for i, p in enumerate(par):
        if p >= 0: o = at[i] - at[p]; a = o @ d[p]; P[i] = P[p] + d[p] * a * s[p] + (o - d[p] * a) * (c[p] if '_0' in ORDER[p] else 1)
        E[i] = P[i] + (end[i] - at[i]) * s[i]
    for i, n in enumerate(ORDER):
        w = W[:, i]; q = w > 0; o = V[q] - at[i]; a = o @ d[i]; r = o - a[:, None] * d[i]; k = np.full(len(a), c[i]); add = 0
        if '_03_' in n:
            t = np.clip(a / np.linalg.norm(end[i] - at[i]), 0, 1.25); k = c[i] * (1 - .78 * np.clip((t - .25) / .95, 0, 1) ** 1.1); side = n[-2:]; h, m, x, y = (ORDER.index(b + side) for b in ('hand', 'middle_01', 'index_01', 'pinky_01')); palm = unit(np.cross(unit(at[m] - at[h]), unit(at[x] - at[y]))) * (1 if side == '_l' else -1); add = palm * (np.clip(t, 0, 1.3) ** 2 * .009)[:, None]
        out[q] += w[q, None] * (P[i] + d[i] * (a * s[i])[:, None] + r * k[:, None] + add)
    none = W.sum(1) == 0; out[none] = V[none]; return out, VT, F, FT, G, W, P, par, E

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); body = {k: make(k) for k in KIND}
    for k, (V, VT, F, FT, G, W, at, par, end) in body.items():
        json.dump(dict(tall=KIND[k]['tall'], bones=[dict(name=n, parent=par[i], at=np.round(at[i], 5).tolist(), end=np.round(end[i], 5).tolist()) for i, n in enumerate(ORDER)]), open(f'{OUT}{k}_skeleton.json', 'w')); print(k, 'arm', round(float(np.linalg.norm(at[ORDER.index('hand_l')] - at[ORDER.index('upperarm_l')])), 3), 'hand', round(float(np.linalg.norm(end[ORDER.index('middle_03_l')] - at[ORDER.index('hand_l')])), 3))
    if len(sys.argv) > 2:
        from lib import *; fresh(); obs = []
        for j, (k, (V, VT, F, FT, G, W, at, par, end)) in enumerate(body.items()):
            f = F[np.isin(G, ['body', 'helper-l-eye', 'helper-r-eye', 'helper-upper-teeth', 'helper-lower-teeth'])]; o = obj(k, (V + [j * 1.5, 0, 0]).astype('f4'), None, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; o.data.materials.append(material(k, color=(.4, .36, .32), rough=.6)); obs.append(o)
        out = sys.argv[2]; look(out, obs, azs=(20,), el=4, size=(900, 620), samples=10, dist=2.2)
        for j, k in enumerate(body): look(out.replace('.png', f'_{k}.png'), obs, azs=(28,), el=2, size=(460, 520), samples=12, at=(j * 1.5, -.02, body[k][0][:N, 1].max() - .14), r=.16, dist=4.2)
        h = body['walker'][6][ORDER.index('middle_01_l')]; look(out.replace('.png', '_hand.png'), obs, azs=(0,), el=30, size=(460, 520), samples=12, at=(h[0], -h[2], h[1] - .04), r=.15, dist=4.2)
