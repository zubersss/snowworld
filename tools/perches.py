"""Places where a bird can sit, taken from the finished meshes: stout, nearly level limbs, the tips of firs, ridges and chimneys, posts, the idol, stones and stumps.
Writes public/assets/beasts/perches.json. For things: [x, y, z, heading along the limb, how much it sways], in the thing's own space at size 1. For houses: in the valley.
Run: python tools/perches.py      (numpy, scipy)"""
import json, math, os
import numpy as np
from scipy.spatial import cKDTree
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WORK = ROOT + '/assets/work/models/'; OUT = ROOT + '/public/assets/beasts/'; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(4)
def read(f):
    raw = open(f, 'rb').read(); jl = int.from_bytes(raw[12:16], 'little'); g = json.loads(raw[20:20 + jl]); b = np.frombuffer(raw, 'u1', offset=28 + jl); out = {}
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]); r = np.frombuffer(b[o:o + a['count'] * c * t.itemsize].tobytes(), t).reshape(-1, c); return r / 255 if a.get('normalized') and t.itemsize == 1 else r
    for n in g['nodes']:
        if 'mesh' in n: p = g['meshes'][n['mesh']]['primitives'][0]; A = p['attributes']; out[n['name']] = (acc(A['POSITION']), acc(A['NORMAL']), acc(A['COLOR_0']) if 'COLOR_0' in A else None, acc(p['indices']).reshape(-1, 3).astype(int))
    return out
def spread(P, gap, most):
    keep = []
    for i in rng.permutation(len(P)):
        if all(np.linalg.norm(P[i] - P[j]) > gap for j in keep): keep.append(i)
        if len(keep) >= most: break
    return keep
def limbs(P, N, C, T, low, gap, most, thick=(.11, 1.01)):
    """Tops of level limbs, thick enough to carry a bird, with air above them."""
    c = P[T].mean(1); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); r = C[T][:, :, 3].mean(1); f = C[T][:, :, 1].mean(1); tree = cKDTree(c); ok = np.nonzero((n[:, 1] > .7) & (r > thick[0]) & (r < thick[1]) & (c[:, 1] > low))[0]; q = []; h = []; w = []
    for i in rng.permutation(ok)[:16000]:
        near = c[tree.query_ball_point(c[i], .45)]
        if len(near) < 12: continue
        m = near - near.mean(0); e, E = np.linalg.eigh(m.T @ m); d = E[:, 2]
        if e[2] < 3 * e[1] or abs(d[1]) > .5: continue      # a limb, not a fork, and nearly level
        above = c[tree.query_ball_point(c[i] + [0, .42, 0], .24)]
        if len(above) > 6: continue
        q.append([c[i][0], c[i][1], c[i][2]]); h.append(math.atan2(d[0], d[2])); w.append(f[i])
    if not q: return []
    q = np.array(q); return [[round(float(v), 3) for v in (*q[i], h[i], w[i])] for i in spread(q, gap, most)]
def top(P, r=.10): i = P[:, 1].argmax(); return [round(float(v), 3) for v in (P[i][0], P[i][1] - .02, P[i][2], rng.uniform(0, 6.28), .4)]
out = {}
for k, low in (('hero', 2.2), ('oak', 2.6), ('ash', 3.), ('maple', 2.6)):
    m = read(WORK + k + '.glb'); n = next(x for x in (f'{k}_wood0', f'{k}_wood_0', f'{k}_0', *m) if x in m); print(k, list(m)[:4], [round(float(v), 2) for v in m[n][0].max(0)]); out[k] = limbs(*m[n], low, 1.1 if k == 'hero' else .9, 70 if k == 'hero' else 46)
for k in ('fir', 'fir2'): m = read(WORK + k + '.glb'); n = next(x for x in m if x.endswith('0')); out[k] = [top(m[n][0])]
for f, ks in (('lamps', ['post']), ('relics', ['idol']), ('deadwood', ['stump0', 'root0', 'root1']), ('stones', [f'rockA{i}' for i in range(6)] + [f'rockB{i}' for i in range(7)])):
    m = read(WORK + f + '.glb')
    for k in ks:
        if f'{k}_0' not in m: print('no', k, list(m)[:5]); continue
        P, N, C, T = m[f'{k}_0']; Q = P[(N[:, 1] > .75) & (P[:, 1] > P[:, 1].max() * (.9 if f != 'stones' else .8))]; i = spread(Q, .35, 3 if f != 'stones' else 4); out[{'stump0': 'stump'}.get(k, k)] = [[round(float(v), 3) for v in (*Q[j], rng.uniform(0, 6.28), 0)] for j in i]
# ridges, eaves and chimneys, where the houses stand
place = json.load(open(ROOT + '/public/assets/scene/place.json')); m = read(WORK + 'houses.glb'); roofs = []; print(list(m))
for h in place['houses']:
    P, N, C, T = m[h['kind'] + '0'] if h['kind'] + '0' in m else m[h['kind'] + '_0']; a = -h['turn'] * math.pi / 180; Q = P * h['scale']; c, s = math.cos(a), math.sin(a); W = np.stack([Q[:, 0] * c + Q[:, 2] * s + h['at'][0], Q[:, 1] + h['y'], Q[:, 2] * c - Q[:, 0] * s + h['at'][1]], 1); up = N[:, 1] > .25; hi_ = Q[:, 1].max(); g = {}
    for i in np.nonzero(up)[0]:                              # the highest place in every half metre of the house's length: the ridge
        j = round(Q[i][0] / .5)
        if j not in g or Q[i][1] > Q[g[j]][1]: g[j] = i
    R = [i for i in g.values() if Q[i][1] > hi_ * .72]; roofs.append([[round(float(v), 3) for v in (*W[i], a + math.pi / 2)] for i in sorted(R, key=lambda i: Q[i][0])]); print(h['kind'], len(R), 'ridge height', round(float(hi_), 2))
json.dump(dict(things=out, roofs=roofs), open(OUT + 'perches.json', 'w'), separators=(',', ':')); print({k: len(v) for k, v in out.items()}, os.path.getsize(OUT + 'perches.json') // 1024, 'KB')
