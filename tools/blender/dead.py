"""The clothes of the walker, cut as sheets around his starved body and left to fall by the cloth solver while he stands as he mostly does: hunched, arms hanging wide.
Run: python tools/blender/dead.py drape <legs|tunic|sleeves|hood|shawl|scarf>   (each keeps assets/work/dead/w_<name>.npz; shawl after tunic and sleeves, scarf and hood after shawl)
     python tools/blender/dead.py look out.png"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE) + '/motion', os.path.dirname(HERE)]
from magus import *            # sheet, grid, fall, solid, read, skin, NAMES, IX, unit
import dead_body
OUT = ROOT + '/assets/work/dead/'; lean = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); FING = ('thumb', 'index', 'middle', 'ring', 'pinky')

def claw(side, palm_at):
    """fingers half bent and spread, as they are when nothing is held"""
def stand(kind):
    """The body in the pose it mostly stands in: posed points and the turns and places of its bones."""
    V, VT, F, FT, G, W, at, par, end = dead_body.make(kind); q = np.load(f'{OUT}{kind}_stand.npz'); L = np.zeros((len(at), 4)); L[:, 3] = 1; L[:22] = q['L']; h = hinges(at, end)
    for i, (ax, palm, fan, j, th) in h.items(): L[i] = mul(turn(palm, fan * 7 if j == 0 else 0), turn(ax, (8, 34, 30)[j] if not th else (5, 18, 22)[j]))
    Q = np.zeros((len(at), 4)); P = np.zeros((len(at), 3)); Q[0] = L[0]; P[0] = q['hip']
    for i, p in enumerate(par):
        if p >= 0: Q[i] = mul(Q[p], L[i]); P[i] = P[p] + rot(Q[p], at[i] - at[p])
    D = skin(V, W, at, Q, P); g = D[:dead_body.N, 1].min(); D[:, 1] -= g; P[:, 1] -= g; return dict(V=V, VT=VT, F=F, FT=FT, G=G, W=W, at=at, par=par, end=end, Q=Q, P=P, D=D)
def hinges(at, end):
    """for every finger joint: the axis it folds about, the palm's side, its place in the fan, which joint, thumb or not"""
    o = {}
    for s in ('_l', '_r'):
        A = lambda n: at[IX[n + s]]; palm = unit(np.cross(unit(A('middle_01') - A('hand')), unit(A('index_01') - A('pinky_01')))) * (1 if s == '_l' else -1)
        for k, f in enumerate(FING):
            for j in range(3): i = IX[f'{f}_0{j + 1}{s}']; d = unit(end[i] - at[i]); o[i] = (-unit(np.cross(d, palm)), palm, (2 - k) * (1 if s == '_l' else -1), j, f == 'thumb')
    return o
def limb(names): return [IX[n] for n in names]
def reach(X, c, u, v, n, th, band=.03):
    """How far these points stand off the middle c in every direction of the plane u, v (a taut string round them)."""
    o = X - c; p = o[np.abs(o @ n) < band]
    if len(p) < 6: return np.full(len(th), .05)
    p = np.stack([p @ u, p @ v], 1); p = p[np.linalg.norm(p, axis=1) < .32]; a = np.linspace(0, 2 * np.pi, 48, endpoint=False); d = np.stack([np.cos(a), np.sin(a)], 1); h = (p @ d.T).max(0); q = np.stack([np.cos(th), np.sin(th)], 1)
    k = q @ d.T; return np.where(k > .25, np.maximum(h, .015)[None] / np.maximum(k, .25), 9.).min(1)
def tube(X, path, front, nu, nv, room, band=.03):
    """A sleeve of cloth along a path: rings around whatever points X lie there, with room(t, th) to spare. th runs from the front to his left."""
    path = np.array(path); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; t = np.linspace(0, 1, nv); g = np.linspace(0, 1, 400); c = np.stack([np.interp(g * s[-1], s, path[:, k]) for k in range(3)], 1); k = np.hanning(61); k /= k.sum(); c = np.stack([np.convolve(np.pad(c[:, j], 30, 'reflect', reflect_type='odd'), k, 'valid') for j in range(3)], 1)
    c = np.stack([np.interp(t, g, c[:, j]) for j in range(3)], 1); n = unit(np.gradient(c, axis=0)); th = np.linspace(0, 2 * np.pi, nu, endpoint=False); R = []; out = []
    for i in range(nv): u = unit(np.array(front, 'f8') - n[i] * (n[i] @ front)); v = np.cross(u, n[i]); R.append(reach(X, c[i], u, v, n[i], th, band)); out.append((u, v))
    R = np.array(R); w = np.hanning(9); w /= w.sum(); R = np.stack([np.convolve(np.pad(R[:, j], 4, 'edge'), w, 'valid') for j in range(nu)], 1); return np.stack([c[i] + (np.cos(th)[:, None] * out[i][0] + np.sin(th)[:, None] * out[i][1]) * (R[i] + room(t[i], th))[:, None] for i in range(nv)]), s[-1]

def let(o, pin, frames, loose=.0, stiff=10, bend=.3, mass=.3, own=0, gap=.004, quality=5):
    """One sheet falls. loose: how much larger the cloth is cut than the shape it starts in, so it has to fold."""
    g = o.vertex_groups.new(name='pin'); q = np.round(pin, 2)
    for w in np.unique(q):
        if w > 0: g.add(np.nonzero(q == w)[0].tolist(), float(w), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .5; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = 8; s.shear_damping = 6; s.bending_damping = .6; s.air_damping = 2.5; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -loose
    c = m.collision_settings; c.use_collision = True; c.distance_min = gap; c.collision_quality = 3; c.use_self_collision = own > 0; c.self_distance_min = max(own, .001); m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; sc = bpy.context.scene; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    P = read(o); o.modifiers.remove(m); return P
def clear(A, X, F, d=.012):
    """Points of a sheet that start inside the body, or too near, are moved out."""
    from mathutils.bvhtree import BVHTree; import mathutils
    t = BVHTree.FromPolygons(X.tolist(), F.tolist()); A = A.reshape(-1, 3).copy()
    for i in range(len(A)):
        q, n, _, l = t.find_nearest(mathutils.Vector(A[i].tolist()))
        if q is None: continue
        s = 1 if (mathutils.Vector(A[i].tolist()) - q).dot(n) >= 0 else -1
        if l * s < d and l < .08: A[i] = np.array(q) + np.array(n) * d
    return A
def taut(X):
    """the smooth hull of some points, as points and triangles facing out"""
    from scipy.spatial import ConvexHull
    h = ConvexHull(X); T = h.simplices.copy(); c = X.mean(0); n = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); k = (n * (X[T].mean(1) - c)).sum(1) < 0; T[k] = T[k][:, ::-1]; u, i = np.unique(T, return_inverse=True); return X[u], i.reshape(T.shape)
def only(D, F, keep): f = F[keep[F].all(1)]; used, inv = np.unique(f, return_inverse=True); return D[used], inv.reshape(f.shape)
def simple(o, faces):
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces / max(1, len(o.data.polygons))); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; return o
def drape(what):
    import time; t0 = time.time(); fresh(); B = stand('walker'); D, W, P, Q, F, G = (B[k] for k in 'DWPQFG'); N = dead_body.N; J = lambda n: P[IX[n]]; bf = F[G == 'body']; r = np.random.default_rng(3)
    part = lambda *k: D[:N][W[:N][:, [i for i, n in enumerate(NAMES) if any(s in n for s in k)]].sum(1) > .5]; torso = part('spine', 'pelvis', 'thigh', 'clavicle')
    mass = lambda *k: W[:, [i for i, n in enumerate(NAMES) if any(s in n for s in k)]].sum(1); solidof = lambda keep, faces=2200: solid(simple(sheet('body', *only(D, bf, keep)), faces), .005)
    save = lambda k, A: (np.savez(f'{OUT}w_{k}.npz', P=A), print(k, A.shape, 'low', A[..., 1].min().round(2), 'seconds', round(time.time() - t0), flush=True))
    def under(*names):
        for k in names: d = np.load(f'{OUT}w_{k}.npz')['P']; h, w = d.shape[:2]; solid(sheet(k, d.reshape(-1, 3), grid(w, h, True)), .005)
    if what == 'legs':                       # wide old trousers, bound at the shin: more cloth than leg, so it sags in rings above the binding
        for s in ('l', 'r'):
            fresh(); solidof(mass('thigh_' + s, 'calf_' + s, 'foot_' + s) > .35, 1500)
            leg = part('thigh_' + s, 'calf_' + s); hip, kn, an = J('thigh_' + s), J('calf_' + s), J('foot_' + s); top = hip + (hip - kn) * .06; low = kn + (an - kn) * .74; nu, nv = 60, 80
            A, L = tube(leg, [top, kn, low], [0, 0, 1], nu, nv, lambda t, th: .012 + .040 * lean(t / .25) * (1 - lean((t - .86) / .14)) + .010 * np.sin(th * 5 + 2 * t) * lean(t * 4) * (1 - lean((t - .8) / .2)))
            t = np.linspace(0, 1, nv); pin = np.where((t < .06) | (t > .96), 1., 0.); o = sheet('leg' + s, A.reshape(-1, 3), grid(nu, nv, True)); save('leg_' + s, let(o, np.repeat(pin, nu), 34, .13, 9, .25).reshape(nv, nu, 3))
    if what == 'tunic':                      # a sack of a shirt, tied at the waist, in rags to the knee
        solidof(mass('hand', 'arm', 'head', *FING) < .4); nu, nv = 140, 104; w = J('pelvis') + [0, .06, 0]; path = [J('neck_01') + (J('neck_01') - J('spine_03')) * .1, J('spine_03'), J('spine_02'), J('spine_01'), w, w + [0, -.20, -.01], w + [0, -.60, -.02]]
        A, L = tube(torso, path, [0, 0, 1], nu, nv, lambda t, th: .012 + .020 * np.exp(-((t - .26) / .10) ** 2) + .090 * lean((t - .50) / .5) + (.004 + .022 * lean((t - .45) / .3)) * np.sin(th * 13 + 2 * np.sin(th * 3)), .035); t = np.linspace(0, 1, nv); y = np.linalg.norm(A.mean(1) - w, axis=1); belt = int(np.argmin(y))
        pin = np.where((np.arange(nv) < 10) | (np.abs(np.arange(nv) - belt) < 2), 1., 0.); print('belt row', belt); o = sheet('tunic', A.reshape(-1, 3), grid(nu, nv, True)); np.save(OUT + 'belt.npy', belt); save('tunic', let(o, np.repeat(pin, nu), 46, .07, 10, .28).reshape(nv, nu, 3))
    if what == 'sleeves':
        for s in ('l', 'r'):
            fresh(); solidof(mass('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, 'clavicle_' + s) > .35, 1200)
            arm = part('upperarm_' + s, 'lowerarm_' + s); a, e, h = J('upperarm_' + s), J('lowerarm_' + s), J('hand_' + s); nu, nv = 52, 60; A, L = tube(arm, [a - (e - a) * .10, e, e + (h - e) * .52], [0, .2, 1], nu, nv, lambda t, th: .014 + .030 * lean(t / .3) + .012 * np.sin(th * 7 + 1.5 * t) * lean(t * 3)); pin = np.where(np.linspace(0, 1, nv) < .08, 1., 0.); o = sheet('sleeve' + s, A.reshape(-1, 3), grid(nu, nv, True)); save('sleeve_' + s, let(o, np.repeat(pin, nu), 36, .10, 9, .22).reshape(nv, nu, 3))
    neck, ax = J('neck_01'), unit(J('head') - J('spine_03'))
    if what == 'shawl':                      # a torn blanket round the shoulders
        solidof(mass('hand', 'head', 'lowerarm', 'thigh', 'calf', *FING) < .4); under('tunic', 'sleeve_l', 'sleeve_r'); nu, nv = 150, 50; f = unit(np.array([0, 0, 1.]) - ax * ax[2]); l = np.cross(ax, f) * 1.; l = l * np.sign(l[0]); th = np.linspace(0, 2 * np.pi, nu, endpoint=False); v = np.linspace(0, 1, nv); c = neck + ax * .035
        A = np.stack([c + (np.cos(th)[:, None] * f + np.sin(th)[:, None] * l) * (.080 + q * (.36 + .05 * np.cos(th)) * .93)[:, None] - ax * (q * .13)[..., None] + (np.sin(th * 9 + 2 * np.sin(th * 2)) * .012 * q)[:, None] * ax for q in v]); o = sheet('shawl', A.reshape(-1, 3), grid(nu, nv, True)); save('shawl', let(o, np.repeat(np.where(v < .06, 1., 0.), nu), 48, .05, 14, .7, .4, gap=.006).reshape(nv, nu, 3))
    if what == 'scarf':                      # a long cloth wound loosely round the neck: a wide band that sinks into folds over the chest
        solidof(mass('hand', 'lowerarm', 'thigh', 'calf', 'pelvis', *FING) < .4, 3000); under('shawl'); nu, nv = 116, 36; f = unit(np.array([0, 0, 1.]) - ax * ax[2]); l = np.cross(ax, f); l = l * np.sign(l[0]); th = np.linspace(0, 2 * np.pi, nu, endpoint=False); v = np.linspace(0, 1, nv); A = []
        for q in v: front = (1 + np.cos(th)) / 2; A.append(neck + ax * (.115 - .21 * q)[..., None] + (np.cos(th)[:, None] * f + np.sin(th)[:, None] * l) * (.112 + .035 * np.sin(np.pi * q) + front * (.030 + .085 * np.sin(np.pi * q ** .8)) + .007 * np.sin(th * 7 + q * 9))[:, None] - np.array([0, 1., 0]) * (front ** 2 * (.03 + .10 * q))[:, None] + ax * .03)
        A = np.array(A); o = sheet('scarf', A.reshape(-1, 3), grid(nu, nv, True)); save('scarf', let(o, np.repeat(np.where((v < .03) | (v > .98), .25, 0.), nu), 36, .10, 13, .5, .4, own=.006, gap=.006, quality=4).reshape(nv, nu, 3))
    if what == 'dress':                      # the wraith: a shift worn to threads, longer than she is, standing in a wind that never stops
        fresh(); B = stand('wraith'); D, W, P, Q, F, G = (B[k] for k in 'DWPQFG'); bf = F[G == 'body']; J = lambda n: P[IX[n]]; mass = lambda *k: W[:, [i for i, n in enumerate(NAMES) if any(s in n for s in k)]].sum(1); torso = D[:N][mass('spine', 'pelvis', 'thigh', 'clavicle')[:N] > .5]; solid(simple(sheet('body', *only(D, bf, mass('hand', 'arm', 'head', 'foot', 'ball', *FING) < .4)), 2200), .005)
        nu, nv = 132, 128; w = J('pelvis'); A, L = tube(torso, [J('neck_01') + (J('neck_01') - J('spine_03')) * .05, J('spine_03'), J('spine_02'), J('spine_01'), w, w + [0, -.35, -.05], w + [0, -1.02, -.16]], [0, 0, 1], nu, nv, lambda t, th: .010 + .10 * lean((t - .34) / .66) + (.003 + .035 * lean((t - .38) / .4)) * np.sin(th * 15 + 2 * np.sin(th * 3)), .035)
        bpy.ops.object.effector_add(type='WIND', location=(0, -3, 1)); e = bpy.context.object; e.rotation_euler = (-np.pi / 2, 0, 0); e.field.strength = 9; e.field.flow = .4; bpy.ops.object.effector_add(type='TURBULENCE', location=(0, 0, .6)); bpy.context.object.field.strength = 3; bpy.context.object.field.size = .35
        v = np.arange(nv); o = sheet('dress', A.reshape(-1, 3), grid(nu, nv, True)); save('dress', let(o, np.repeat(np.where(v < 14, 1., np.where(v < 34, .25, 0.)), nu), 54, .06, 8, .15, .16).reshape(nv, nu, 3))
    if what == 'hood':                       # cut on the head as it is at rest, then carried to where the head hangs
        HULL = taut(D[:N][W[:N][:, IX['head']] > .75]); solid(sheet('body', *HULL), .003); V, at, h = B['V'], B['at'], IX['head']; nu, nv = 108, 60; X = V[:N][W[:N, h] > .6]; top = X[:, 1].max(); mid = np.array([0, top - .118, (X[:, 2].min() + X[:, 2].max()) / 2 - .010]); u = np.linspace(-1, 1, nu); m = np.abs(u); a = u * np.radians(158); v = np.linspace(0, 1, nv)
        rim = np.stack([np.sin(a) * .104, mid[1] + .006 + np.where(np.abs(a) < np.pi / 2, np.cos(a) * .132, np.cos(a) * .215), mid[2] + .128 - .030 * m ** 2 - .05 * np.clip(m - .8, 0, 1)], 1); th = np.radians(20 + 100 * np.clip(m / .58, 0, 1)); f_ = np.clip((m - .58) / .42, 0, 1); e_ = lean(f_)
        sy = mid[1] + .142 * np.cos(th); sz = mid[2] - .136 * np.sin(th); seam = np.stack([0 * u, sy + (-.12 - .07) * f_, sz + (mid[2] - .110 - (mid[2] - .136 * np.sin(np.radians(120)))) * e_], 1); A = []
        for q in v: p = rim * (1 - q) + seam * q; b = np.sin(np.pi * min(q, 1)) ** .8; p[:, 0] += np.sign(u) * np.abs(np.sin(a)) ** .7 * .046 * b * np.clip(m * 4, 0, 1); p[:, 1] += .050 * b * np.cos(np.clip(a, -np.pi / 2, np.pi / 2)); A.append(p)
        A = np.array(A).reshape(-1, 3); w = np.zeros((len(A), len(at))); low = lean((mid[1] - .10 - A[:, 1]) / .10); w[:, h] = 1 - low * .6; w[:, IX['neck_01']] = low * .6; A = skin(A, w, at, Q, P); pin = np.where((np.tile(m, nv) > .93) | (np.repeat(v, nu) > .985) & (np.tile(m, nv) > .5), 1., 0.) + 0.; A = clear(A, *HULL, .010); o = sheet('hood', A, grid(nu, nv)); save('hood', let(o, np.clip(pin, 0, 1), 30, .035, 14, 1.2, .3, gap=.004, quality=8).reshape(nv, nu, 3))
def show(out, azs=(20, 80, 200), size=(420, 760)):
    fresh(); B = stand('walker'); obs = [(sheet('body', B['D'], B['F'][np.isin(B['G'], ['body', 'helper-l-eye', 'helper-r-eye'])]), (.30, .27, .25))]
    for k, c in (('leg_l', (.11, .10, .09)), ('leg_r', (.11, .10, .09)), ('tunic', (.10, .095, .09)), ('sleeve_l', (.12, .11, .10)), ('sleeve_r', (.12, .11, .10)), ('shawl', (.075, .07, .068)), ('scarf', (.10, .09, .085)), ('hood', (.085, .08, .077))):
        if os.path.exists(f'{OUT}w_{k}.npz'): d = np.load(f'{OUT}w_{k}.npz')['P']; h, w = d.shape[:2]; obs.append((sheet(k, d.reshape(-1, 3), grid(w, h, k != 'hood')), c))
    for ob, c in obs: ob.data.materials.append(material(ob.name, color=c, rough=.9))
    look(out, None, azs=azs, el=5, size=size, samples=8, dist=3.5, at=(0, -.12, .84), r=.98, sun=(3.2, (.9, 0, .7)))
if __name__ == '__main__':
    if sys.argv[1] == 'drape': [drape(k) for k in sys.argv[2:]]
    if sys.argv[1] == 'look': show(sys.argv[2])
