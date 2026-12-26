"""Puts the dead together: tears the draped cloth, winds the bindings, hangs loose rags, and writes 4 detail levels that ride on the bones.
Run after dead.py drape: python tools/blender/dead_build.py walker|wraith|husk|runner [look out.png]      (-> public/assets/dead/<kind>.bin + .json)"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE) + '/motion', os.path.dirname(HERE)]
import json
from dead import *
from magus_build import nearest, undo, four, shade, BVHTree
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
r = np.random.default_rng(12); N = dead_body.N; NB = len(NAMES); GRID = {}
WOOL, LINEN, SKIN, EYE, HAIR, MOUTH = range(6)
SIDE = lambda s: [i for i, n in enumerate(NAMES) if n.endswith('_' + s) and any(k in n for k in ('arm', 'hand', 'clavicle', *FING))]; LEGS = [i for i, n in enumerate(NAMES) if any(k in n for k in ('thigh', 'calf', 'foot', 'ball'))]; ARMS = SIDE('l') + SIDE('r')
def noise1(n, period, seed, closed=True):
    q = np.random.default_rng(seed).random(max(3, round(n / period))); q = np.r_[q, q[:1]] if closed else np.r_[q, q[-1:]]; x = np.arange(n) / n * (len(q) - 1); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); return q[i] * (1 - f) + q[i + 1] * f
def tear(A, deep, width, seed, closed=True, least=0.):
    """Cuts a hem into rags: every few columns another length, with slits running up between them. Returns points, triangles, distance from the edge, and row share per point."""
    h, w = A.shape[:2]; q = np.random.default_rng(seed); L = np.zeros(w); i = 0; edges = []
    while i < w: n = int(q.integers(*width)); n = min(n, w - i); a = q.random() ** 1.5 * deep; x = (np.arange(n) + .5) / n; L[i:i + n] = a + deep * .30 * np.abs(x - q.uniform(.3, .7)) + q.normal(0, .006, n) * deep * 3; edges.append(i); i += n
    L = np.clip(L + least, 0, .92); slit = np.zeros(w)
    for e in edges: slit[e] = L[e] + q.uniform(.03, .30) * deep
    keep = np.arange(h)[:, None] / (h - 1); end = 1 - np.maximum(L, 0)[None]; F = grid(w, h, closed); fi = F // w; fc = np.where((F % w).max(1) - (F % w).min(1) > 1, w - 1, (F % w).min(1)); ok = (fi.max(1) / (h - 1)) <= end[0][fc] + .5 / h; ok &= ~((slit[fc] > 0) & (fi.max(1) / (h - 1) > 1 - slit[fc]))
    F = F[ok]; P = A.reshape(-1, 3).copy(); return P, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]), (end - keep).reshape(-1), np.broadcast_to(keep, (h, w)).reshape(-1)
def holes(P, T, n, size, seed, where=None):
    q = np.random.default_rng(seed); c = P[q.choice(len(P) if where is None else np.nonzero(where)[0], n)]; m = P[T].mean(1); ok = np.ones(len(T), bool)
    for x in c: s = q.uniform(.4, 1) * size; ok &= ~(np.abs((m - x) @ np.diag([1, .45, 1])).max(1) < s * (.7 + .5 * q.random(len(T))))
    return T[ok]
def ribbon(root, d0, length, width, seg, out, seed, droop=1.):
    """a loose strip of cloth hanging from a point: it leaves the body along out and falls"""
    q = np.random.default_rng(seed); t = np.linspace(0, 1, seg + 1); side = unit(np.cross(out, [0, 1., 0]) + q.normal(0, .25, 3)); c = np.array(root) + np.array(out)[None] * (np.sin(t * 1.5) * .035)[:, None] + np.array([0, -1., 0])[None] * (t * length * droop)[:, None] + np.array(d0)[None] * (t * length)[:, None] + side * (np.sin(t * q.uniform(3, 7) + q.uniform(0, 6)) * .012 * t)[:, None]
    tw = q.uniform(-1.1, 1.1) * t; s = side * np.cos(tw)[:, None] + np.array(out) * np.sin(tw)[:, None]; w = width * (1 - .75 * t ** 1.6) * (1 + .25 * np.sin(t * 9 + seed)); P = np.stack([c - s * w[:, None] / 2, c + s * w[:, None] / 2], 1).reshape(-1, 3); i = np.arange(seg) * 2; T = np.concatenate([np.stack([i, i + 1, i + 2], 1), np.stack([i + 2, i + 1, i + 3], 1)]); return P, T, np.repeat(t, 2), np.stack([np.tile([0, width], seg + 1), np.repeat(t * length, 2)], 1)
def wound(X, path, front, nu, nv, turns, thick, seed, room=.003):
    """A bandage wound along a limb: overlapping turns, slightly crooked, with loose edges."""
    ph = np.random.default_rng(seed).uniform(0, 6, 4); saw = lambda x: (x % 1)
    A, L = tube(X, path, front, nu, nv, lambda t, th: room + thick * (.35 + .9 * saw(t * turns + th / (2 * np.pi) + .10 * np.sin(th * 2 + ph[0]) + .12 * np.sin(t * 9 + ph[1])) ** 1.5) + .0015 * np.sin(th * 5 + t * 40), .02); return A, L

def piece(name, P, T, U, kind, colour, w, loose, level=(1, .34, .11, .035), ao=None): return dict(name=name, P=np.asarray(P, 'f8'), T=np.asarray(T, int), U=np.asarray(U, 'f8'), kind=np.full(len(P), kind, 'f4') if np.isscalar(kind) else kind, col=np.broadcast_to(colour, (len(P), 3)).copy(), w=w, loose=np.broadcast_to(loose, len(P)).copy(), level=level, ao=ao, halo=np.zeros(len(P)))
def gridUV(A, closed): h, w = A.shape[:2]; lu = np.linalg.norm(np.diff(A, axis=1), axis=2).mean(); lv = np.linalg.norm(np.diff(A, axis=0), axis=2).mean(); i, j = np.meshgrid(np.arange(w), np.arange(h)); return np.stack([i.ravel() * lu, j.ravel() * lv], 1)
def opened(A): return np.concatenate([A, A[:, :1]], 1)              # the seam column twice, so the weave does not run backwards there

def walker():
    """The one in the hood: heavy dark rags, hunched, the arms hanging."""
    B = stand('walker'); D, W, P, F, G, FT, VT = (B[k] for k in ('D', 'W', 'P', 'F', 'G', 'FT', 'VT')); J = lambda n: P[IX[n]]; X = D[:N]; C = {k: np.load(f'{OUT}w_{k}.npz')['P'].astype('f8') for k in ('leg_l', 'leg_r', 'tunic', 'sleeve_l', 'sleeve_r', 'shawl', 'scarf', 'hood')}; out = []; one = np.eye(NB)
    def bones(p, ban=(), k=14): w = nearest(D[:N], np.where(np.isin(np.arange(NB), ban), 0, W[:N]) + 1e-9, p, k); return w / w.sum(1, keepdims=True)
    part = lambda *k: X[W[:N][:, [i for i, n in enumerate(NAMES) if any(s in n for s in k)]].sum(1) > .5]
    fingers = [i for i, n in enumerate(NAMES) if any(k in n for k in FING)]
    DARK, BROWN, GREY, PALE = np.array([.026, .025, .027]), np.array([.036, .031, .028]), np.array([.034, .034, .036]), np.array([.066, .060, .052])
    for s in 'lr':
        A = opened(C['leg_' + s]); q, T, e, row = tear(A, .0, (3, 6), 5 + ord(s), False); out.append(piece('leg_' + s, q, T, gridUV(A, False), WOOL, BROWN, bones(q, ARMS), .10 * np.sin(np.pi * np.clip(row, 0, 1))))
        A = opened(C['sleeve_' + s]); q, T, e, row = tear(A, .42, (4, 11), 31 + ord(s), False); out.append(piece('sleeve_' + s, q, T, gridUV(A, False), WOOL, GREY, bones(q, fingers + SIDE('r' if s == 'l' else 'l') + LEGS), lean((row - .45) / .55) * .8))
        a, h, m = J('lowerarm_' + s), J('hand_' + s), J('middle_01_' + s); A, L = wound(part('lowerarm_' + s, 'hand_' + s), [a + (h - a) * .22, h, h + (m - h) * .50], [0, .3, 1], 28, 58, 9, .0065, ord(s)); A = opened(A); q = A.reshape(-1, 3); f = grid(29, 58); out.append(piece('wrap_' + s, q, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), gridUV(A, False), LINEN, PALE, bones(q, fingers), 0))
        k, an, b = J('calf_' + s), J('foot_' + s), J('ball_' + s); A, L = wound(part('calf_' + s, 'foot_' + s), [k + (an - k) * .60, an + (an - k) * .03 + [0, 0, .005]], [0, 0, 1], 28, 40, 6, .009, 9 + ord(s), .006); A = opened(A); q = A.reshape(-1, 3); f = grid(29, 40); out.append(piece('bind_' + s, q, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), gridUV(A, False), LINEN, PALE * .7, bones(q, ARMS), 0))
        d = unit(b - an); A, L = wound(part('foot_' + s, 'ball_' + s), [an - d * .075 + [0, -.035, 0], an + d * .02 + [0, -.045, 0], b + [0, .004, 0], b + d * .075 + [0, .0, 0]], [0, 1, .2], 26, 40, 6, .008, 19 + ord(s), .007); c0 = A[0].mean(0); c1 = A[-1].mean(0); A = np.concatenate([(c0 + (A[:1] - c0) * .05), A, (c1 + d * .02 + (A[-1:] - c1) * .05)], 0); A = opened(A); q = A.reshape(-1, 3); q[:, 1] = np.maximum(q[:, 1], .004); f = grid(27, 42); out.append(piece('shoe_' + s, q, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), gridUV(A, False), LINEN, PALE * .55, bones(q, ARMS), 0))
    belt = int(np.load(OUT + 'belt.npy')); A = opened(C['tunic']); q, T, e, row = tear(A, .40, (6, 17), 77, False, .06); low = lean((row - (belt + 4) / 104) / .3)[:, None]; w = bones(q, ARMS, 24); w = w * (1 - low * .35) + one[IX['pelvis']] * low * .35; out.append(piece('tunic', q, T, gridUV(A, False), WOOL, DARK, w, lean((row - (belt + 8) / 104) / .45) * .75))
    A = opened(C['shawl']); q, T, e, row = tear(A, .38, (7, 18), 41, False, .02); out.append(piece('shawl', q, T, gridUV(A, False), WOOL, GREY * .8, bones(q, fingers + LEGS + [i for i, n in enumerate(NAMES) if 'lowerarm' in n or 'hand' in n], 40), lean((row - .45) / .55) * .55))
    A = opened(C['scarf']); q = A.reshape(-1, 3); f = grid(A.shape[1], A.shape[0]); w = bones(q, ARMS + LEGS, 40) * .55 + one[IX['spine_03']] * .30 + one[IX['neck_01']] * .15; out.append(piece('scarf', q, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), gridUV(A, False), LINEN, GREY * 1.25, w, .10))
    A = C['hood'].copy(); hh, ww = A.shape[:2]; gu, gv = np.gradient(A, axis=1), np.gradient(A, axis=0); nn = unit(np.cross(gu, gv)); mid = A[:, ww // 2].mean(0) - [0, .08, 0]; nn *= np.sign((nn * (A - mid)).sum(-1, keepdims=True)); uu, vv = np.meshgrid(np.linspace(-1, 1, ww), np.linspace(0, 1, hh)); m = np.abs(uu)      # it is soft old wool: slack folds run from the brow round to the nape, and gather under the jaw
    fold = np.sin(vv * 17 + 2.2 * np.sin(uu * 2.3 + .7) + 1.4 * m) * lean(m * 2.2) * .0075 + np.sin(vv * 31 + uu * 4.1) * lean((m - .35) * 2.2) * .0042 + np.sin(uu * 9 + vv * 5.) * .0035 * lean(vv * 3); rim = np.exp(-(vv / .035) ** 2) * .006; A += nn * (fold * lean(vv * 7) + rim)[..., None]
    q = A.reshape(-1, 3); f = grid(A.shape[1], A.shape[0]); low = lean((J('head')[1] + .035 - q[:, 1]) / .09)[:, None]; out.append(piece('hood', q, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), gridUV(A, False), WOOL, GREY * .85, one[IX['head']] * (1 - low * .6) + (one[IX['neck_01']] + one[IX['spine_03']]) * low * .3, 0))
    # a rope at the waist with rags and a pouch on it
    ring = C['tunic'][belt - 1:belt + 3].mean(0); c = ring.mean(0); nu, nv = len(ring), 7; th = np.linspace(0, 2 * np.pi, nv, endpoint=False); o = unit(ring - c); up = np.array([0, 1., 0]); tw = np.arange(nu) / nu * 2 * np.pi * 26; A = ring[:, None] + o[:, None] * (.006 + np.cos(th)[None, :, None] * (.0095 + .003 * np.sin(tw[:, None] + th * 2))[..., None]) + up * (np.sin(th)[None, :, None] * .0095); f = grid(nv, nu + 1, True); q = np.concatenate([A, A[:1]]).reshape(-1, 3); out.append(piece('rope', q, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), np.stack([np.tile(np.arange(nv) * .008, nu + 1), np.repeat(np.arange(nu + 1) * .008, nv)], 1), LINEN, PALE * .8, bones(q, ARMS + LEGS), 0, (1, .5, .25, 0)))
    R = []; 
    for k in range(8): i = int(r.integers(0, nu)); R.append((ring[i] + o[i] * .012, o[i], r.uniform(.14, .42), r.uniform(.022, .060), DARK if k % 3 else PALE * .55, 'belt'))
    for s in 'lr':
        for k in range(3): a, b = J('upperarm_' + s), J('lowerarm_' + s); x = b + (b - a) * r.uniform(-.25, .12) + r.normal(0, .02, 3); R.append((x, unit(np.array([(1 if s == 'l' else -1) * .8, 0, r.uniform(-1, .3)])), r.uniform(.12, .30), r.uniform(.016, .036), GREY, 'arm' + s))
        for k in range(1): x = J('hand_' + s) + (J('lowerarm_' + s) - J('hand_' + s)) * r.uniform(.05, .6) + r.normal(0, .008, 3) - [0, .02, 0]; R.append((x, unit(r.normal(0, 1, 3) * [1, 0, 1]), r.uniform(.08, .22), r.uniform(.010, .018), PALE * .8, 'fore' + s))
        for k in range(1): x = J('calf_' + s) + (J('foot_' + s) - J('calf_' + s)) * r.uniform(.55, .7); u = unit(r.normal(0, 1, 3) * [1, 0, 1]); R.append((x + u * .06, u, r.uniform(.08, .20), r.uniform(.014, .03), BROWN, 'leg' + s))
    S_ = C['shawl']
    for k in range(8): i, j = int(r.integers(int(S_.shape[0] * .55), int(S_.shape[0] * .9))), int(r.integers(0, S_.shape[1])); x = S_[i, j]; u = unit((x - J('spine_03')) * [1, 0, 1]); R.append((x + u * .008, u, r.uniform(.12, .34), r.uniform(.018, .045), GREY * .8, 'shawl'))
    for k, (x, u, l, wd, c_, where) in enumerate(R): q, T, t, uv = ribbon(x, r.normal(0, .10, 3) * [1, 0, 1], l, wd, 7, u, 100 + k); ban = ARMS if where in ('belt', 'legl', 'legr') else LEGS + fingers; w = np.repeat(bones(np.array([x]), ban, 24), len(q), 0); out.append(piece('rag', q, T, uv, WOOL if k % 4 else LINEN, c_, w, .15 + .85 * t, 'rag'))
    # what is left of him: face, neck, forearms, hands
    f = F[G == 'body']; m = W[f].mean(1); see = m[:, [IX['head'], IX['neck_01']]].sum(1) > .5; hands = m[:, [i for i, n in enumerate(NAMES) if any(k in n for k in ('hand', *FING))]].sum(1) > .45; el = m[:, [IX['lowerarm_l'], IX['lowerarm_r']]].sum(1) > .55
    for nm, k, lv in (('head', see, (1.5, .55, .12, .03)), ('hands', hands | el, (2.4, 1.1, .36, .09))):
        used, inv = np.unique(f[k], return_inverse=True); q = D[used]; T = inv.reshape(-1, 4); c_ = np.full((len(q), 3), 1.) * np.array([.098, .099, .099]) * (.93 + .14 * r.random((len(q), 1))); kind = np.full(len(q), SKIN, 'f4'); vr = B['V'][used]
        if nm == 'head':          # dark hollows round eyes, under the cheekbones, inside the mouth
            for e in ('l', 'r'): ec = B['V'][np.unique(F[G == f'helper-{e}-eye'])].mean(0); dd = np.linalg.norm((vr - ec) * [1, 1.15, .6], axis=1); c_ *= (1 - .93 * np.exp(-(dd / .021) ** 2))[:, None]; q = q + rot(np.broadcast_to(B['Q'][IX['head']], (len(q), 4)), np.array([0, 0, -1.]) * (np.exp(-((dd - .012) / .012) ** 2) * .0065)[:, None])
            mz = B['V'][:N][np.abs(B['V'][:N, 0]) < .01]; inside = (np.abs(vr[:, 0]) < .03) & (vr[:, 2] < mz[:, 2].max() - .032) & (vr[:, 1] < ec[1] - .045) & (vr[:, 1] > ec[1] - .115) & (np.linalg.norm(vr[:, [0, 2]] - [0, ec[2] - .02], axis=1) < .038); c_[inside] = [.006, .003, .003]
        else: tip = np.maximum.reduce([lean((np.linalg.norm(vr - B['at'][IX[f'{g_}_03_{s}']], axis=1) < .035) * ((vr - B['at'][IX[f'{g_}_03_{s}']]) @ unit(B['end'][IX[f'{g_}_03_{s}']] - B['at'][IX[f'{g_}_03_{s}']]) / .022)) for g_ in FING for s in 'lr']); c_ = c_ * (1 - .82 * tip)[:, None]
        out.append(piece(nm, q, np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]), vr[:, :2] * 1.0, kind, c_, W[used], 0, lv)); out[-1]['halo'] = halo(B, vr) * (nm == 'head')
    ef = F[np.isin(G, ['helper-l-eye', 'helper-r-eye'])]; used, inv = np.unique(ef, return_inverse=True); T = inv.reshape(-1, 4); q = D[used] + rot(np.broadcast_to(B['Q'][IX['head']], (len(used), 4)), np.tile([0, 0, -.0045], (len(used), 1))); ctr = [B['V'][np.unique(F[G == f'helper-{e}-eye'])].mean(0) for e in 'lr']; fw = np.maximum(*[unit(B['V'][used] - c0)[:, 2] * (np.linalg.norm(B['V'][used] - c0, axis=1) < .02) for c0 in ctr]); out.append(piece('eyes', q, np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]), np.stack([fw, 0 * fw], 1), EYE, [.10, .10, .098], W[used] * 0 + one[IX['head']], 0, (1, .4, .2, .2)))
    tf = F[np.isin(G, ['helper-upper-teeth', 'helper-lower-teeth'])]; used, inv = np.unique(tf, return_inverse=True); T = inv.reshape(-1, 4); out.append(piece('teeth', D[used], np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]), D[used][:, :2], MOUTH, [.15, .125, .08], W[used] * 0 + one[IX['head']], 0, (1, .3, 0, 0)))
    return B, out

def bare(kind):
    """A body as it stands at rest, twice as finely divided, with the weights and the bone places that go with it."""
    V, VT, F, FT, G, W, at, par, end = dead_body.make(kind); f = F[G == 'body']; used, inv = np.unique(f, return_inverse=True); fresh(); o = sheet('b', V[used], inv.reshape(f.shape)); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); P = np.zeros(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype('f8'); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); q = np.zeros(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', q); q = q.reshape(-1, 4)
    w = nearest(V[used], W[used], P, 5); Q = np.zeros((NB, 4)); Q[:, 3] = 1; return dict(V=V, VT=VT, F=F, FT=FT, G=G, W=W, at=at, par=par, end=end, Q=Q, P=at.copy(), D=V), P, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), w / w.sum(1, keepdims=True)
def face(B, q, vr, c_, kind, sink=.0065, deep=.021):
    """hollow eyes, a black mouth"""
    for e in 'lr': ec = B['V'][np.unique(B['F'][B['G'] == f'helper-{e}-eye'])].mean(0); dd = np.linalg.norm((vr - ec) * [1, 1.15, .6], axis=1); c_ *= (1 - .95 * np.exp(-(dd / deep) ** 2))[:, None]; q = q + rot(np.broadcast_to(B['Q'][IX['head']], (len(q), 4)), np.array([0, 0, -1.]) * (np.exp(-((dd - .012) / .012) ** 2) * sink)[:, None])
    mz = B['V'][:N][np.abs(B['V'][:N, 0]) < .01]; hd = mz[mz[:, 1] > ec[1] - .12]; inside = (np.abs(vr[:, 0]) < .03) & (vr[:, 1] < ec[1] - .040) & (vr[:, 1] > ec[1] - .125) & (vr[:, 2] < hd[:, 2].max() - .034) & (vr[:, 2] > ec[2] - .07) & (np.abs(vr[:, 0]) + np.abs(vr[:, 2] - ec[2] + .02) < .05); c_[inside] = [.005, .003, .003]; return q, c_
def gaze(B, back, colour=(.5, .5, .46)):
    F, G, D = B['F'], B['G'], B['D']; ef = F[np.isin(G, ['helper-l-eye', 'helper-r-eye'])]; used, inv = np.unique(ef, return_inverse=True); T = inv.reshape(-1, 4); q = D[used] + rot(np.broadcast_to(B['Q'][IX['head']], (len(used), 4)), np.tile([0, 0, -back], (len(used), 1))); ctr = [B['V'][np.unique(F[G == f'helper-{e}-eye'])].mean(0) for e in 'lr']; fw = np.maximum(*[unit(B['V'][used] - c0)[:, 2] * (np.linalg.norm(B['V'][used] - c0, axis=1) < .02) for c0 in ctr]); one = np.eye(NB); return piece('eyes', q, np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]), np.stack([fw, 0 * fw], 1), EYE, colour, np.tile(one[IX['head']], (len(used), 1)), 0, (1, .4, .2, .2))
def teeth(B):
    F, G, D = B['F'], B['G'], B['D']; tf = F[np.isin(G, ['helper-upper-teeth', 'helper-lower-teeth'])]; used, inv = np.unique(tf, return_inverse=True); T = inv.reshape(-1, 4); return piece('teeth', D[used], np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]), D[used][:, :2], MOUTH, [.15, .125, .08], np.tile(np.eye(NB)[IX['head']], (len(used), 1)), 0, (1, .3, 0, 0))

def halo(B, vr): return np.max([np.exp(-(np.linalg.norm((vr - B['V'][np.unique(B['F'][B['G'] == f'helper-{e}-eye'])].mean(0) - [0, 0, .010]) * [.85, 1.25, .8], axis=1) / .0125) ** 2) for e in 'lr'], 0)
def mane(B, X, W, T, n, long, wide, colour, seed, cap=.004, hang=1., low=.115, share=.45, to='spine_03'):
    """Hair as it is on the dead: a matted cap frozen to the skull, and loose strands that fall straight down from it. X: the body's points as it stands, W: its weights, T: its triangles."""
    q_ = np.random.default_rng(seed); h = IX['head']; own = np.nonzero(W[:, h] > .8)[0]; R0 = B['Q'][h]; back = lambda p: rot(np.broadcast_to(np.array([-R0[0], -R0[1], -R0[2], R0[3]]), (len(p), 4)), p - B['P'][h]) + B['at'][h]; vh = back(X); one = np.eye(NB); eye = np.mean([B['V'][np.unique(B['F'][B['G'] == f'helper-{e}-eye'])].mean(0) for e in 'lr'], 0); top = vh[own][:, 1].max(); wob = lambda p: .010 * np.sin(p[:, 0] * 95 + 2 * np.sin(p[:, 2] * 60)) + .006 * np.sin(p[:, 0] * 210 + p[:, 1] * 130)
    line = np.where(vh[:, 2] > eye[2] - .050, eye[1] + .062 - .9 * np.maximum(np.abs(vh[:, 0]) - .045, 0), np.where(vh[:, 2] > eye[2] - .090, eye[1] + .012, eye[1] - .065)) + wob(vh); on = (W[:, h] > .8) & (vh[:, 1] > line); nn = normals(X.astype('f4'), T).astype('f8'); ctr = X[on].mean(0) - rot(R0[None], np.array([[0, .02, 0]]))[0]; out = []
    if cap: k = on[T].all(1); used, inv = np.unique(T[k], return_inverse=True); edge = lean((vh[used, 1] - line[used]) / .02); x = vh[used]; clump = np.sin(x[:, 0] * 160 + 3 * np.sin(x[:, 2] * 50) + x[:, 1] * 40); P = X[used] + nn[used] * (cap * (.35 + .65 * edge) * (1 + .45 * clump))[:, None]; out.append(piece('cap', P, inv.reshape(-1, 3), x[:, :2] * 1., HAIR, [0, 0, 0], W[used], 0, (1.4, .5, .16, .05))); out[-1]['col'] = np.array(colour)[None] * (.75 + .45 * (clump * .5 + .5))[:, None]
    ids = np.nonzero(on)[0]; fwd = rot(R0[None], np.array([[0, 0, 1.]]))[0]
    for k in range(n):
        i = q_.choice(ids); o = unit(X[i] - ctr); L = q_.uniform(*long); seg = 9 if L > .25 else 4; t = np.linspace(0, 1, seg + 1); f = max(0, (X[i] - ctr) @ fwd); s = np.sign((X[i] - ctr)[0] + 1e-6); d = np.array([s * (.05 + 1.1 * f), 0, 0]) + q_.normal(0, .035, 3) * [1, 0, 1]
        lie = np.array([0, -hang, 0]) - fwd * .7; lie = unit(lie - o * (lie @ o) + 1e-6); lie = lie + np.cross(o, lie) * q_.normal(0, .5); lie = unit(lie); rr = np.linalg.norm(X[i] - ctr) + (cap or .002); a_ = (np.minimum(t * L, .07) if L > .10 else t * L) / rr; c = ctr + (o[None] * np.cos(a_)[:, None] + lie[None] * np.sin(a_)[:, None]) * (rr + .010 * t * q_.uniform(.2, 1))[:, None] + (np.array([0, -hang, 0]) + d)[None] * (np.maximum(t * L - .06, 0) if L > .10 else 0 * t)[:, None] + np.stack([np.sin(t * q_.uniform(3, 6) + q_.uniform(0, 6)), 0 * t, np.cos(t * q_.uniform(3, 6))], 1) * (.010 * t * min(1, L / .3))[:, None]; dc = c - ctr; ln = np.linalg.norm(dc, axis=1); c = np.where((ln < .108)[:, None], ctr + dc / np.maximum(ln, 1e-6)[:, None] * .108, c)
        tw = unit(np.cross(np.gradient(c, axis=0), np.tile(o, (seg + 1, 1)) + 1e-6)); wd = q_.uniform(*wide) * (1 - .75 * t ** 2); g = np.stack([c - tw * wd[:, None], c + tw * wd[:, None]], 1).reshape(-1, 3); j = np.arange(seg) * 2; tt = np.concatenate([np.stack([j, j + 1, j + 2], 1), np.stack([j + 2, j + 1, j + 3], 1)]); u = np.repeat(t, 2) * min(1, L / .45); w = one[h][None] * (1 - share * u)[:, None] + one[IX[to]][None] * (share * u)[:, None]; out.append(piece('rag', g, tt, np.stack([np.tile([0, .02], seg + 1), np.repeat(t * L, 2)], 1), HAIR, np.array(colour) * q_.uniform(.7, 1.5), w, .5 * u ** 1.5, 'rag'))
    return out
def husk():
    """Starved and frozen through: grey skin on the bones, a few strands of hair. No clothes, and smooth all over: no sex."""
    B, P, T, w = bare('husk'); at, end = B['at'], B['end']; A = lambda n: at[IX[n]]; n = normals(P.astype('f4'), T).astype('f8'); d = np.zeros(len(P)); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); deg = np.bincount(e.ravel(), minlength=len(P)) + 1e-9
    def soften(X, k=.5): return X * (1 - k) + np.stack([np.bincount(e[:, 0], X[e[:, 1], j], len(P)) + np.bincount(e[:, 1], X[e[:, 0], j], len(P)) for j in range(3)], 1) / deg[:, None] * k
    m = lambda *k: w[:, [i for i, x in enumerate(NAMES) if any(s in x for s in k)]].sum(1); trunk = m('spine', 'pelvis', 'clavicle', 'thigh') * (1 - m('upperarm')); y = P[:, 1]; chain = np.array([A(k) for k in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01')]); cz = np.interp(y, chain[:, 1], chain[:, 2]) + .035; ph = np.arctan2(P[:, 0], P[:, 2] - cz); a = np.abs(ph)
    chest = lean((m('spine_02', 'spine_03') - .3) / .3) * (1 - lean((m('neck') - .3) / .3)); 
    for _ in range(14): P = np.where((chest * (a < 1.5) > .3)[:, None], soften(P, .6), P)                        # the chest is flat: only what lies under the skin shows
    n = normals(P.astype('f4'), T).astype('f8'); y = P[:, 1]
    near = lambda p, q, rad: np.exp(-(np.linalg.norm(P - (p + np.clip(((P - p) @ (q - p)) / ((q - p) @ (q - p)), 0, 1)[:, None] * (q - p)), axis=1) / rad) ** 2)
    top = A('neck_01')[1] - .055; gap_ = .0305; drop = .095 * (1 + np.cos(np.clip(a, .55, np.pi))) / 2 * 1.05 - np.where(a < .55, (.55 - a) * .11, 0); xi = top - .205; margin = np.where(a < 1.6, xi - .175 * lean(a / 1.5) - .015 * a, xi - .19); rib = (top + .03 - drop - y) / gap_; ribs = lean((y - margin) / .02 + .5) * lean((top + .035 - y) / .03) * lean((m('spine') - .35) / .3) * (1 - lean((m('clavicle', 'upperarm') - .55) / .3)); back = lean((a - 2.2) / .5) * lean((y - (A('spine_03')[1] - .02)) / .05); d += (np.abs(np.cos(np.pi * rib)) ** 1.2 * .0072 - .0046) * ribs * (1 - .75 * back)
    d -= .016 * lean((margin - y) / .05 + .3) * lean((y - A('pelvis')[1] + .03) / .08) * lean((1.5 - a) / .7) * trunk; d -= .002 * lean((margin - y) / .05) * lean((y - A('pelvis')[1] - .03) / .06) * lean((a - .9) / .5) * trunk
    d += .008 * np.exp(-((np.pi - a) * .12 / .013) ** 2) * (np.abs(np.sin(np.pi * y / .036)) ** .8 * 1.1 - .15) * lean((m('spine', 'neck', 'pelvis') - .4) / .3) - .007 * np.exp(-(((np.pi - a) * .12 - .034) / .014) ** 2) * lean((m('spine') - .4) / .3)
    for s, k in (('l', 1), ('r', -1)):
        c0, c1 = np.array([k * .014, A('neck_01')[1] - .062, cz[np.argmin(np.abs(y - A('neck_01')[1] + .05))] + .088]), A('upperarm_' + s) + [0, .025, .02]; d += .010 * near(c0, c1, .013) - .012 * near(c0 + [k * .03, .030, -.02], c1 + [-k * .02, .028, -.018], .018)      # collarbone, and the pit behind it
        h = A('thigh_' + s); d += .004 * near(h + [k * .045, .085, .055], h + [k * .055, .115, -.02], .024) + .008 * near(h + [k * .055, .115, -.02], h + [-k * .02, .10, -.10], .022)                                                               # hip bones
        kn, an = A('calf_' + s), A('foot_' + s); d += .005 * near(kn + [0, .01, .045], kn + [0, -.015, .045], .026) - .004 * near(kn + [0, -.05, -.03], an + [0, .12, -.03], .040) - .006 * near(h + [0, -.08, .02], kn + [0, .09, .02], .05); el, wr = A('lowerarm_' + s), A('hand_' + s); d += .007 * near(el + [0, 0, -.02], el + (wr - el) * .05 + [0, 0, -.02], .020); u = unit(wr - el); up = unit(np.cross(u, [0, 0, 1.])); d -= .0032 * near(el + (wr - el) * .12 + up * .02, el + (wr - el) * .85 + up * .015, .011) + .0032 * near(el + (wr - el) * .12 - up * .02, el + (wr - el) * .85 - up * .015, .011)
        sc = A('spine_03') + [k * .075, .06, -.10]; d += .012 * near(sc + [0, .02, 0], sc + [-k * .02, -.12, .01], .020) + .008 * near(sc + [0, .03, 0], A('upperarm_' + s) + [0, .03, -.03], .017)                                                      # shoulder blades
        d += .008 * near(A('head') + [k * .058, -.005, .0], c0 + [k * .008, .012, -.005], .010); 
    hollow = d.copy(); side = lean((1 - np.abs(a - 1.6) / 1.0) * 1.6) * trunk; d += side * (.022 * np.exp(-((y - A('spine_01')[1] - .035) / .055) ** 2) - .013 * np.exp(-((y - A('thigh_l')[1] - .045) / .075) ** 2))      # no waist to speak of, and narrow hips
    d += (np.random.default_rng(4).random(len(P)) - .5) * .0012; P = P + n * d[:, None]
    for _ in range(2): P = soften(P, .35)
    # colour: one cold grey, a little paler where bone lies under the skin, dark where the frost has bitten
    B['V'] = B['V'].copy(); q3 = lambda f, s: sum(np.sin(P @ np.array(v) * f + s * k) for k, v in enumerate(((1, .3, .7), (-.6, 1, .2), (.3, -.7, 1), (.9, .8, -.4)))) / 4; col = np.array([.098, .100, .101]) * (1 + .16 * q3(9, 1.7) + .10 * q3(31, .6))[:, None]; col = col + np.array([.022, .022, .022]) * np.clip(hollow / .010, 0, 1)[:, None] * ribs[:, None]; col *= (1 - .34 * np.clip(-hollow / .006, 0, 1) * ribs)[:, None]
    bite = np.zeros(len(P))
    for s in 'lr': el, wr, tip = A('lowerarm_' + s), A('hand_' + s), end[IX['middle_03_' + s]]; L = np.linalg.norm(tip - el); t = ((P - el) @ unit(tip - el)) / L; bite = np.maximum(bite, lean((t - .42 - .05 * q3(25, 2.)) / .45) * (m('hand_' + s, 'lowerarm_' + s, *[f'{g_}_0{j}_{s}' for g_ in FING for j in (1, 2, 3)]) > .5)); an = A('foot_' + s); bite = np.maximum(bite, lean((an[1] + .10 + .03 * q3(20, 3.) - P[:, 1]) / .22) * (m('foot_' + s, 'ball_' + s, 'calf_' + s) > .5))
    col = np.clip(col, .004, 1) * (1 - .70 * bite)[:, None]
    vr = P.copy(); hd = w[:, [IX['head']]].sum(1) > .5; q2, c2 = face(B, P, vr, col.copy(), None, .008, .025); P = np.where(hd[:, None], q2, P); col = np.where(hd[:, None], c2, col); uv = np.stack([ph * .12 + P[:, 0] * .3, y], 1); arm = m('arm', 'hand', *FING) > .5; uv[arm] = np.stack([P[arm, 0], P[arm, 2] * 1.3 + y[arm] * .3], 1); leg = m('thigh', 'calf', 'foot', 'ball') > .6; uv[leg] = np.stack([np.arctan2(P[leg, 0] - np.sign(P[leg, 0]) * .1, P[leg, 2]) * .06, y[leg]], 1)
    f = P[T].mean(1); fine = lambda k: k[T].mean(1) > .5; hands = fine((m('hand', *FING) > .5).astype('f8')); headf = fine(hd.astype('f8')); out = []
    for nm, k, lv in (('head', headf, (1.6, .6, .13, .03)), ('hands', hands, (1.5, .7, .24, .06)), ('body', ~hands & ~headf, (1, .34, .105, .030))): u_, inv = np.unique(T[k], return_inverse=True); p = piece(nm, P[u_], inv.reshape(-1, 3), uv[u_], SKIN, [0, 0, 0], w[u_], 0, lv); p['col'] = col[u_]; p['halo'] = halo(B, vr[u_]) * (nm == 'head'); out.append(p)
    return B, out + mane(B, P, w, T, 46, (.10, .34), (.0022, .005), [.020, .019, .018], 5, 0, 1., share=.3) + [gaze(B, .0030, (.10, .10, .098)), teeth(B)]

def runner():
    """Whole, bare and quick: a lean body frozen grey, short matted hair, a dark mouth. Smooth all over: no sex."""
    B, P, T, w = bare('runner'); at, end = B['at'], B['end']; A = lambda n: at[IX[n]]; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); deg = np.bincount(e.ravel(), minlength=len(P)) + 1e-9; m = lambda *k: w[:, [i for i, x in enumerate(NAMES) if any(s in x for s in k)]].sum(1)
    def soften(X, k=.5): return X * (1 - k) + np.stack([np.bincount(e[:, 0], X[e[:, 1], j], len(P)) + np.bincount(e[:, 1], X[e[:, 0], j], len(P)) for j in range(3)], 1) / deg[:, None] * k
    trunk = m('spine', 'pelvis', 'clavicle', 'thigh') * (1 - m('upperarm')); y = P[:, 1]; chain = np.array([A(k) for k in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01')]); cz = np.interp(y, chain[:, 1], chain[:, 2]) + .035; ph = np.arctan2(P[:, 0], P[:, 2] - cz); a = np.abs(ph); chest = lean((m('spine_02', 'spine_03') - .3) / .3) * (1 - lean((m('neck') - .3) / .3)); hips = lean((m('pelvis', 'thigh') - .5) / .3) * lean((y - A('thigh_l')[1] + .14) / .05)
    for _ in range(12): P = np.where((np.maximum(chest * (a < 1.4), hips) > .3)[:, None], soften(P, .6), P)
    seat = lean((m('pelvis', 'thigh', 'spine_01') - .4) / .3) * lean((A('thigh_l')[1] + .13 - np.abs(y - A('thigh_l')[1] - .03)) / .05) * lean((.02 - P[:, 2] + cz) / .04) * lean((.14 - np.abs(P[:, 0])) / .05)      # one plain, sunken curve from the back to the legs
    for _ in range(90): P = P + (soften(P, .6) - P) * seat[:, None]
    P[:, 2] += .022 * seat * lean((A('thigh_l')[1] + .10 - y) / .06)
    n = normals(P.astype('f4'), T).astype('f8'); y = P[:, 1]; near = lambda p, q, rad: np.exp(-(np.linalg.norm(P - (p + np.clip(((P - p) @ (q - p)) / ((q - p) @ (q - p)), 0, 1)[:, None] * (q - p)), axis=1) / rad) ** 2); d = np.zeros(len(P))
    top = A('neck_01')[1] - .055; drop = .095 * (1 + np.cos(np.clip(a, .55, np.pi))) / 2 * 1.05; rib = (top + .03 - drop - y) / .036; d += (np.abs(np.cos(np.pi * rib)) ** 1.5 * .0040 - .0022) * lean((y - top + .33) / .05) * lean((top - .05 - y) / .05) * lean((m('spine') - .35) / .3) * lean((a - .5) / .4) * (1 - lean((a - 2.3) / .3)); d += .007 * np.exp(-((np.pi - a) * .12 / .012) ** 2) * (np.abs(np.sin(np.pi * y / .040)) ** .8 - .1) * lean((m('spine', 'neck', 'pelvis') - .4) / .3); d -= .012 * lean((top - .30 - y) / .06) * lean((y - A('pelvis')[1] - .02) / .08) * lean((1.3 - a) / .6) * trunk
    for s, k in (('l', 1), ('r', -1)): c0, c1 = np.array([k * .014, A('neck_01')[1] - .062, cz[np.argmin(np.abs(y - A('neck_01')[1] + .05))] + .088]), A('upperarm_' + s) + [0, .025, .02]; d += .006 * near(c0, c1, .013) - .007 * near(c0 + [k * .03, .030, -.02], c1 + [-k * .02, .028, -.018], .018) + .006 * near(A('head') + [k * .058, -.005, .0], c0 + [k * .008, .012, -.005], .010); sc = A('spine_03') + [k * .075, .06, -.10]; d += .007 * near(sc + [0, .02, 0], sc + [-k * .02, -.12, .01], .020)
    P = P + n * d[:, None]; P = soften(P, .3); q3 = lambda f, s: sum(np.sin(P @ np.array(v) * f + s * k) for k, v in enumerate(((1, .3, .7), (-.6, 1, .2), (.3, -.7, 1), (.9, .8, -.4)))) / 4
    col = np.array([.118, .121, .124]) * (1 + .12 * q3(8, 1.7) + .08 * q3(29, .6))[:, None]; col *= (1 + .30 * np.clip(d / .008, -.4, .8))[:, None]; pool = lean((A('spine_01')[1] - y) / .5) * lean((m('thigh', 'calf', 'pelvis') - .4) / .3); col = col * (1 - pool[:, None] * np.array([.22, .27, .23]))      # the blood has sunk into the legs
    bite = np.zeros(len(P))
    for s in 'lr': el, tip = A('lowerarm_' + s), end[IX['middle_03_' + s]]; L = np.linalg.norm(tip - el); t = ((P - el) @ unit(tip - el)) / L; bite = np.maximum(bite, lean((t - .52 - .05 * q3(25, 2.)) / .45) * (m('hand_' + s, 'lowerarm_' + s, *[f'{g_}_0{j}_{s}' for g_ in FING for j in (1, 2, 3)]) > .5)); an = A('foot_' + s); bite = np.maximum(bite, lean((an[1] + .06 + .03 * q3(20, 3.) - P[:, 1]) / .20) * (m('foot_' + s, 'ball_' + s, 'calf_' + s) > .5))
    col = np.clip(col, .004, 1) * (1 - .66 * bite)[:, None]; vr = P.copy(); hd = w[:, IX['head']] > .5; q2, c2 = face(B, P, vr, col.copy(), None, .006, .023); P = np.where(hd[:, None], q2, P); col = np.where(hd[:, None], c2, col); ec = B['V'][np.unique(B['F'][B['G'] == 'helper-l-eye'])].mean(0)
    front = lean((P[:, 2] - cz - .01) / .04); run = lean((ec[1] - .055 - y) / .02) * np.exp(-np.maximum(ec[1] - .09 - y, 0) / .13) * np.exp(-(P[:, 0] / (.030 + .03 * np.clip(ec[1] - .10 - y, 0, .3) / .1)) ** 2) * front * lean((m('head', 'neck', 'spine_03') - .4) / .3) * np.clip(.75 + .6 * np.sin(P[:, 0] * 260 + 2 * np.sin(P[:, 0] * 90)), 0, 1); col = col * (1 - np.array([.70, .80, .80]) * np.clip(run * 1.1, 0, 1)[:, None])      # what it last ate
    uv = np.stack([ph * .12 + P[:, 0] * .3, y], 1); arm = m('arm', 'hand', *FING) > .5; uv[arm] = np.stack([P[arm, 0], P[arm, 2] * 1.3 + y[arm] * .3], 1); leg = m('thigh', 'calf', 'foot', 'ball') > .6; uv[leg] = np.stack([np.arctan2(P[leg, 0] - np.sign(P[leg, 0]) * .1, P[leg, 2]) * .06, y[leg]], 1); f = P[T].mean(1); fine = lambda k: k[T].mean(1) > .5; hands = fine((m('hand', *FING) > .5).astype('f8')); headf = fine(hd.astype('f8')); out = []
    for nm, k, lv in (('head', headf, (1.8, .7, .13, .03)), ('hands', hands, (1.4, .65, .24, .06)), ('body', ~hands & ~headf, (.9, .30, .10, .030))): u_, inv = np.unique(T[k], return_inverse=True); p = piece(nm, P[u_], inv.reshape(-1, 3), uv[u_], SKIN, [0, 0, 0], w[u_], 0, lv); p['col'] = col[u_]; p['halo'] = halo(B, vr[u_]) * (nm == 'head'); out.append(p)
    return B, out + mane(B, P, w, T, 210, (.030, .085), (.004, .009), [.018, .016, .015], 6, .005, .55) + [gaze(B, .0025, (.10, .10, .098)), teeth(B)]

def wraith():
    """A woman in a long shift that froze on her as it dried, her hair hanging over her face. As solid as the rest."""
    B = stand('wraith'); D, W, P, F, G = (B[k] for k in 'DWPFG'); J = lambda n: P[IX[n]]; X = D[:N]; out = []; one = np.eye(NB); q_ = np.random.default_rng(21); fingers = [i for i, n in enumerate(NAMES) if any(k in n for k in FING)]
    def bones(p, ban=(), k=14): w = nearest(X, np.where(np.isin(np.arange(NB), ban), 0, W[:N]) + 1e-9, p, k); return w / w.sum(1, keepdims=True)
    SHIFT = np.array([.050, .052, .054]); A = opened(np.load(OUT + 'w_dress.npz')['P'].astype('f8')); q, T, e, row = tear(A, .30, (9, 22), 15, False, .0); low = lean((row - .40) / .35)[:, None]; w = bones(q, ARMS, 24); w = w * (1 - low * .45) + low * .45 * one[IX['pelvis']]; out.append(piece('dress', q, T, gridUV(A, False), LINEN, SHIFT, w, lean((row - .42) / .58) * .55, (1, .40, .14, .05))); out[-1]['col'] = SHIFT[None] * (1.15 - .75 * lean((row - .35) / .65))[:, None]      # dark and stiff where it dragged through the wet
    f = F[G == 'body']; m = W[f].mean(1); see = m[:, [IX['head'], IX['neck_01']]].sum(1) > .5; arms = m[:, ARMS].sum(1) > .5; legs = m[:, [i for i, n in enumerate(NAMES) if any(k in n for k in ('calf', 'foot', 'ball'))]].sum(1) > .5; tri = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    for nm, k, lv in (('head', see, (1.5, .55, .12, .03)), ('arms', arms, (1.3, .6, .2, .05)), ('legs', legs, (1, .4, .14, .05))):
        used, inv = np.unique(f[k], return_inverse=True); q = D[used]; T = inv.reshape(-1, 4); vr = B['V'][used]; c_ = np.full((len(q), 3), 1.) * np.array([.108, .111, .113]) * (1 + .10 * np.sin(vr @ [31, 17, 23]) + .06 * np.sin(vr @ [-70, 55, 90]))[:, None]
        if nm == 'head': q, c_ = face(B, q, vr, c_, None, .007, .025)
        elif nm == 'arms': s_ = np.max([lean(((vr - B['at'][IX['lowerarm_' + s]]) @ unit(B['at'][IX['hand_' + s]] - B['at'][IX['lowerarm_' + s]]) - .12) / .30) * (np.sign(vr[:, 0]) == (1 if s == 'l' else -1)) for s in 'lr'], 0); c_ *= (1 - .68 * s_)[:, None]
        else: c_ *= (1 - .68 * lean((.26 - vr[:, 1]) / .24))[:, None]
        out.append(piece(nm, q, np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]), vr[:, :2] * 1., np.full(len(q), SKIN, 'f4'), c_, W[used], 0, lv)); out[-1]['halo'] = halo(B, vr) * (nm == 'head')
    h_, w_ = A.shape[:2]
    for k in range(9): i, j = int(h_ * q_.uniform(.55, .78)), int(q_.integers(0, w_ - 1)); x = A[i, j]; u = unit((x - J('pelvis')) * [1, 0, 1]); g, tt, t, uu = ribbon(x + u * .006, q_.normal(0, .05, 3) * [1, 0, 1], q_.uniform(.14, .32), q_.uniform(.03, .06), 7, u, 700 + k); out.append(piece('rag', g, tt, uu, LINEN, SHIFT * q_.uniform(.35, .6), np.repeat(bones(x[None], ARMS, 24), len(g), 0), .10 + .55 * t, 'rag'))
    return B, out + mane(B, X, W[:N], tri, 190, (.34, .66), (.005, .013), [.017, .016, .016], 21, .006) + [gaze(B, .0025, (.10, .10, .098)), teeth(B)]

def finish(kind, B, pieces, sizes):
    """Shade, thin out into levels, carry everything back to the bones' rest, and write."""
    at, Q, P = B['at'], B['Q'], B['P']; solids = BVHTree.FromPolygons(np.concatenate([p['P'] for p in pieces]).tolist(), np.concatenate([p['T'] + o for p, o in zip(pieces, np.cumsum([0] + [len(p['P']) for p in pieces]))]).tolist()); levels = []
    for p in pieces:
        n = normals(p['P'].astype('f4'), p['T']).astype('f8'); c = p['P'].mean(0); p['n'] = n; lo = 1 if p['ao'] is None else 0
        a = shade(p['P'], n, solids, 20, .4); b = shade(p['P'], -n, solids, 12, .4); open_ = np.maximum(a, b); e = np.concatenate([p['T'][:, [0, 1]], p['T'][:, [1, 2]], p['T'][:, [2, 0]]]); deg = np.bincount(e.ravel(), minlength=len(c := p['P'])) + 1e-9
        for _ in range(4): m = (np.bincount(e[:, 0], open_[e[:, 1]], len(c)) + np.bincount(e[:, 1], open_[e[:, 0]], len(c))) / deg; open_ = open_ * .45 + m * .55
        p['open'] = np.clip(open_, .06, 1); p['face'] = np.where(a >= b, 1, -1)
    for l in range(4):
        acc = {k: [] for k in ('pos', 'nor', 'uvkl', 'col', 'bones', 'weights')}; tri = []; count = 0
        for p in pieces:
            rag = p['level'] == 'rag'; f = (1, 1, .5, .3)[l] if rag else p['level'][l]; want = max(2, int(len(p['T']) * f * (1 if rag else sizes[l])))
            if f <= 0 or (l > 1 and rag and r.random() < (0, 0, .45, .7)[l]): continue
            if f * (1 if rag else sizes[l]) >= 1: q, U, T = p['P'].astype('f4'), p['U'].astype('f4'), p['T']
            else:
                fresh(); o = obj('p', p['P'].astype('f4'), p['U'].astype('f4'), p['T']); o = simple(o, want); q, U, T = arrays(o); 
            if not len(T): continue
            i = cKDTree(p['P']).query(q)[1]; n = normals(q, T).astype('f8'); k = (n * p['n'][i]).sum(1) < 0; n[k] *= -1; w = p['w'][i]; o, wt = four(w); wn = np.zeros((len(q), NB)); np.put_along_axis(wn, o, wt, 1); back = undo(q.astype('f8'), wn, at, Q, P); R = np.stack([rot(np.broadcast_to(Q, (NB, 4)), np.broadcast_to(e, (NB, 3))) for e in np.eye(3)], -1); A = np.einsum('nb,bij->nij', wn, R); nr = unit(np.einsum('nji,nj->ni', A, n * p['face'][i][:, None]))
            bw = np.round(wt * 255); bw[:, 0] += 255 - bw.sum(1); acc['pos'].append(back.astype('f4')); acc['nor'].append(np.c_[np.round(nr * 127), np.round(p['open'][i] * 127)].astype('i1')); acc['uvkl'].append(np.c_[U, p['kind'][i], p['loose'][i]].astype('f4')); acc['col'].append(np.c_[np.round(np.sqrt(np.clip(p['col'][i], 0, 1)) * 255), np.round(p['halo'][i] * 255)].astype('u1')); acc['bones'].append(o.astype('u1')); acc['weights'].append(bw.astype('u1')); tri.append(T + count); count += len(q)
        acc = {k: np.concatenate(v) for k, v in acc.items()}; acc['tri'] = np.concatenate(tri).astype('u4' if count > 65535 else 'u2'); levels.append(acc); print('level', l, count, 'points', len(acc['tri']), 'triangles', flush=True)
    blob = bytearray(); parts = {}
    for l, a in enumerate(levels):
        for k, v in a.items(): blob.extend(b'\0' * (-len(blob) % 4)); parts[f'{l}_{k}'] = [len(blob), int(v.size), v.dtype.name]; blob.extend(np.ascontiguousarray(v).tobytes())
    d = ROOT + '/public/assets/dead/'; os.makedirs(d, exist_ok=True); open(d + kind + '.bin', 'wb').write(blob); json.dump(dict(skeleton=json.load(open(f'{OUT}{kind}_skeleton.json')), parts=parts, height=float(np.concatenate([p['P'] for p in pieces])[:, 1].max())), open(d + kind + '.json', 'w'), separators=(',', ':')); print(len(blob) >> 10, 'KB'); np.savez(f'{OUT}{kind}_pieces.npz', **{f'{i}_{k}': p[k] for i, p in enumerate(pieces) for k in ('P', 'T', 'col', 'open')}); return levels
def picture(pieces, out, azs=(20, 80, 200), size=(440, 780), at=(0, -.12, .84), r_=.98):
    fresh(); obs = []
    m = bpy.data.materials.new('all'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; v = m.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; m.node_tree.links.new(v.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85
    for p in pieces: o = obj(p['name'], p['P'].astype('f4'), None, p['T'], colors=np.c_[np.clip(p['col'] * 2.2, 0, 1), np.ones(len(p['P']))]); o.data.materials.append(m); obs.append(o)
    look(out, None, azs=azs, el=5, size=size, samples=8, dist=3.5, at=at, r=r_, sun=(3.2, (.9, 0, .7)))
if __name__ == '__main__':
    k = sys.argv[1]; B, pieces = globals()[k](); print(k, sum(len(p['T']) for p in pieces), 'triangles in', len(pieces), 'pieces', flush=True)
    if len(sys.argv) > 3: picture(pieces, sys.argv[3])
    if len(sys.argv) != 4 or sys.argv[2] != 'look': finish(k, B, pieces, dict(walker=(.135, .135, .125, .11), wraith=(.15, .14, .13, .12), husk=(.14, .135, .125, .11), runner=(.14, .135, .125, .11))[k])
