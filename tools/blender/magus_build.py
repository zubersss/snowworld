"""The magus for the game: the draped sheets become a coarse net of cloth points (moved by the game) with every fold kept as an offset from it; the body, boots, belt and hair ride on bones.
Run after magus.py drape and tools/motion/skeleton.py:
     python tools/blender/magus_build.py cloth    (net, 4 detail levels, shade -> assets/work/magus/cloth.npz)
     python tools/blender/magus_build.py body     (body parts, 4 detail levels, texture sheet -> body.npz, atlas_*.png)
     python tools/blender/magus_build.py write    (-> public/assets/magus/magus.bin + magus.json)"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import json
from magus import *
from mathutils.bvhtree import BVHTree
import mathutils
from PIL import Image
NB = len(NAMES); rs = np.random.default_rng(7)
# sheets: points across and down, closed all round or not, place in the shared picture of points
SHEETS = {'coat': (32, 15, False, 0, 0), 'gown': (28, 13, True, 34, 0), 'sleeve_l': (12, 10, True, 0, 17), 'sleeve_r': (12, 10, True, 15, 17), 'mantle': (30, 9, False, 30, 17), 'hood': (17, 9, False, 0, 29), 'beard': (5, 8, False, 19, 29)}
WIDTH, HEIGHT = 72, 43                                                                       # rows 40-42 hold the bones
# levels: vertices across and down
MESH = {'coat': (144, 80), 'gown': (112, 60), 'sleeve_l': (56, 44), 'sleeve_r': (56, 44), 'mantle': (128, 46), 'hood': (76, 44)}
COLOUR = {'coat': (.027, .060, .040), 'sleeve_l': (.027, .060, .040), 'sleeve_r': (.027, .060, .040), 'gown': (.110, .100, .070), 'mantle': (.017, .038, .029), 'hood': (.017, .038, .029)}

def pick(P, a, b, closed):
    """bilinear look into a sheet; a, b in rows and columns of P"""
    h, w = P.shape[:2]; b = np.clip(b, 0, h - 1.0001); j = b.astype(int); fy = (b - j)[:, None]
    if closed: i = np.floor(a).astype(int); fx = (a - i)[:, None]; i0, i1 = i % w, (i + 1) % w
    else: a = np.clip(a, 0, w - 1.0001); i0 = a.astype(int); fx = (a - i0)[:, None]; i1 = i0 + 1
    return (P[j, i0] * (1 - fx) + P[j, i1] * fx) * (1 - fy) + (P[j + 1, i0] * (1 - fx) + P[j + 1, i1] * fx) * fy
def pad(N, closed):
    """one ring of outer points, so the smooth surface reaches the edge: wrapped round, or carried on straight"""
    N = np.concatenate([2 * N[:1] - N[1:2], N, 2 * N[-1:] - N[-2:-1]], 0)
    return np.concatenate([N[:, -1:], N, N[:, :2]], 1) if closed else np.concatenate([2 * N[:, :1] - N[:, 1:2], N, 2 * N[:, -1:] - N[:, -2:-1]], 1)
def spline(t): return np.stack([(1 - t) ** 3, 3 * t ** 3 - 6 * t ** 2 + 4, -3 * t ** 3 + 3 * t ** 2 + 3 * t + 1, t ** 3], -1) / 6, np.stack([-(1 - t) ** 2, 3 * t ** 2 - 4 * t, -3 * t ** 2 + 2 * t + 1, t ** 2], -1) / 2
def surface(N, x, y):
    """The smooth surface over padded points at x, y (in points), and its frame. The game's vertex program does the same sum."""
    h, w = N.shape[:2]; X, Y = x + 1, y + 1; i, j = np.floor(X).astype(int), np.floor(Y).astype(int); i, j = np.clip(i, 1, w - 3 + 0), np.clip(j, 1, h - 3); a, da = spline(X - i); b, db = spline(Y - j); p = du = dv = 0
    for m in range(4):
        for n in range(4): q = N[j - 1 + m, i - 1 + n]; p = p + q * (a[:, n] * b[:, m])[:, None]; du = du + q * (da[:, n] * b[:, m])[:, None]; dv = dv + q * (a[:, n] * db[:, m])[:, None]
    T = unit(du); n = unit(np.cross(du, dv)); return p, T, np.cross(n, T), n

def dressed():
    V, VT, F, FT, G, W, at, par = body(); Q, P = pose(at, par, HANG); D = skin(V[:len(W)], W, at, Q, P); return V, VT, F, FT, G, W, at, par, Q, P, D
def nearest(D, W, X, k=10):
    from scipy.spatial import cKDTree
    d, i = cKDTree(D).query(X, k); w = 1 / (d + .012) ** 2; return (W[i] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
def undo(X, w, at, Q, P):
    """where a point of the hanging pose sits in the rest pose"""
    out = np.zeros_like(X); R = np.stack([rot(np.broadcast_to(Q, (NB, 4)), np.broadcast_to(e, (NB, 3))) for e in np.eye(3)], -1); t = P - np.einsum('bij,bj->bi', R, at); A = np.einsum('nb,bij->nij', w, R); T = w @ t; return np.linalg.solve(A, (X - T)[..., None])[..., 0]
def four(w):
    o = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, o, 1); return o, q / q.sum(1, keepdims=True)
def shade(X, N, solids, rays=40, far=.5):
    """How open each point is to the sky and air around it."""
    d = rs.normal(size=(rays, 3)); d = unit(d); out = np.zeros(len(X))
    for i in range(len(X)):
        n = N[i]; o = mathutils.Vector((X[i] + n * .004).tolist()); s = 0; t = 0
        for q in d:
            c = q @ n; q = q if c > 0 else -q; c = abs(c); t += c; h = solids.ray_cast(o, mathutils.Vector(q.tolist()), far); s += c * (1 if h[0] is None else min(h[3] / far, 1) ** 1.5 * .6)
        out[i] = s / t
    return out
lean = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))

def strips(root, out, tip, width, n, wave, seed):
    """Hair: flat tapering strands, curved from the skin to their tips. Returns points, normals, which strand, how far along, triangles."""
    r = np.random.default_rng(seed); k = len(root); t = np.linspace(0, 1, n + 1); P0, P1, P2 = root, out, tip; c = (P0[:, None] * ((1 - t) ** 2)[None, :, None] + P1[:, None] * (2 * t * (1 - t))[None, :, None] + P2[:, None] * (t ** 2)[None, :, None])
    ph = r.uniform(0, 6.28, (k, 3, 1)); fr = r.uniform(3, 8, (k, 3, 1)); c = c + (np.sin(ph + fr * t[None, None]) * wave * (t * (1.2 - .4 * t))[None, None]).transpose(0, 2, 1); d = unit(np.gradient(c, axis=1)); return c, d, t

def make_beard(V, F, W, D):
    """Roots are taken on the real skin of the jaw and lip; the strands fall to one long point."""
    head = W[:, IX['head']] > .5; tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); tri = tri[(tri < len(W)).all(1)]; tri = tri[head[tri].all(1)]; a, b, c = D[tri[:, 0]], D[tri[:, 1]], D[tri[:, 2]]; n = np.cross(b - a, c - a); ar = np.linalg.norm(n, axis=1) / 2; n = unit(n); m = (a + b + c) / 3
    x, y, z = m.T; jaw = lean((1.672 - .55 * np.clip(z - .10, -.2, .05) - y) / .01 + .5) * (y > 1.600) * lean((z - .015) / .03) * (np.abs(x) < .088); mouth = (np.abs(x) < .030) * (y > 1.646) * (z > .12); lip = (y > 1.6635) * (y < 1.678) * (np.abs(x) < .034) * (z > .142); side = (y > 1.665) * (y < 1.735) * (np.abs(x) > .066) * (z > .02) * (z < .062)
    out = n[:, 1] > -.95; mask = np.maximum(jaw * ~mouth.astype(bool), np.maximum(lip * 1.6, side * .5)) * out * (n @ [0, 0, 1.] > -.35); p = ar * mask; k = 1700; pick_ = rs.choice(len(tri), k, p=p / p.sum()); u, v = rs.random((2, k)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; R = a[pick_] + (b - a)[pick_] * u[:, None] + (c - a)[pick_] * v[:, None]; N = n[pick_]; L = lip[pick_].astype(bool)
    s = R[:, 0] / .075; mid = np.clip(1 - np.abs(s), 0, 1); drop = .06 + .235 * mid ** .8 * rs.uniform(.55, 1.05, k) * lean((R[:, 2] - .02) / .10); tip = np.stack([R[:, 0] * (.42 - .15 * mid) + rs.normal(0, .010, k), 1.632 - drop, .128 + .030 * mid + .045 * np.clip((1.632 - drop - 1.42) / -.10, 0, 1) + rs.normal(0, .008, k)], 1); sd = R[:, 2] < .07; tip[sd, 2] = R[sd, 2] + .045 + .03 * rs.random(sd.sum())
    sg = np.sign(R[:, 0] + rs.normal(0, .002, k)); tip[L] = np.stack([sg[L] * (np.abs(R[L, 0]) * .55 + .034), 1.628 - rs.uniform(0, .035, L.sum()), .150 - .1 * np.abs(R[L, 0]) + rs.uniform(-.004, .006, L.sum())], 1); mid1 = R + N * (.016 + .012 * rs.random((k, 1))) + np.array([0, -.022, 0]); mid1[L] = R[L] + N[L] * .010 + np.stack([sg[L] * .012, 0 * R[L, 0] - .001, 0 * R[L, 0]], 1)
    return R, mid1, tip, N, L

def ring_shape(n, m):
    """A ring of twisted wire with a pin through it, lying flat: points, (triangles, normals)."""
    T, H = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(0, 2 * np.pi, m, endpoint=False), indexing='ij'); w = .0040 * (1 + .20 * np.sin(T * 12 + H)); c = np.stack([np.cos(T), np.sin(T), 0 * T], -1); N = c * np.cos(H)[..., None] + np.array([0, 0, 1.]) * np.sin(H)[..., None]; p = c * .021 + N * w[..., None]; i, j = np.meshgrid(np.arange(n), np.arange(m), indexing='ij'); a, b, c_, d = i * m + j, (i + 1) % n * m + j, (i + 1) % n * m + (j + 1) % m, i * m + (j + 1) % m; f = np.concatenate([np.stack([a, b, c_], -1).reshape(-1, 3), np.stack([a, c_, d], -1).reshape(-1, 3)])
    s = np.linspace(-1, 1, 8); h = np.linspace(0, 2 * np.pi, 5, endpoint=False); S_, H2 = np.meshgrid(s, h, indexing='ij'); ax = unit(np.array([.9, .42, 0])); sd = np.array([-ax[1], ax[0], 0]); N2 = sd * np.cos(H2)[..., None] + np.array([0, 0, 1.]) * np.sin(H2)[..., None]; p2 = ax * (S_ * .036)[..., None] + np.array([0, 0, .0055]) + N2 * (.0024 * (1.1 - np.abs(S_)) + .0005)[..., None]; i, j = np.meshgrid(np.arange(7), np.arange(5), indexing='ij'); a, b, c_, d = i * 5 + j, (i + 1) * 5 + j, (i + 1) * 5 + (j + 1) % 5, i * 5 + (j + 1) % 5; f2 = np.concatenate([np.stack([a, b, c_], -1).reshape(-1, 3), np.stack([a, c_, d], -1).reshape(-1, 3)]) + n * m
    return np.concatenate([p.reshape(-1, 3), p2.reshape(-1, 3)]), (np.concatenate([f, f2]), np.concatenate([N.reshape(-1, 3), N2.reshape(-1, 3)]))
def cloth():
    V, VT, F, FT, G, W, at, par, Q, P, D = dressed(); bf = F[G == 'body']; C = {k: np.load(f'{OUT}cloth_{k}.npz')['P'].astype('f8') for k in MESH}
    # nets: a softened copy of each sheet, looked up at few places
    net = {}; info = {}; smooth = lambda A, closed: (lambda q: q)(A)
    for k, (nu, nv, closed, x0, y0) in SHEETS.items():
        if k == 'beard':
            s, t = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv)); N = np.stack([s * (.080 - .045 * t), 1.665 - .33 * t, .118 + .050 * lean(t / .5) - .035 * s ** 2 * (1 - t) + .012 * t], -1)
        else:
            A = C[k]; h, w = A.shape[:2]; B = A.copy()
            for _ in range(int(3 * (w / nu / 2) ** 1.2)):
                B = np.concatenate([B[:, -1:], B, B[:, :1]], 1) if closed else np.concatenate([2 * B[:, :1] - B[:, 1:2], B, 2 * B[:, -1:] - B[:, -2:-1]], 1); B = (B[:, :-2] + 2 * B[:, 1:-1] + B[:, 2:]) / 4; B = np.concatenate([2 * B[:1] - B[1:2], B, 2 * B[-1:] - B[-2:-1]], 0); B = (B[:-2] + 2 * B[1:-1] + B[2:]) / 4
            i, j = np.meshgrid(np.arange(nu) * (w / nu if closed else (w - 1) / (nu - 1)), np.arange(nv) * (h - 1) / (nv - 1)); N = pick(B, i.ravel(), j.ravel(), closed).reshape(nv, nu, 3)
        net[k] = N
    # how firmly each point follows the body (1 = sewn on) and how far it may leave it, metres
    pts = []; 
    for k, (nu, nv, closed, x0, y0) in SHEETS.items():
        N = net[k].reshape(-1, 3); v = np.repeat(np.linspace(0, 1, nv), nu); y = N[:, 1]; hold = np.zeros(len(N)); far = np.full(len(N), .1); w = nearest(D, W, N, 24)
        legs = [i for i, n in enumerate(NAMES) if any(s in n for s in ('thigh', 'calf', 'foot', 'ball'))]; one = np.eye(NB)
        if k in ('coat', 'gown'):
            low = lean((1.02 - y) / .25)[:, None]; w0 = w.copy(); arms = [i for i, n in enumerate(NAMES) if any(s in n for s in ('upperarm', 'lowerarm', 'hand', 'clavicle', 'thumb', 'index', 'middle', 'ring', 'pinky'))]; w0[:, arms] = 0; w0 = w0 / np.maximum(w0.sum(1, keepdims=True), 1e-6); w = w0 * (1 - low) + one[IX['pelvis']] * low
            if k == 'gown': hold = np.where(y > 1.075, 1, 0); far = .02 + .75 * lean((1.09 - y) / .6)
            else: hold = np.where(y > 1.36, 1, 0) * 1.; far = .03 + .10 * lean((1.36 - y) / .25) + .95 * lean((1.12 - y) / .8)
        elif k[:6] == 'sleeve': hold = np.where(v < .15, 1, 0); far = .03 + .34 * lean((v - .2) / .8); s = k[-1]; c = N.reshape(nv, nu, 3).mean(1); wc = nearest(D, W, c, 40); fing = [i for i, n in enumerate(NAMES) if any(q in n for q in ('thumb', 'index', 'middle', 'ring', 'pinky', 'hand'))]; keep = [IX[n + '_' + s] for n in ('clavicle', 'upperarm', 'lowerarm')]; wc[:, IX['lowerarm_' + s]] += wc[:, fing].sum(1); z = np.zeros_like(wc); z[:, keep] = wc[:, keep]; z /= z.sum(1, keepdims=True); w = np.repeat(z, nu, 0)
        elif k == 'mantle': hold = np.where(v < .13, 1, 0); far = .012 + .05 * lean((v - .1) / .4) + .40 * lean((v - .4) / .6); w = nearest(D, W, N, 60)
        elif k == 'hood': up = lean((y - 1.60) / .09)[:, None]; base = one[IX['neck_01']] * .5 + one[IX['spine_03']] * .5; w = one[IX['head']] * up + base * (1 - up); hold = np.where(y < 1.625, 1, 0); far = .008 + .022 * v * lean((y - 1.64) / .1)
        elif k == 'beard': hold = np.where(v < .16, 1, 0); far = .03 + .30 * v; low = lean((1.60 - y) / .22)[:, None] * .55; w = one[IX['head']] * (1 - low) + one[IX['spine_03']] * low
        o, q = four(w); wn = np.zeros((len(N), NB)); np.put_along_axis(wn, o, q, 1); pts.append(dict(rest=undo(N, wn, at, Q, P), hang=N, bones=o, weights=q, hold=hold.astype('f4'), far=far.astype('f4')))
    # everything that shades everything
    sv, sf, n0 = [D], [bf], len(D)
    for k, A in C.items(): h, w = A.shape[:2]; f = grid(w, h, k in LOOP); sv.append(A.reshape(-1, 3)); sf.append(f + n0); n0 += w * h
    solids = BVHTree.FromPolygons(np.concatenate(sv).tolist(), np.concatenate(sf).tolist())
    # what lies under another layer is tucked in a little, so it can never show through
    OVER = {'gown': ('coat', 'mantle'), 'coat': ('mantle',), 'sleeve_l': ('mantle',), 'sleeve_r': ('mantle',), 'hood': ('mantle',)}; tree = {}
    for k, outer in OVER.items(): vs, fs, m0 = [], [], 0; [(vs.append(C[o].reshape(-1, 3)), fs.append(grid(C[o].shape[1], C[o].shape[0]) + sum(len(q) for q in vs[:-1]))) for o in outer]; tree[k] = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist())
    def covered(k, p, n):
        out = np.zeros(len(p)); d = np.array([[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]])
        for i in range(len(p)):
            a = unit(np.cross(n[i], [.3, 1, .2])); b = np.cross(n[i], a); o = mathutils.Vector((p[i] - n[i] * .03).tolist())
            for x, y in d: out[i] += tree[k].ray_cast(o, mathutils.Vector(unit(n[i] + a * x + b * y).tolist()), .16)[0] is not None
        return lean((out / 5 - .55) / .4)
    levels = []
    for l in range(4):
        X, NN, TC, OFF, ON, UVH, COL, TRI = [], [], [], [], [], [], [], []; HID = []; count = 0
        for k, (mu, mv) in MESH.items():
            nu, nv, closed, x0, y0 = SHEETS[k]; A = C[k]; h, w = A.shape[:2]; mu, mv = max(mu >> l, 10 if closed else 9), max(mv >> l, 5); mu = mu // 2 * 2
            # columns, and rows with a rolled hem (two more rows turned in behind the edge)
            cu = np.arange(mu + 1) / mu; rv = np.linspace(0, 1, mv); turnin = [(1, .0045), (.985, .0075)] if l < 2 else []; rows = [(q, 0.) for q in rv] + turnin; uu = np.tile(cu, len(rows)); vv = np.repeat([r[0] for r in rows], mu + 1); inn = np.repeat([r[1] for r in rows], mu + 1)
            p = pick(A, uu * (w if closed else w - 1), vv * (h - 1), closed); g = p.reshape(len(rows), mu + 1, 3)[:mv]; du = np.gradient(g, axis=1); dv = np.gradient(g, axis=0)
            if closed: du[:, 0] = du[:, -1] = (g[:, 1] - g[:, -2]) / 2
            n = unit(np.cross(du, dv)); out = 1 if k != 'hood' else 1; c0 = np.array([0, 0, .02]); 
            n = np.concatenate([n, n[-1:], n[-1:]][:1 + len(turnin)], 0).reshape(-1, 3); sx = np.minimum(uu * (nu if closed else nu - 1), (nu if closed else nu - 1) - .003); sy = np.minimum(vv * (nv - 1), nv - 1.003); s, T, B, Nn = surface(pad(net[k], closed), sx, sy); face = np.sign((n * Nn).sum(1).mean()); 
            lay = np.sign(((p - np.array([p[:, 0].mean() if k[:6] == 'sleeve' else 0, 0, p[:, 2].mean()])) * [1, 0, 1] * n).sum(1).mean()) if k != 'hood' else np.sign(((p - [0, 1.72, .06]) * n).sum(1).mean()); hid = covered(k, p, n * lay) if k in tree else np.zeros(len(p)); hid = np.maximum(hid, lean((p[:, 1] - 1.20) / .10)) if k == 'coat' else hid; p = p - n * lay * (inn + hid * .020)[:, None]; HID.append(hid); n = n * lay                                 # normals point out of the clothes
            e = p - s; off = np.stack([(e * T).sum(1), (e * B).sum(1), (e * Nn).sum(1)], 1); on = np.stack([(n * T).sum(1), (n * B).sum(1), (n * Nn).sum(1)], 1)
            lu = np.linalg.norm(np.diff(g, axis=1), axis=2).mean(0).sum(); lv = np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1).sum(); hem = (1 - vv) * lv + inn * 0; 
            if k == 'coat': hem = np.minimum(hem, np.minimum(uu, 1 - uu) * lu)
            if k == 'hood': hem = vv * lv
            f = grid(mu + 1, len(rows)); f = f if lay > 0 else f[:, ::-1]; f = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); f = f[:, ::-1] if ((np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]) * n[f[:, 0]]).sum(1) < 0).mean() > .5 else f
            X.append(p); NN.append(n); TC.append(np.stack([x0 + 1 + sx, y0 + 1 + sy], 1)); OFF.append(off); ON.append(on); UVH.append(np.stack([uu * lu, vv * lv, hem, np.full(len(p), {'gown': 2., 'mantle': 0., 'hood': 0.}.get(k, 1.))], 1)); COL.append(np.tile(COLOUR[k], (len(p), 1))); TRI.append(f + count); count += len(p)
        # the beard
        R, M1, TP, RN, L = BEARD; keep = np.arange(len(R)) % (1, 2, 5, 12)[l] == 0; seg = (6, 4, 3, 2)[l]; c, d, t = strips(R[keep], M1[keep], TP[keep], 0, seg, .0045, 3); wide = (.0021, .0032, .0062, .012)[l] * rs.uniform(.7, 1.3, len(c)); cen = np.array([0, 0, .055]); 
        radial = unit((c - cen) * [1, .25, 1]); side = unit(np.cross(d, radial) + rs.normal(0, .35, (len(c), 1, 3))); taper = (1 - t ** 2.2 * .88)[None, :, None] * wide[:, None, None]; a, b = c - side * taper, c + side * taper; p = np.stack([a, b], 2).reshape(-1, 3); n = np.repeat(unit(radial + rs.normal(0, .28, (len(c), 1, 3)))[:, :, None], 2, 2).reshape(-1, 3); nu, nv, closed, x0, y0 = SHEETS['beard']
        # the nearest place on the beard's own net
        gx = np.clip(p[:, 0] / (.080 - .045 * np.clip((1.665 - p[:, 1]) / .33, 0, 1)), -1, 1) * .5 + .5; gy = np.clip((1.665 - p[:, 1]) / .33, 0, 1); sx, sy = np.minimum(gx * (nu - 1), nu - 1.003), np.minimum(gy * (nv - 1), nv - 1.003); s, T, B, Nn = surface(pad(net['beard'], False), sx, sy); e = p - s; k_ = (seg + 1) * 2; i = np.arange(len(c))[:, None] * k_; q = np.arange(seg) * 2; f = np.stack([i + q, i + q + 1, i + q + 2, i + q + 2, i + q + 1, i + q + 3], -1).reshape(-1, 3)
        grey = rs.uniform(.70, 1.25, len(c)) * (.72 + .5 * lean((np.abs(R[keep][:, 0]) - .01) / .05)); deep = np.repeat((t * .55 + .45)[None], len(c), 0) * grey[:, None]; X.append(p); NN.append(n); TC.append(np.stack([x0 + 1 + sx, y0 + 1 + sy], 1)); OFF.append(np.stack([(e * T).sum(1), (e * B).sum(1), (e * Nn).sum(1)], 1)); ON.append(np.stack([(n * T).sum(1), (n * B).sum(1), (n * Nn).sum(1)], 1)); UVH.append(np.stack([np.tile([0, .01], len(p) // 2) + np.repeat(np.arange(len(c)), k_) * .013 % 1, np.repeat(np.tile(t, len(c)), 2) * .25, np.ones(len(p)), np.full(len(p), 3.)], 1)); COL.append(np.repeat(deep.reshape(-1), 2)[:, None] * [.330, .312, .300]); TRI.append(f + count); count += len(p)
        if l < 2:                                                                            # a twisted bronze ring and pin, fixed to the edge of the mantle
            nu, nv, closed, x0, y0 = SHEETS['mantle']; sx, sy = .55, .40 * (nv - 1); s, T, B, Nn = [q[0] for q in surface(pad(net['mantle'], False), np.array([sx]), np.array([sy]))]; e = pick(C['mantle'], np.array([sx / (nu - 1) * (C['mantle'].shape[1] - 1)]), np.array([.40 * (C['mantle'].shape[0] - 1)]), False)[0] - s; out = np.sign(Nn @ [0, 0, 1.]); R0, R1 = ring_shape(40 >> l, 8 >> l); base = np.array([e @ T, e @ B, e @ Nn + .010 * out]); k_ = len(R0); X.append(s + T * (R0[:, :1] + base[0]) + B * (R0[:, 1:2] + base[1]) + Nn * (R0[:, 2:] * out + base[2])); OFF.append(base + R0 * [1, 1, out]); q = R1[1] * [1, 1, out]; ON.append(q); NN.append(T * q[:, :1] + B * q[:, 1:2] + Nn * q[:, 2:]); TC.append(np.tile([x0 + 1 + sx, y0 + 1 + sy], (k_, 1))); UVH.append(np.tile([0, 0, 1, 4.], (k_, 1))); COL.append(np.tile([.30, .185, .075], (k_, 1))); TRI.append(R1[0] + count); count += k_
        X, NN, TC, OFF, ON, UVH, COL, TRI = [np.concatenate(q) for q in (X, NN, TC, OFF, ON, UVH, COL, TRI)]
        ao = shade(X, NN, solids, (28, 24, 20, 16)[l]); hid = np.concatenate(HID); wool = len(hid)
        e_ = np.concatenate([TRI[:, [0, 1]], TRI[:, [1, 2]], TRI[:, [2, 0]]]).astype('i8'); e_ = e_[(e_ < wool).all(1)]; deg = np.bincount(e_.ravel(), minlength=len(X)) + 1e-9      # no pinholes of shadow in a crease
        for _ in range((10, 5, 2, 1)[l]): m_ = (np.bincount(e_[:, 0], ao[e_[:, 1]], len(X)) + np.bincount(e_[:, 1], ao[e_[:, 0]], len(X))) / deg; ao = np.where(deg > 1, ao * .4 + m_ * .6, ao)
        ao[:wool] = np.maximum(ao[:wool], .30); hid = np.concatenate([hid, np.zeros(len(X) - len(hid))]); levels.append(dict(hid=hid, tc=TC, off=OFF, on=ON, uvh=UVH, col=COL, ao=ao, tri=TRI, x=X)); print('level', l, len(X), 'points', len(TRI), 'triangles, largest offset', np.abs(OFF).max(0).round(3), flush=True)
    np.savez_compressed(OUT + 'cloth.npz', **{f'{k}{l}': v for l, q in enumerate(levels) for k, v in q.items()}, **{f'net_{k}_{n}': v for n, q in zip(SHEETS, pts) for k, v in q.items()})


def patch(name, P, F, W, U=None):
    """A Blender mesh in the hanging pose that remembers its bones; F may be triangles or quads."""
    o = sheet(name, P, F); W4 = W.astype('f4'); me = o.data
    for i in np.nonzero(W4.max(0) > 1e-3)[0]:
        g = o.vertex_groups.new(name=NAMES[i]); w = W4[:, i]; q = np.round(w, 2)
        for v in np.unique(q):
            if v > 0: g.add(np.nonzero(q == v)[0].tolist(), float(v), 'REPLACE')
    if U is not None: uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', U.astype('f4').ravel())
    return o
def only(F, keep): F = F[keep]; used, inv = np.unique(F, return_inverse=True); return used, inv.reshape(F.shape)
def act(*obs):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
def modify(o, kind, **k):
    m = o.modifiers.new('m', kind); [setattr(m, a, b) for a, b in k.items()]; act(o); bpy.ops.object.modifier_apply(modifier='m')
def smart(o): act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.01); bpy.ops.object.mode_set(mode='OBJECT')
def scan(name, fid, scale, tint, sat=1., rough=1., bump=.6):
    """A material that wraps a scanned surface round a part from three sides."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale,) * 3; L.new(tc.outputs['Object'], mp.inputs[0]); d = f'{ROOT}/assets/raw/textures/{fid}/'
    def im(f, srgb): n = N.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(d + f); n.image.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; n.projection = 'BOX'; n.projection_blend = .25; L.new(mp.outputs[0], n.inputs[0]); return n
    c, a, h = im('Diffuse.jpg', True), im('arm.jpg', False), im('Displacement.jpg' if os.path.exists(d + 'Displacement.jpg') else 'Displacement.png', False); bw = N.new('ShaderNodeRGBToBW'); L.new(c.outputs[0], bw.inputs[0]); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[0].default_value = sat; L.new(bw.outputs[0], mx.inputs[6]); L.new(c.outputs[0], mx.inputs[7]); ml = N.new('ShaderNodeMix'); ml.data_type = 'RGBA'; ml.blend_type = 'MULTIPLY'; ml.inputs[0].default_value = 1; L.new(mx.outputs[2], ml.inputs[6]); ml.inputs[7].default_value = (*tint, 1); L.new(ml.outputs[2], b.inputs['Base Color'])
    s = N.new('ShaderNodeSeparateColor'); L.new(a.outputs[0], s.inputs[0]); q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = rough; L.new(s.outputs[1], q.inputs[0]); L.new(q.outputs[0], b.inputs['Roughness']); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .002; L.new(h.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal']); return m
def flesh():
    """Old weathered skin: thin and pale over bone, red where the frost bites (nose, cheeks, ears, knuckles), freckled with age, cut by fine lines."""
    m = bpy.data.materials.new('skin'); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; tc = N.new('ShaderNodeTexCoord'); co = tc.outputs['Object']
    def noise(scale, detail=6, stretch=(1, 1, 1), rough=.6): mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; L.new(co, mp.inputs[0]); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; L.new(mp.outputs[0], n.inputs['Vector']); return n.outputs[0]
    def ramp(v, a, b_, lo=0., hi=1.): r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = a, b_, lo, hi; r.interpolation_type = 'SMOOTHSTEP'; L.new(v, r.inputs[0]); return r.outputs[0]
    def math(op, a, b_): q = N.new('ShaderNodeMath'); q.operation = op; [L.new(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', x) for i, x in enumerate((a, b_))]; return q.outputs[0]
    def mix(f, a, b_): q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; L.new(f, q.inputs[0]) if hasattr(f, 'links') else setattr(q.inputs[0], 'default_value', f); [L.new(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', (*x, 1)) for i, x in ((6, a), (7, b_))]; return q.outputs[2]
    at_ = N.new('ShaderNodeVertexColor'); at_.layer_name = 'where'; sp = N.new('ShaderNodeSeparateColor'); L.new(at_.outputs[0], sp.inputs[0]); red, hollow, lips = sp.outputs; ge = N.new('ShaderNodeNewGeometry'); poi = ge.outputs['Pointiness']
    c = mix(ramp(noise(38), .35, .68), (.40, .235, .165), (.475, .300, .222)); c = mix(math('MULTIPLY', red, ramp(noise(120), .3, .7, .55, 1.)), c, (.40, .110, .080)); c = mix(math('MULTIPLY', hollow, .60), c, (.215, .115, .100)); c = mix(math('MULTIPLY', ramp(noise(210, 3), .62, .74), .45), c, (.20, .095, .055)); c = mix(math('MULTIPLY', lips, .75), c, (.29, .120, .105)); c = mix(ramp(poi, .50, .40, 0, .55), c, (.17, .075, .060)); L.new(c, b.inputs['Base Color']); L.new(ramp(noise(300), .3, .7, .46, .66), b.inputs['Roughness'])
    v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 1300; L.new(co, v.inputs['Vector']); lines = noise(70, 4, (1, 1, 4.5)); cross = noise(260, 5); h = math('ADD', math('MULTIPLY', v.outputs[0], .35), math('ADD', math('MULTIPLY', ramp(lines, .44, .54), 1.5), math('MULTIPLY', cross, .9))); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .40; bp.inputs['Distance'].default_value = .0009; L.new(h, bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal']); return m
def plain(name, col, rough): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; return m
def eye_paint():
    """Iris and white, by the angle from the eye's own looking direction (kept in the 'where' colour)."""
    m = bpy.data.materials.new('eye'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; a = N.new('ShaderNodeVertexColor'); a.layer_name = 'where'; r = N.new('ShaderNodeValToRGB'); s = N.new('ShaderNodeSeparateColor'); L.new(a.outputs[0], s.inputs[0]); L.new(s.outputs[0], r.inputs[0]); e = r.color_ramp; e.elements[0].position = 0; e.elements[0].color = (.012, .010, .010, 1); e.elements[1].position = 1; e.elements[1].color = (.40, .32, .29, 1)
    for p, c in ((.20, (.015, .013, .013)), (.25, (.36, .42, .36)), (.40, (.20, .29, .25)), (.46, (.035, .045, .042)), (.52, (.50, .45, .42))): q = e.elements.new(p); q.color = (*c, 1)
    L.new(r.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .08; return m

def body_parts():
    V, VT, F, FT, G, W, at, par, Q, P, D = dressed(); fresh(); full = np.zeros((len(V), NB)); full[:len(W)] = W; eyes = np.isin(G, ['helper-l-eye', 'helper-r-eye']); full[np.unique(F[eyes]), IX['head']] = 1; D = skin(V, full, at, Q, P); wf = full[F].mean(1); c = D[F].mean(1); bf = G == 'body'
    hand = [i for i, n in enumerate(NAMES) if any(s in n for s in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]; arm = [i for i, n in enumerate(NAMES) if any(s in n for s in ('upperarm', 'lowerarm'))] + hand; low = np.minimum(*[np.linalg.norm(c - P[IX['hand_' + s]], axis=1) for s in 'lr']); skin_ = bf & ((wf[:, IX['head']] > .5) | (c[:, 1] > 1.545) | (wf[:, hand].sum(1) > .35) | (low < .10)); obs = []
    n = np.zeros_like(D); q = F[bf]; m0 = np.cross(D[q[:, 2]] - D[q[:, 0]], D[q[:, 3]] - D[q[:, 1]]); [np.add.at(n, q[:, i], m0) for i in range(4)]; n = unit(n)
    def where(o, col): a = o.data.color_attributes.new('where', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype('f4').ravel())
    # skin
    u, f = only(F, skin_); p = D[u]; o = patch('skin', p, f, full[u], VT[FT[skin_]].reshape(-1, 2)); g = lambda x, y, z, r: np.exp(-(((np.abs(p[:, 0]) - x) / r) ** 2 + ((p[:, 1] - y) / r) ** 2 + ((p[:, 2] - z) / r) ** 2)); hd = full[u][:, IX['head']] > .5; tipf = full[u][:, [i for i in hand if NAMES[i][-3] in '23' or NAMES[i][-4] in '23']].sum(1)
    red = np.clip(g(0, 1.683, .176, .016) * 1.0 + g(.040, 1.690, .135, .020) * .75 + g(.086, 1.715, .02, .030) * .8 + g(0, 1.62, .13, .02) * .3, 0, 1) * hd + ~hd * (.25 + .45 * tipf); hollow = np.clip(g(.032, 1.728, .135, .013) * 1. + g(.052, 1.670, .10, .022) * .55 + g(.060, 1.745, .10, .015) * .35, 0, 1) * hd; lips = (np.exp(-((p[:, 1] - 1.660) / .0065) ** 2) * (np.abs(p[:, 0]) < .027) * (p[:, 2] > .135)) * hd; where(o, np.stack([red, hollow, lips], 1)); o.data.materials.append(flesh()); obs.append(o)
    # eyes: they look level, a little down
    for s in 'lr': k = G == f'helper-{s}-eye'; u, f = only(F, k); p = D[u]; ce = (p.min(0) + p.max(0)) / 2; d = unit(p - ce); a = np.arccos(np.clip(d @ unit(np.array([0, -.06, 1.])), -1, 1)) / 1.1; e = patch('eye_' + s, p, f, full[u]); where(e, np.stack([a, a, a], 1)); act(e); e.data.materials.append(eye_paint()); smart(e); obs.append(e)
    # linen shirt and wool trousers fill whatever the outer clothes leave open
    def grown(name, keep, by, ratio, mat): u, f = only(F, keep); o = patch(name, D[u] + n[u] * by, f, full[u]); modify(o, 'SMOOTH', factor=.5, iterations=4); modify(o, 'DECIMATE', ratio=ratio, use_collapse_triangulate=True); smart(o); o.data.materials.append(mat); obs.append(o); return o
    grown('shirt', bf & ((c[:, 1] > 1.38) | (wf[:, arm].sum(1) > .5)) & (c[:, 1] < 1.60) & (wf[:, hand].sum(1) < .10) & (wf[:, IX['head']] < .3), .004, .42, scan('shirt', 'rough_linen', .27, (.52, .47, .36), .15)); grown('trousers', bf & (c[:, 1] > .30) & (c[:, 1] < .78) & (wf[:, arm].sum(1) < .3), .005, .30, scan('trousers', 'poly_wool_herringbone', .27, (.16, .13, .11), .2))
    # boots: the real foot, thickened and closed over, with a sole
    for s, sg in (('l', 1), ('r', -1)):
        k = bf & (c[:, 1] < .46) & (c[:, 0] * sg > 0); u, f = only(F, k); p = D[u]; low = lean((.12 - p[:, 1]) / .08)[:, None]; b = patch('boot_' + s, p + n[u] * (.010 + .004 * low + .016 * lean((p[:, 1] - .33) / .10)[:, None]), f, full[u]); modify(b, 'SOLIDIFY', thickness=.012, offset=-1); modify(b, 'REMESH', mode='VOXEL', voxel_size=.0065); modify(b, 'SMOOTH', factor=.6, iterations=14); q = np.empty(len(b.data.vertices) * 3, 'f4'); b.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3); y = q[:, 2]; q[:, 2] = np.where(y < .016, .016 - (.016 - y) * .15, y) - .010; crease = np.sin(q[:, 2] * 95 + q[:, 0] * 30 + np.sin(q[:, 1] * 40)) * .0022 * np.exp(-((q[:, 2] - .14) / .06) ** 2); nv = np.empty(len(q) * 3, 'f4'); b.data.vertices.foreach_get('normal', nv); q += nv.reshape(-1, 3) * crease[:, None]; b.data.vertices.foreach_set('co', q.astype('f4').ravel()); b.data.update(); modify(b, 'DECIMATE', ratio=min(1, 3000 / len(b.data.polygons) / 2), use_collapse_triangulate=True)
        q = np.empty(len(b.data.vertices) * 3, 'f4'); b.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3); X = np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1); w = nearest(D[:len(W)], W, X, 6); b.vertex_groups.clear()
        for i in np.nonzero(w.max(0) > .01)[0]: gr = b.vertex_groups.new(name=NAMES[i]); [gr.add([int(j)], float(w[j, i]), 'REPLACE') for j in np.nonzero(w[:, i] > .01)[0]]
        b.data.materials.append(scan('boot', 'brown_leather', .40, (.42, .34, .30), .5, .95, 1.)); smart(b); obs.append(b)
    # belt with a hanging end, and the ring that closes the mantle
    gown = np.load(OUT + 'cloth_gown.npz')['P'].astype('f8'); rows = gown[:, :, 1].mean(1); j = int(np.argmin(np.abs(rows - 1.085))); ring = gown[j]; ring = ring[::2]; cen = ring.mean(0); r = ring - cen; rr = np.linalg.norm(r[:, [0, 2]], axis=1); 
    for _ in range(12): rr = (np.roll(rr, 1) + 2 * rr + np.roll(rr, -1)) / 4
    rr = np.maximum(rr, np.linalg.norm(r[:, [0, 2]], axis=1) * .985) + .004; d = unit(r * [1, 0, 1]); rr = rr - .020 * lean((.72 - d[:, 2]) / .25);       # under the coat at the sides and back
    prof = [(0, -.021), (.0045, -.020), (.006, 0), (.0045, .020), (0, .021)]; tilt = d[:, 2] * -.012; pts = np.concatenate([cen + d * (rr + a)[:, None] + np.stack([0 * rr, b + tilt, 0 * rr], 1) for a, b in prof]); w = np.zeros((len(pts), NB)); w[:, IX['pelvis']] = .5; w[:, IX['spine_01']] = .5; belt = patch('belt', pts, grid(len(ring), 5, True)[:, ::-1], w); belt.data.materials.append(scan('belt', 'brown_leather', .30, (.50, .36, .27), .8, .8, .8)); smart(belt); obs.append(belt)
    fr = cen + np.array([.035, 0, 0]) + np.array([0, 0, 1.]) * (rr[np.argmax(d[:, 2])] + .009); t = np.linspace(0, 1, 14); path = np.stack([fr[0] + .012 * np.sin(t * 2.2), 1.090 - .30 * t, fr[2] + .010 * np.sin(t * np.pi) + .012 * t], 1); a = [np.concatenate([path + [x, 0, z]]) for x, z in ((-.016, 0), (-.015, .004), (.015, .004), (.016, 0))]; pts = np.concatenate(a); w = np.zeros((len(pts), NB)); w[:, IX['pelvis']] = 1; tail = patch('tail', pts, grid(14, 4)[:, ::-1], w); tail.data.materials.append(belt.data.materials[0]); smart(tail); obs.append(tail)
    return obs, D, at, Q, P, full, F, W, V

KIND = {'skin': 0, 'brows': 5, 'eye': 1, 'boot': 2, 'belt': 2, 'tail': 2, 'shirt': 3, 'trousers': 3, 'ring': 4}
DENSE = {'head': 1., 'hands': .55, 'eye': .75, 'boot': .30, 'belt': .42, 'tail': .42, 'shirt': .12, 'trousers': .07, 'ring': .8, 'brows': .02}
def brows(V, F, W, D):
    """Two rows of coarse old eyebrow hair, growing out and down over the eyes."""
    head = W[:, IX['head']] > .5; tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); tri = tri[(tri < len(W)).all(1)]; tri = tri[head[tri].all(1)]; a, b, c = D[tri[:, 0]], D[tri[:, 1]], D[tri[:, 2]]; n = np.cross(b - a, c - a); ar = np.linalg.norm(n, axis=1) / 2; n = unit(n); m = (a + b + c) / 3; x, y, z = m.T; q = np.abs(x)
    line = 1.7475 + .010 * np.sin(np.clip((q - .012) / .042, 0, 1) * 2.4) - .10 * np.clip(q - .045, 0, 1); p = ar * np.exp(-((y - line) / .0045) ** 2) * (q > .011) * (q < .060) * (z > .08) * (n[:, 2] > 0); k = 330; r = np.random.default_rng(5); i = r.choice(len(tri), k, p=p / p.sum()); u, v = r.random((2, k)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; R = a[i] + (b - a)[i] * u[:, None] + (c - a)[i] * v[:, None]; N = n[i]; sg = np.sign(R[:, 0]); o = np.clip((np.abs(R[:, 0]) - .012) / .045, 0, 1)
    L = r.uniform(.007, .014, k); d = unit(np.stack([sg * (.55 + .7 * o), .50 - 1.0 * o + r.normal(0, .25, k), .35 + 0 * o], 1)); return strips(R, R + N * .004 + d * (L * .5)[:, None], R + N * .003 + d * L[:, None] + np.array([0, -.004, 0]), 0, 3, .0012, 9) + (N,)
def joined(obs, name): act(*obs); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; return o
def pull(o, at, Q, P):
    """Mesh -> arrays split where the picture sheet is cut, laid back into the rest pose."""
    me = o.data; me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', T); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers['UVMap'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty_like(co).ravel(); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); tm = np.empty(len(me.loop_triangles), 'i4'); me.loop_triangles.foreach_get('material_index', tm)
    X = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1).astype('f8'); N = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1).astype('f8'); w = np.zeros((len(X), NB)); names = [NAMES.index(g.name) if g.name in NAMES else -1 for g in o.vertex_groups]
    for i, v in enumerate(me.vertices):
        for g in v.groups:
            if names[g.group] >= 0: w[i, names[g.group]] += g.weight
    w /= np.maximum(w.sum(1, keepdims=True), 1e-6); mats = [m.name.split('.')[0] for m in me.materials]; lk = np.zeros(len(lv), 'i4'); lk[T.reshape(-1, 3)] = tm[:, None]
    key = np.concatenate([lv[:, None], np.round(uv * 8192).astype('i4'), lk[:, None]], 1); used = key[T]; uq, first, inv = np.unique(used, axis=0, return_index=True, return_inverse=True); vi = uq[:, 0]; L = T[first]; o4, q4 = four(w[vi]); wn = np.zeros((len(vi), NB)); np.put_along_axis(wn, o4, q4, 1); R = np.stack([rot(np.broadcast_to(Q, (NB, 4)), np.broadcast_to(e, (NB, 3))) for e in np.eye(3)], -1); A = np.einsum('nb,bij->nij', wn, R)
    return dict(hang=X[vi], hangn=N[vi], pos=undo(X[vi], wn, at, Q, P), nor=unit(np.einsum('nij,ni->nj', A, N[vi])), uv=uv[L], bones=o4, weights=q4, kind=np.array([KIND.get(mats[k].split('_')[0], 3) for k in uq[:, 3]]), tri=inv.reshape(-1, 3))
def build_body():
    import time; t0 = time.time(); obs, D, at, Q, P, full, F, W, V = body_parts(); c, d, t, N = brows(V, F, W, D); wide = .00034 * (1 - t ** 2 * .8)[None, :, None]; side = unit(np.cross(d, N[:, None])); a, b = c - side * wide, c + side * wide; p = np.stack([a, b], 2).reshape(-1, 3); k = 8; i = np.arange(len(c))[:, None] * k; q = np.arange(3) * 2; f = np.stack([i + q, i + q + 1, i + q + 3, i + q + 2], -1).reshape(-1, 4); w = np.zeros((len(p), NB)); w[:, IX['head']] = 1; e = patch('brows', p, f, w, np.tile([[0, 0], [1, 0], [1, 1], [0, 1]], (len(f), 1)) * .001); e.data.materials.append(plain('brows', (.23, .215, .20), .7)); obs.append(e)
    # every part takes room on the picture sheet by how closely it will be looked at
    for o in obs:
        me = o.data; me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, 'f4'); L = me.uv_layers['UVMap'].data; L.foreach_get('uv', uv); uv = uv.reshape(-1, 2); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); T = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', T); T = T.reshape(-1, 3); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); X = co[lv]; A3 = np.linalg.norm(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]), axis=1); E, G_ = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]; A2 = np.abs(E[:, 0] * G_[:, 1] - E[:, 1] * G_[:, 0]); groups = {'head': X[:, 2] > 1.5, 'hands': X[:, 2] <= 1.5} if o.name == 'skin' else {o.name.split('_')[0]: np.ones(len(X), bool)}
        for g, m in groups.items(): mt = m[T].all(1); uv[m] *= DENSE[g] * np.sqrt(A3[mt].sum() / max(A2[mt].sum(), 1e-12))
        if o.name == 'skin': uv[groups['hands']] += [3, 0]
        L.foreach_set('uv', uv.ravel())
    o = joined(obs, 'magus'); act(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.004, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('packed', round(time.time() - t0), 's', flush=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 4; sc.cycles.use_denoising = False; sc.render.bake.margin = 8; img = {}
    for k in ('colour', 'rough', 'normal'):
        im = bpy.data.images.new(k, 1024, 1024, float_buffer=k != 'colour'); im.colorspace_settings.name = 'sRGB' if k == 'colour' else 'Non-Color'; img[k] = im
        for m in o.data.materials: n = m.node_tree.nodes.get('bake') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'bake'; n.image = im; m.node_tree.nodes.active = n
        act(o)
        if k == 'colour': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
        elif k == 'rough': bpy.ops.object.bake(type='ROUGHNESS')
        else: bpy.ops.object.bake(type='NORMAL')
        px = np.empty(1024 * 1024 * 4, 'f4'); im.pixels.foreach_get(px); np.save(OUT + f'atlas_{k}.npy', px.reshape(1024, 1024, 4)[::-1].astype('f2')); Image.fromarray((np.clip(px.reshape(1024, 1024, 4)[::-1, :, :3], 0, 1) * 255 + .5).astype('u1')).save(OUT + f'atlas_{k}.png')
    print('painted', round(time.time() - t0), 's', flush=True); C = {k: np.load(f'{OUT}cloth_{k}.npz')['P'].astype('f8') for k in MESH}; sv, sf, n0 = [D[:13380]], [F[(F < 13380).all(1)]], 13380
    for k, A in C.items(): h, w_ = A.shape[:2]; sv.append(A.reshape(-1, 3)); sf.append(grid(w_, h, k in LOOP) + n0); n0 += w_ * h
    solids = BVHTree.FromPolygons(np.concatenate(sv).tolist(), np.concatenate(sf).tolist()); out = {}
    for l, ratio in enumerate((1, .42, .16, .05)):
        q = o
        if l: q = o.copy(); q.data = o.data.copy(); bpy.context.collection.objects.link(q); modify(q, 'DECIMATE', ratio=ratio, use_collapse_triangulate=True)
        r = pull(q, at, Q, P); r['ao'] = shade(r['hang'], r['hangn'], solids, 28); r['ao'] = np.where(r['kind'] == 3, np.maximum(r['ao'], np.where(r['pos'][:, 1] < .9, .22, .40)), r['ao']); [out.__setitem__(f'{k}{l}', v) for k, v in r.items()]; print('level', l, len(r['pos']), 'points', len(r['tri']), 'triangles', round(time.time() - t0), 's', flush=True)
    np.savez_compressed(OUT + 'body.npz', **out)

def write():
    """One file of plain numbers for the game, and a list of where each part starts."""
    C, B, sk_ = np.load(OUT + 'cloth.npz'), np.load(OUT + 'body.npz'), json.load(open(OUT + 'skeleton.json')); blob = bytearray(); parts = {}
    def put(name, a, kind): a = np.ascontiguousarray(a, kind); blob.extend(b'\0' * (-len(blob) % 4)); parts[name] = [len(blob), a.size, a.dtype.name]; blob.extend(a.tobytes())
    i16 = lambda x, s: np.clip(np.round(x / s * 32767), -32767, 32767); u8 = lambda x: np.clip(np.round(x * 255), 0, 255)
    for l in range(4):
        g = lambda k: C[f'{k}{l}']; tri = g('tri'); put(f'c{l}_tc', g('tc'), 'f4'); put(f'c{l}_off', i16(np.concatenate([g('off'), g('ao')[:, None] * .2], 1), .2), 'i2'); put(f'c{l}_on', np.round(np.concatenate([g('on'), g('hid')[:, None]], 1) * 127), 'i1'); put(f'c{l}_uvh', g('uvh'), 'f4'); put(f'c{l}_col', u8(np.concatenate([np.clip(g('col'), 0, 1) ** .5, np.zeros((len(g('col')), 1))], 1)), 'u1'); put(f'c{l}_tri', tri, 'u4')
        g = lambda k: B[f'{k}{l}']; put(f'b{l}_pos', g('pos'), 'f4'); put(f'b{l}_nor', np.concatenate([np.round(g('nor') * 127), np.round(g('ao')[:, None] * 127)], 1), 'i1'); uv = g('uv').copy(); uv[:, 1] = 1 - uv[:, 1]; put(f'b{l}_uv', np.concatenate([uv, g('kind')[:, None]], 1), 'f4'); put(f'b{l}_bones', g('bones'), 'u1'); put(f'b{l}_weights', u8(g('weights')), 'u1'); put(f'b{l}_tri', g('tri'), 'u4')
    for k in SHEETS: put(f'net_{k}', np.concatenate([C[f'net_{n}_{k}'].reshape(len(C[f'net_hold_{k}']), -1) for n in ('rest', 'bones', 'weights', 'hold', 'far', 'hang')], 1), 'f4')            # 3 + 4 + 4 + 1 + 1 + 3
    d = ROOT + '/public/assets/magus/'; os.makedirs(d, exist_ok=True); open(d + 'magus.bin', 'wb').write(blob); json.dump(dict(parts=parts, sheets={k: dict(nu=v[0], nv=v[1], closed=v[2], x=v[3], y=v[4]) for k, v in SHEETS.items()}, width=WIDTH, height=HEIGHT, skeleton=sk_), open(d + 'magus.json', 'w'), separators=(',', ':')); print('magus.bin', len(blob) >> 10, 'KB')

if __name__ == '__main__':
    if sys.argv[1] == 'cloth':
        V, VT, F, FT, G, W, at, par, Q, P, D = dressed(); BEARD = make_beard(V, F, W, D); cloth()
    if sys.argv[1] == 'body': build_body()
    if sys.argv[1] == 'write': write()
    if sys.argv[1] == 'parts':
        obs, *_ = body_parts(); print([(o.name, len(o.data.vertices), sum(len(p.vertices) - 2 for p in o.data.polygons)) for o in obs]); s_ = '/tmp/claude-0/s/424807734066/scratchpad/shots/'; look(s_ + 'mg_parts.png', None, azs=(-25, 30), el=5, size=(560, 900), samples=10, dist=3.6, at=(0, 0, .94), r=1.0, sun=(3.2, (.9, 0, .7))); look(s_ + 'mg_face.png', None, azs=(-30, 25), el=0, size=(560, 560), samples=16, dist=3.6, at=(0, -.05, 1.70), r=.17, sun=(3.2, (.9, 0, .5)))
