"""What gives light in the valley: a wooden lantern and a ring of fire stones (scans from Poly Haven, CC0), the crooked poles the lanterns hang from
and the burnt wood in the fire, both cut from the scanned branches. 4 detail levels each. In the vertex colours alpha 0 marks what glows (glass, embers).
Run: python tools/blender/lamps.py   (bpy, numpy, scipy)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
def turned(P, axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); M = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]; return (P @ np.array(M).T).astype('f4')
def part(P, U, T, n, ao, glow=0., snow=0.):
    p, u, q = arrays(reduce(obj('s', P, U, T), n, 1e-4)); return dict(P=p, N=normals(p, q), U=u, T=q, C=np.c_[ao(p), np.zeros(len(p)), np.full(len(p), snow), np.full(len(p), 1. - glow)])
def lantern():
    out = {}; L = load('wooden_lantern_01'); wood = [q for q in L if 'glass' not in q[1]]; glass = [q for q in L if 'glass' in q[1]]; k = 1.15; hang = np.array([0, .52 * k, 0], 'f4')      # it hangs from its handle
    for lod, n in enumerate(((3000, 800, 500), (900, 260, 160), (260, 80, 60), (60, 24, 0))):
        ms = [part(P * k - hang, U, T, m, lambda p: np.clip(.55 + (p[:, 1] + .6) * .8, 0, 1)) for (_, _, P, U, T), m in zip(wood, n) if m]; out[f'lantern_{lod}'] = stack(ms + [part(P * k - hang, U * 0 + .5, T, 99, lambda p: np.ones(len(p)), 1.) for _, _, P, U, T in glass])
    return out
B = {n[-1]: (P, U, T) for n, _, P, U, T in load('dry_branches_medium_01')}
def straight(key, scale, thick):
    P, U, T = B[key]; c = np.median(P, 0); P = P - c; e, V = np.linalg.eigh(np.cov(P.T)); P = P @ V[:, ::-1]; P = P[:, [1, 0, 2]] * [thick, scale, thick]; P[:, 1] -= P[:, 1].min(); return P.astype('f4'), U, (T if np.linalg.det(V[:, ::-1][:, [1, 0, 2]]) > 0 else T[:, ::-1])
def posts():
    out = {}; up = straight('b', 2.55, 1.35); arm = straight('c', .95, .75)
    foot = up[0][(up[0][:, 1] > 2.05) & (up[0][:, 1] < 2.35)].mean(0)
    for lod, n in enumerate(((2600, 900), (900, 300), (260, 90), (60, 24))):
        a = turned(arm[0], 'z', -78) + [foot[0] - .12, 2.18, foot[2]]; out[f'post_{lod}'] = stack([part(up[0] - [0, .25, 0], up[1], up[2], n[0], lambda p: np.clip(.5 + p[:, 1] / 1.2, 0, 1)), part(a.astype('f4'), arm[1], arm[2], n[1], lambda p: np.full(len(p), .9))])
    tip = a[a[:, 0] > a[:, 0].max() - .10].mean(0); print('LANTERN HANGS AT', tip.round(3)); return out
def pit():
    out = {}; _, _, P, U, T = load('stone_fire_pit')[0]
    for lod, n in enumerate((3800, 1300, 420, 100)): out[f'pit_{lod}'] = part(P + [0, .10, 0], U, T, n, lambda p: np.clip(.35 + (np.hypot(p[:, 0], p[:, 2]) - .35) * 1.6, .15, 1))
    logs = [('a', .78, .62, 62, 20), ('b', .92, .70, 66, 95), ('c', .84, .95, 60, 170), ('b', .80, .75, 64, 235), ('a', .70, .55, 58, 300)]; near = lambda p: np.clip(.35 + p[:, 1] * 1.2, 0, 1)
    for lod, n in enumerate((900, 320, 110, 30)):
        ms = []
        for key, l, thick, lean, way in logs:
            P, U, T = straight(key, l, thick); P = turned(P - [0, l * .5, 0], 'z', lean) + [.10, .20, 0]; P = turned(P, 'y', way).astype('f4'); m = part(P, U, T, n, near); heat = np.clip(1.25 - np.hypot(m['P'][:, 0], m['P'][:, 2]) / .34, 0, 1); m['C'][:, 3] = 1 - heat; ms.append(m)
        out[f'burnt_{lod}'] = stack(ms)
    return out
if __name__ == '__main__':
    fresh(); out = {**lantern(), **posts(), **pit()}; write_glb(WORK + 'lamps.glb', out); [print(k, v['P'].min(0).round(2), v['P'].max(0).round(2)) for k, v in out.items() if k[-1] == '0']
    if len(sys.argv) > 1:
        fresh(); T = {'lantern': 'wooden_lantern_01', 'post': 'dry_branches_medium_01', 'pit': 'stone_fire_pit', 'burnt': 'dry_branches_medium_01'}; obs = []
        for i, k in enumerate(('post', 'pit', 'burnt', 'lantern')):
            for l in (0, 2): q = out[f'{k}_{l}']; o = obj(k, q['P'], q['U'], q['T']); o.data.materials.append(material(k + 'm', diff=f'{RAW}{T[k]}/textures/{T[k]}_diff_2k.jpg')); o.location = ((0, 1.8, 1.8, 3.3)[i], -l * 1.0, 1 if k == 'lantern' else 0); obs.append(o)
        look(sys.argv[1], obs, azs=(15,), size=(1000, 620), samples=8, dist=1.9, el=14)
