"""Real motion capture put on the magus's bones: every clip is turned to our skeleton, the feet are set to our leg length and floor, and the path is split into where
the body goes (the root) and how it moves. Written as one file the game searches while playing (motion matching), plus the arm gestures for casting.
Sources: CMU Graphics Lab motion capture database (free for all uses, credit asked).
Run: python tools/motion/build.py   (numpy)"""
import sys, os, json, glob as g_, numpy as np
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, R + '/tools/motion')
import glb
from glb import mul, rot
M = R + '/assets/raw/mocap/'; OUT = R + '/assets/work/magus/'; FPS = 30
K = json.load(open(os.environ.get('SKELETON', OUT + 'skeleton.json'))); BN = [b['name'] for b in K['bones']]; BI = {n: i for i, n in enumerate(BN)}; PAR = [b['parent'] for b in K['bones']]; AT = np.array([b['at'] for b in K['bones']]); END = np.array([b['end'] for b in K['bones']]); NB = 22
unit = lambda v: np.asarray(v, 'f8') / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
conj = lambda q: q * [-1, -1, -1, 1]
def from_axes(m):
    """3x3 with the new axes as columns -> quaternion"""
    t = np.trace(m)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(1 + m[i, i] - m[j, j] - m[k, k]) * 2; q = [0, 0, 0, 0]; q[i] = s / 4; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    return np.array(q)
def frame(d, side): d = unit(d); s = unit(side - d * (side @ d)); return np.stack([d, s, np.cross(d, s)], 1)
turn_to = lambda dt, st, ds, ss: from_axes(frame(ds, ss) @ frame(dt, st).T)                      # turn that carries our bone (direction dt, side st) onto theirs
def between(a, b): a, b = unit(a), unit(b); q = np.concatenate([np.cross(a, b), 1 + (a * b).sum(-1, keepdims=True)], -1); return unit(q)
def yaw_q(y): return np.stack([0 * y, np.sin(y / 2), 0 * y, np.cos(y / 2)], -1)

CMU = dict(pelvis='root', spine_01='lowerback', spine_02='upperback', spine_03='thorax', neck_01='lowerneck', head='head', **{a + s: q + b for s, q in (('_l', 'l'), ('_r', 'r')) for a, b in (('clavicle', 'clavicle'), ('upperarm', 'humerus'), ('lowerarm', 'radius'), ('hand', 'hand'), ('thigh', 'femur'), ('calf', 'tibia'), ('foot', 'foot'), ('ball', 'toes'))})
STY = dict(pelvis='Hips', spine_01='Chest', spine_02='Chest2', spine_03='Chest4', neck_01='Neck', head='Head', **{a + s: q + b for s, q in (('_l', 'Left'), ('_r', 'Right')) for a, b in (('clavicle', 'Collar'), ('upperarm', 'Shoulder'), ('lowerarm', 'Elbow'), ('hand', 'Wrist'), ('thigh', 'Hip'), ('calf', 'Knee'), ('foot', 'Ankle'), ('ball', 'Toe'))})
CHILD = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot'}

def smooth(x, w):
    k = np.hanning(w + 2)[1:-1]; k /= k.sum(); p = w // 2; return np.stack([np.convolve(np.pad(x[:, i], p, 'edge'), k, 'valid') for i in range(x.shape[1])], 1)

def smooth_on(x, w):
    """The same, but the ends run on at their own speed instead of slowing down."""
    p = min(w // 2, len(x) - 1); a, b = 2 * x[:1] - x[p:0:-1], 2 * x[-1:] - x[-2:-p - 2:-1]; k = np.hanning(2 * p + 3)[1:-1]; k /= k.sum(); y = np.concatenate([a, x, b]); return np.stack([np.convolve(y[:, i], k, 'valid') for i in range(x.shape[1])], 1)

def retarget(path):
    m = glb.load(path, FPS); G, X = glb.world(m); si = {n: i for i, n in enumerate(m['names'])}; MAP = STY if 'Hips' in si else CMU; src = {n: si[MAP[n]] for n in BN[:NB]}; so = m['offsets']; T = len(G); W = np.zeros((T, NB, 4))
    for n in BN[:NB]:
        i, b, s = BI[n], n[:-2], n[-2:]; side = 1. if s == '_l' else -1.
        if b in CHILD:
            dt = AT[BI[CHILD[b] + s]] - AT[i]; ds = so[src[CHILD[b] + s]]
            if 'arm' in b: hinge = np.cross(AT[BI['lowerarm' + s]] - AT[BI['upperarm' + s]], AT[BI['hand' + s]] - AT[BI['lowerarm' + s]]); A = turn_to(dt, hinge, ds, np.array([0, -side, 0.]))     # elbows fold forward, the same way on both bodies
            else: A = turn_to(dt, np.array([1., 0, 0]), ds, np.array([1., 0, 0]))
        elif b == 'hand': k = AT[BI['middle_01' + s]] - AT[i]; across = AT[BI['index_01' + s]] - AT[BI['pinky_01' + s]]; A = turn_to(k, across, np.array([side, 0, 0.]), np.array([0, 0, 1.]))
        else: A = np.array([0, 0, 0, 1.])
        W[:, i] = mul(G[:, src[n]], np.broadcast_to(A, (T, 4)))
    leg = lambda P, a, b, c: np.linalg.norm(P[b] - P[a]) + np.linalg.norm(P[c] - P[b])
    ours = leg(AT, BI['thigh_l'], BI['calf_l'], BI['foot_l']); theirs = np.linalg.norm(so[src['calf_l']]) + np.linalg.norm(so[src['foot_l']]); k = ours / theirs
    toes = np.stack([X[:, src['ball' + s]] for s in ('_l', '_r')], 1); floor = np.percentile(toes[..., 1].min(1), 8); ank = np.stack([X[:, src['foot' + s]] for s in ('_l', '_r')], 1); ah = np.percentile(ank[..., 1].min(1), 12)
    hip = X[:, src['pelvis']] * k; hip[:, 1] = (X[:, src['pelvis'], 1] - ah) * k + AT[BI['foot_l']][1]                      # hips carried at our leg length
    hip += rot(W[:, 0], np.broadcast_to(AT[0] - (AT[BI['thigh_l']] + AT[BI['thigh_r']]) / 2, hip.shape)) - k * rot(G[:, src['pelvis']], np.broadcast_to(-(so[src['thigh_l']] + so[src['thigh_r']]) / 2, hip.shape))
    P = fk(W, hip)
    for j, s in enumerate(('_l', '_r')):
        goal = ank[:, j] * k; goal[:, 1] = (ank[:, j, 1] - ah) * k + AT[BI['foot_l']][1]; reach(W, P, s, goal)
    P = fk(W, hip); foot = np.stack([P[:, BI['foot' + s]] for s in ('_l', '_r')], 1); ball = np.stack([P[:, BI['ball' + s]] for s in ('_l', '_r')], 1); v = np.linalg.norm(np.gradient(smooth(ball.reshape(T, -1), 5).reshape(T, 2, 3), axis=0), axis=-1) * FPS; con = (v < .42) & (ball[..., 1] < .085)
    for j in range(2):                                                                                                    # no single-frame flickers
        c = con[:, j].astype(float); con[:, j] = np.convolve(np.pad(c, 2, 'edge'), np.ones(5) / 5, 'valid') > .5
    return dict(W=W, hip=hip, contact=con, k=k)

def fk(W, hip):
    P = np.zeros((len(W), NB, 3)); P[:, 0] = hip
    for i in range(1, NB): p = PAR[i]; P[:, i] = P[:, p] + rot(W[:, p], np.broadcast_to(AT[i] - AT[p], hip.shape))
    return P
def reach(W, P, s, goal):
    """Bend a leg so its ankle is at goal, keeping the knee's plane."""
    a, b, c, e = (BI[n + s] for n in ('thigh', 'calf', 'foot', 'ball')); la, lb = np.linalg.norm(AT[b] - AT[a]), np.linalg.norm(AT[c] - AT[b]); d = goal - P[:, a]; L = np.clip(np.linalg.norm(d, axis=1), .3, (la + lb) * .9985); u = unit(d); knee = P[:, b] - P[:, a]; side = knee - u * (knee * u).sum(1, keepdims=True); fwd = rot(W[:, a], np.broadcast_to([0, 0, 1.], u.shape)); fwd = unit(fwd - u * (fwd * u).sum(1, keepdims=True)); w = np.clip(np.linalg.norm(side, axis=1, keepdims=True) / .05, 0, 1); side = unit(unit(side) * w + fwd * (1 - w) + 1e-6 * fwd)
    x = (la * la + L * L - lb * lb) / (2 * L); h = np.sqrt(np.maximum(la * la - x * x, 0)); K2 = P[:, a] + u * x[:, None] + side * h[:, None]; F = P[:, a] + u * L[:, None]
    W[:, a] = mul(between(knee, K2 - P[:, a]), W[:, a]); W[:, b] = mul(between(rot(W[:, b], np.broadcast_to(AT[c] - AT[b], u.shape)), F - K2), W[:, b])

def split(c, lying=False):
    """The path on the ground (smoothed) and the body relative to it, bones relative to their parents."""
    W, hip = c['W'], c['hip']; P = fk(W, hip); mid = (P[:, BI['spine_02']] * .5 + P[:, 0] * .5)[:, [0, 2]]; f = rot(W[:, 0], np.broadcast_to([0, 0, 1.], hip.shape)) + rot(W[:, BI['spine_02']], np.broadcast_to([0, 0, 1.], hip.shape)); n = len(W)
    if lying: up = rot(W[:, 0], np.broadcast_to([0, 1., 0], hip.shape)) + rot(W[:, BI['spine_02']], np.broadcast_to([0, 1., 0], hip.shape)); f = f - up * f[:, 1:2] * .5          # face down his head shows the way, on his back his feet do
    w1, w2 = min(15, n // 2 * 2 - 1), min(31, n // 2 * 2 - 1); root = smooth_on(mid, w1); f = smooth(unit(f[:, [0, 2]]), w2); yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 1])); q = conj(yaw_q(yaw)); L = np.zeros_like(W)
    for i in range(NB): L[:, i] = mul(q, W[:, i]) if i == 0 else mul(conj(W[:, PAR[i]]), W[:, i])
    h = rot(q, np.stack([hip[:, 0] - root[:, 0], hip[:, 1], hip[:, 2] - root[:, 1]], 1)); return dict(L=L, hip=h, root=root, yaw=yaw, contact=c['contact'])

def find(key): f = g_.glob(M + key + '-*_skeleton.glb') + g_.glob(M + key + '_skeleton.glb'); return f[0]
# clip, from s, to s, share of speed it is played at
WALK = [(f'16_{i:02d}', 0, 99) for i in (*range(11, 35), 47, 58)] + [('69_01', 0, 99), ('69_03', 0, 99), ('69_05', 0, 99), ('69_12', 0, 40), ('69_13', 0, 39), ('69_16', 0, 99), ('69_18', 0, 99)] + [(f'69_{i}', 0, 99) for i in (20, 22, 24, 26, 28, 31)] + [('69_36', 0, 24), ('69_42', 0, 24), ('69_48', 0, 24), ('69_52', 0, 99), ('69_59', 0, 99), ('69_56', 0, 99), ('104_30', .4, 11), ('104_32', .4, 12.7), ('82_09', 0, 99)]
RUN = [(f'16_{i:02d}', 0, 99) for i in (8, *range(35, 47), *range(48, 55), 57)] + [(f'09_{i:02d}', 0, 99) for i in (1, 3, 5, 8, 9, 11)] + [(f'35_{i}', 0, 99) for i in (17, 19, 20, 22, 24, 26)] + [(f'127_{i:02d}', 0, 99) for i in (3, 4, 5, 6, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19, 20)] + [(f'104_{i:02d}', 0, 99) for i in (6, 8, 9, 10, 53, 54, 55, 56, 57)] + [('143_02', 0, 99), ('143_03', 0, 99)]
# arm gestures: only the body above the hips is used, laid over whatever the legs do
CAST = [('120_03', 0, 99), ('120_04', 0, 60), ('81_10', 0, 99), ('56_08', 0, 99)]
GESTURES = dict(push=('81_10', 1.55, 3.6), fling=('120_04', 17.55, 18.45), raise_=('120_04', 19.95, 21.0))
# a run is recorded for barely a second at a time: the best stride of each is closed on itself and strung together, so he can keep running without a seam
STRIDES = ['35_17', '35_19', '35_20', '35_22', '35_26', '16_35']; TIMES = 6
def stride(c):
    from acts import loop
    y = np.unwrap(c['yaw']); m = y.mean(); c = {**c, 'yaw': y - m}; r = c['root'] - c['root'][0]; cs, sn = np.cos(m), np.sin(m); c['root'] = np.stack([r[:, 0] * cs - r[:, 1] * sn, r[:, 0] * sn + r[:, 1] * cs], 1)
    q, e, (i, j) = loop({k: v for k, v in c.items() if k != 'name'}, .6); n = j - i; step = np.array([0, c['root'][j, 1] - c['root'][i, 1]]); drift = np.linspace(0, 1, n + 1)[:-1, None] * [c['root'][j, 0] - c['root'][i, 0], 0]; root = q['root'] - q['root'][0] - drift; w = min(6, n // 3); yaw = q['yaw'] - np.linspace(0, 1, n + 1)[:-1] * (c['yaw'][j] - c['yaw'][i]); yaw = yaw - yaw.mean()
    print(f"stride {c['name']}: {n / FPS:.2f} s, {step[1] / n * FPS:.2f} m/s, seam {e:.3f}"); return dict(name=c['name'] + 'x', L=np.concatenate([q['L']] * TIMES), hip=np.concatenate([q['hip']] * TIMES), root=np.concatenate([root + step * k for k in range(TIMES)]), yaw=np.concatenate([yaw] * TIMES), contact=np.concatenate([q['contact']] * TIMES))
def write(clips):
    """Bones' turns as three 16-bit numbers each, the path in plain floats."""
    blob = bytearray(); rows = []; at = 0; keep = [c for c in clips if c['name'] not in {n for n, *_ in CAST}]; by = {c['name']: c for c in clips}
    for k, (n, a, b) in GESTURES.items(): c = by[n]; i, j = int(a * FPS), int(b * FPS); keep.append({**{q: v[i:j] for q, v in c.items() if q != 'name'}, 'name': k})
    for c in keep: rows.append([c['name'], at, len(c['L'])]); at += len(c['L'])
    cat = lambda k: np.concatenate([c[k] for c in keep]); q = cat('L').astype('f8'); q /= np.linalg.norm(q, axis=-1, keepdims=True); q *= np.where(q[..., 3:] < 0, -1, 1); parts = {}
    for name, a in (('turns', np.round(q[..., :3] * 32767).astype('i2')), ('hip', np.round(cat('hip') * 16384).astype('i2')), ('root', cat('root').astype('f4')), ('yaw', np.concatenate([np.unwrap(c['yaw']) for c in keep]).astype('f4')), ('contact', (cat('contact') @ [1, 2]).astype('u1'))):
        blob.extend(b'\0' * (-len(blob) % 4)); parts[name] = [len(blob), a.size, a.dtype.name]; blob.extend(np.ascontiguousarray(a).tobytes())
    d = R + '/public/assets/magus/'; os.makedirs(d, exist_ok=True); open(d + 'motion.bin', 'wb').write(blob); json.dump(dict(fps=FPS, frames=at, bones=NB, clips=rows, gestures=list(GESTURES), parts=parts), open(d + 'motion.json', 'w'), separators=(',', ':')); print('motion.bin', len(blob) >> 10, 'KB,', at, 'frames')
if __name__ == '__main__':
    clips = []; 
    for n, a, b in WALK + RUN + CAST:
        c = split(retarget(find(n))); T = len(c['L']); i, j = int(a * FPS), min(int(b * FPS), T); c = {k: v[i:j] for k, v in c.items()}; c['name'] = n; clips.append(c)
    clips += [stride(next(c for c in clips if c['name'] == n)) for n in STRIDES]
    print(len(clips), 'clips', sum(len(c['L']) for c in clips) / FPS, 's'); import pickle; pickle.dump(clips, open(OUT + 'clips.pkl', 'wb')); write(clips)
