"""The magus. Clothes are cut as sheets of cloth around the real body and left to fall by Blender's cloth solver, layer over layer, so every fold is a real one.
Run: python tools/blender/magus.py drape <gown|sleeve_l|sleeve_r|coat|mantle|hood> [fineness]   (each keeps assets/work/magus/cloth_<name>.npz; the coat needs the gown first)
     python tools/blender/magus.py look out.png   (a test picture of what is draped so far)"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE) + '/motion', os.path.dirname(HERE)]
import numpy as np, bpy
from lib import *
import human, motion.skeleton as sk
from glb import mul, rot
OUT = ROOT + '/assets/work/magus/'; NAMES = sk.ORDER; IX = {n: i for i, n in enumerate(NAMES)}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def turn(axis, deg): a = np.radians(deg) / 2; return np.array([*(unit(np.array(axis, 'f8')) * np.sin(a)), np.cos(a)])

def body():
    V, VT, F, FT, G, B = sk.magus(); n = 13380; W = human.weights(n, NAMES); at = np.array([B[k][0] for k in NAMES]); par = [NAMES.index(B[k][2]) if B[k][2] in NAMES else -1 for k in NAMES]; return V, VT, F, FT, G, W, at, par
def pose(at, par, turns, hip=None):
    """World turn and place of every bone, from turns given in world axes at rest."""
    Q = np.zeros((len(at), 4)); P = np.zeros((len(at), 3))
    for i, p in enumerate(par):
        q = turns.get(NAMES[i], np.array([0, 0, 0, 1.]))
        if p < 0: Q[i] = q; P[i] = at[i] if hip is None else hip
        else: Q[i] = mul(Q[p], q); P[i] = P[p] + rot(Q[p], at[i] - at[p])
    return Q, P
def skin(V, W, at, Q, P):
    out = np.zeros_like(V)
    for i in range(len(at)):
        k = W[:, i] > 0
        if k.any(): out[k] += W[k, i, None] * (P[i] + rot(np.broadcast_to(Q[i], (k.sum(), 4)), V[k] - at[i]))
    return out
# arms hanging a little away from the body, elbows soft: how he mostly stands
HANG = {'upperarm_l': turn((0, 0, 1), -21), 'upperarm_r': turn((0, 0, 1), 21), 'lowerarm_l': turn((0, 0, 1), -8), 'lowerarm_r': turn((0, 0, 1), 8)}

LOOP = ('gown', 'sleeve_l', 'sleeve_r')
def grid(nu, nv, closed=False):
    """triangles of a sheet stored row by row"""
    i = np.arange(nu if closed else nu - 1); j = np.arange(nv - 1); I, J = np.meshgrid(i, j); a = J * nu + I; b = J * nu + (I + 1) % nu; c = a + nu; d = b + nu; return np.stack([a, c, d, b], -1).reshape(-1, 4)
def sheet(name, P, F, link=True):
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in P.tolist()], [], F.tolist()); me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def read(o):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); q = np.empty(len(m.vertices) * 3, 'f4'); m.vertices.foreach_get('co', q); e.to_mesh_clear(); q = q.reshape(-1, 3); return np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)
def solid(o, thick=.006, friction=8): m = o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = thick; o.collision.thickness_inner = .02; o.collision.cloth_friction = friction; o.collision.damping = .5
def fall(o, pin, frames=70, stiff=18, bend=.6, mass=.35, own=.004, gap=.005, air=2., smooth=1):
    """Lets one sheet fall. pin: how firmly each point is held where it was cut (0..1)."""
    g = o.vertex_groups.new(name='pin')
    for w in np.unique(np.round(pin, 2)):
        if w > 0: g.add(np.nonzero(np.round(pin, 2) == w)[0].tolist(), float(w), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .5; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = 6; s.shear_damping = 5; s.bending_damping = .8; s.air_damping = air; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
    c = m.collision_settings; c.use_collision = True; c.distance_min = gap; c.collision_quality = 4; c.use_self_collision = own > 0; c.self_distance_min = own; c.self_friction = 4; m.point_cache.frame_start = 1;  m.point_cache.frame_end = frames; sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    P = read(o); o.modifiers.remove(m); sc.frame_set(1); me = o.data; me.vertices.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype('f4').ravel()); me.update(); return P

def hull(V, y, th, band=.03):
    """How far the body reaches in every direction at one height (as a taut string around it), about its own middle line."""
    p = V[np.abs(V[:, 1] - y) < band][:, [0, 2]]; c = np.array([0, (p[:, 1].min() + p[:, 1].max()) / 2]); a = np.linspace(0, 2 * np.pi, 72, endpoint=False); d = np.stack([np.sin(a), np.cos(a)], 1); h = ((p - c) @ d.T).max(0); u = np.stack([np.sin(th), np.cos(th)], 1); r = np.min(h[None] / np.maximum(u @ d.T, 1e-3), 1); return r, c

def drape(what, fine=1.):
    import time; t0 = time.time(); fresh(); V, VT, F, FT, G, W, at, par = body(); Q, P = pose(at, par, HANG); n = len(W); D = skin(V[:n], W, at, Q, P); bf = F[G == 'body']; res = lambda a, b: (int(a * fine) // 4 * 4, int(b * fine)); done = lambda k, P: (np.savez_compressed(f'{OUT}cloth_{k}.npz', P=P.astype('f4')), print(k, P.shape, round(time.time() - t0), 's', flush=True))
    def under(*names):
        for k in names: d = np.load(f'{OUT}cloth_{k}.npz')['P']; h, w = d.shape[:2]; solid(sheet(k, d.reshape(-1, 3), grid(w, h, k in LOOP)), .005)
    arm = W[:, [i for i, k in enumerate(NAMES) if any(s in k for s in ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]].sum(1); T = D[arm < .25]
    # the body, made simple for the solver
    b = sheet('body', D, bf); solid(b, .006); feet = D[:, 1] < .30
    lean = lambda x: x * x * (3 - 2 * x)
    if what == 'gown':   # 1 the gown: close at chest and belt, wide and full below
        nu, nv = res(176, 120); v = np.linspace(0, 1, nv); th = np.linspace(0, 2 * np.pi, nu, endpoint=False); top, belt, hem = 1.46, 1.09, .045; Y = np.where(v < .26, top + (belt - top) * v / .26, belt + (hem - belt) * (v - .26) / .74); pts = []; pin = []
        hips, hc = hull(T, 1.0, th)
        for y, q in zip(Y, v):
            r, c = hull(T, max(y, .98), th)
            if y >= belt: r = r + .012 + .010 * np.sin(th * 11 + 1) * lean(np.clip((y - belt) / .06, 0, 1)); c_ = c
            else: k = (belt - y) / (belt - hem); r = np.maximum(r, r * (1 - k) + hips * k) + .014 + .23 * k + .02 * lean(min(k * 5, 1)) * np.cos(th * 17 + 1.7 * np.sin(th * 3)); c_ = c * (1 - k) + hc * k
            pts.append(np.stack([np.sin(th) * r + c_[0], np.full(nu, y), np.cos(th) * r + c_[1]], 1)); pin.append(np.full(nu, 1. if y > belt - .015 else 0))
        g = sheet('gown', np.concatenate(pts), grid(nu, nv, True)); done('gown', fall(g, np.concatenate(pin), 75, 14, .35, .30, own=.004).reshape(nv, nu, 3))
    if what[:6] == 'sleeve':   # 2 sleeves: narrow at the shoulder, wide and long at the cuff
        for s, sg in ((what[-1], 1 if what[-1] == 'l' else -1),):
            a, e, h = P[IX['upperarm_' + s]], P[IX['lowerarm_' + s]], P[IX['hand_' + s]]; hand = unit(P[IX['middle_01_' + s]] - h); nu, nv = res(84, 96); v = np.linspace(0, 1, nv); L1, L2 = np.linalg.norm(e - a), np.linalg.norm(h - e); end = L1 + L2 + .035; pts = []; pin = []; side0 = np.array([0, 0, 1.])
            for q in v:
                x = -.03 + (end + .03) * q; bendy = lean(np.clip((x - L1 + .07) / .14, 0, 1)); d = unit(unit(e - a) * (1 - bendy) + unit(h - e) * bendy); c = a + unit(e - a) * min(x, L1) + unit(h - e) * max(x - L1, 0); f = unit(side0 - d * (side0 @ d)); w = np.cross(d, f); t = np.linspace(0, 2 * np.pi, nu, endpoint=False); r = .070 + .012 * lean(np.clip(q / .3, 0, 1)) + .012 * q + .085 * lean(np.clip((q - .42) / .58, 0, 1)); r = r * (1 + .05 * lean(q) * np.cos(t * 9 + 1)); low = np.sin(t) * sg * w[1]; low = -(np.cos(t)[:, None] * f + np.sin(t)[:, None] * w)[:, 1]
                pts.append(c + r[:, None] * (np.cos(t)[:, None] * f + np.sin(t)[:, None] * w) + d * (low[:, None] * .05 * lean(np.clip((q - .5) / .5, 0, 1)))); pin.append(np.full(nu, 1. if q < .05 else 0))
            o = sheet('sleeve_' + s, np.concatenate(pts), grid(nu, nv, True)); done(what, fall(o, np.concatenate(pin), 60, 14, .4, .3, own=.004).reshape(nv, nu, 3))
    if what == 'coat':   # 3 the coat: open in front, held at the shoulder blades and by the belt line behind
        under('gown'); nu, nv = res(190, 120); v = np.linspace(0, 1, nv); top, hem = 1.47, .10; Y = top + (hem - top) * v; pts = []; pin = []
        for y, q in zip(Y, v):
            k = np.clip((1.12 - y) / (1.12 - hem), 0, 1); gap = np.radians(17 + 16 * k); th = np.linspace(gap, 2 * np.pi - gap, nu); r, c = hull(T, max(y, 1.0), th); back = (1 - np.cos(th)) / 2
            r = r + .034 + .02 * np.clip((1.3 - y) / .3, 0, 1) + (.25 + .09 * back) * k + .022 * lean(np.clip(k * 4, 0, 1)) * np.cos(th * 15 + 2 * np.sin(th * 2 + 1)); pts.append(np.stack([np.sin(th) * r + c[0], np.full(nu, y) - .03 * back * q, np.cos(th) * r + c[1]], 1)); pin.append(np.full(nu, 1. if y > 1.36 else (.35 if 1.09 < y < 1.15 else 0)))
        o = sheet('coat', np.concatenate(pts), grid(nu, nv)); done('coat', fall(o, np.concatenate(pin), 75, 20, 1.2, .45, own=.005, gap=.006).reshape(nv, nu, 3))
    if what == 'mantle':   # 4 the mantle over the shoulders, a heavy half-circle of wool
        bpy.data.objects.remove(b); m0 = np.cross(D[bf[:, 1]] - D[bf[:, 0]], D[bf[:, 2]] - D[bf[:, 0]]); nn = np.zeros_like(D); [np.add.at(nn, bf[:, i], m0) for i in range(4)]; fat = D + unit(nn) * (.026 * np.clip((1.57 - D[:, 1]) / .05, 0, 1))[:, None]; solid(sheet('fat', fat, bf), .005); nu, nv = res(200, 84);      # it lies on the whole body made thicker by the clothes underneath
        v = np.linspace(0, 1, nv); neck = P[IX['neck_01']]; pts = []; pin = []
        for q in v:
            gap = np.radians(20 - 2 * q); th = np.linspace(gap, 2 * np.pi - gap, nu); back = (1 - np.cos(th)) / 2; s = q * (.40 + .12 * back); steep = np.radians(31); r0 = .083 + .012 * np.abs(np.sin(th)); r = r0 + s * np.cos(steep); pts.append(np.stack([np.sin(th) * r * 1.03, 1.600 + .012 * back - s * np.sin(steep) + .006 * q * np.sin(th * 13), np.cos(th) * r + neck[2] - .004], 1)); pin.append(np.full(nu, 1. if q < .035 else 0))
        o = sheet('mantle', np.concatenate(pts), grid(nu, nv)); done('mantle', fall(o, np.concatenate(pin), 80, 22, 1.6, .5, own=.005, gap=.006).reshape(nv, nu, 3))
    if what == 'hood':   # 5 the hood: two sides sewn along the back, deep enough to shade the face
        nu, nv = res(120, 64); head = D[(W[:, IX['head']] > .6)]; top = head[:, 1].max(); mid = np.array([0, top - .125, (head[:, 2].min() + head[:, 2].max()) / 2 - .012]); u = np.linspace(-1, 1, nu); v = np.linspace(0, 1, nv); a = u * np.radians(152)
        rim = np.stack([np.sin(a) * .122, mid[1] + .012 + np.where(np.abs(a) < np.pi / 2, np.cos(a) * .140, np.cos(a) * .262), mid[2] + .150 - .035 * np.abs(u) ** 2 - .06 * np.clip(np.abs(u) - .8, 0, 1)], 1)
        m = np.abs(u); th = np.radians(20 + 100 * np.clip(m / .58, 0, 1)); rr_ = 1 + .10 * np.exp(-((np.degrees(th) - 52) / 20) ** 2); f_ = np.clip((m - .58) / .42, 0, 1)      # the back seam follows the round of the skull, with a small soft point, then falls to the neck
        sy = mid[1] + .158 * np.cos(th) * rr_; sz = mid[2] - .148 * np.sin(th) * rr_; e_ = f_ * f_ * (3 - 2 * f_); seam = np.stack([0 * u, sy + (top - .300 - (mid[1] + .158 * np.cos(np.radians(120)))) * f_, sz + (mid[2] - .100 - (mid[2] - .148 * np.sin(np.radians(120)))) * e_], 1); pts = []; pin = []
        for q in v:
            p = rim * (1 - q) + seam * q; bulge = np.sin(np.pi * min(q * 1.0, 1)) ** .8; p[:, 0] += np.sign(u) * np.abs(np.sin(a)) ** .7 * .055 * bulge * np.clip(m * 4, 0, 1); p[:, 1] += .062 * bulge * np.cos(np.clip(a, -np.pi / 2, np.pi / 2)); e = (p - mid) / [.098, .150, .122]; k = np.linalg.norm(e, axis=1, keepdims=True); p = np.where(k < 1, mid + (p - mid) / np.maximum(k, .2), p); pts.append(p); pin.append(np.maximum(np.where(m > .955, 1., 0), .45 * (q < .03) + 1. * (q > .985)))
        o = sheet('hood', np.concatenate(pts), grid(nu, nv)); done('hood', fall(o, np.concatenate(pin), 45, 26, 4.5, .30, own=.004, gap=.007).reshape(nv, nu, 3))
def picture(out, azs=(-25, 65, 180), size=(560, 1000), at=(0, 0, .94), r=1.05, el=5, lens=50):
    fresh(); V, VT, F, FT, G, W, bat, par = body(); Q, P = pose(bat, par, HANG); D = skin(V[:len(W)], W, bat, Q, P); obs = [(sheet('body', D, F[G == 'body']), (.55, .38, .30))]
    for k, c in (('gown', (.16, .17, .12)), ('sleeve_l', (.07, .15, .10)), ('sleeve_r', (.07, .15, .10)), ('coat', (.05, .12, .08)), ('mantle', (.04, .09, .065)), ('hood', (.04, .09, .065))):
        if os.path.exists(f'{OUT}cloth_{k}.npz'): d = np.load(f'{OUT}cloth_{k}.npz')['P']; h, w = d.shape[:2]; obs.append((sheet(k, d.reshape(-1, 3), grid(w, h, k in LOOP)), c))
    for ob, c in obs: ob.data.materials.append(material(ob.name, color=c, rough=.85))
    look(out, None, azs=azs, el=el, size=size, samples=10, dist=3.6, at=at, r=r, lens=lens, sun=(3.2, (.9, 0, .7)))

if __name__ == '__main__':
    if sys.argv[1] == 'drape': drape(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1.)
    if sys.argv[1] == 'look': picture(sys.argv[2])
