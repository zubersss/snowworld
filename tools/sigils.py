# The sign of each power, drawn stroke by stroke: the mark on the ground, the frame of its buttons and its emblem on the wheel all come from here.
# Writes public/assets/tex/sigils.png (4 x 3 tiles; red: distance to the outer band's strokes, green: to the inner figure's, blue: when a stroke appears as
# strength is gathered) and public/assets/tex/emblems.png (the same twelve for the buttons and the wheel, bolder; red: band, green: figure). python tools/sigils.py
import sys, numpy as np
from math import pi, sin, cos, tau
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from pathlib import Path
OUT = Path(__file__).resolve().parent.parent / 'public/assets/tex'
N, TILE, REACH = 1536, 512, .034
ORDER = ['wind', 'fire', 'water', 'ice', 'storm', 'mist', 'gravity', 'bloom', 'time', 'space', 'light', 'cut']

class Sheet:
    """two layers of strokes in a round of radius 1; angle 0 is ahead, growing clockwise"""
    def __init__(s, bold=1, fine=True, n=N, fill=.46):
        s.n, s.k, s.bold, s.fine = n, n * fill, bold, fine; s.ink = [Image.new('L', (n, n)) for _ in '01']; s.when = [Image.new('F', (n, n)) for _ in '01']; s.pen = [ImageDraw.Draw(i) for i in s.ink]; s.clock = [ImageDraw.Draw(i) for i in s.when]; s.R = np.random.default_rng(7)
    def at(s, x, y): return s.n / 2 + x * s.k, s.n / 2 - y * s.k
    def stroke(s, layer, pts, w, t0=0., t1=1., fine=False):
        """pts: list of x, y. w: half width, a number or a function of 0..1. t0, t1: when its two ends appear"""
        if fine and not s.fine: return
        p = np.array(pts, float); m = len(p); u = np.linspace(0, 1, m); ww = np.array([w(q) if callable(w) else w for q in u]) * s.bold; d = np.gradient(p, axis=0); d /= np.maximum(1e-9, np.hypot(*d.T))[:, None]; q = np.stack([-d[:, 1], d[:, 0]], 1) * ww[:, None]
        A, B = [s.at(*v) for v in p + q], [s.at(*v) for v in p - q]
        for i in range(m - 1):
            f = [A[i], A[i + 1], B[i + 1], B[i]]; s.pen[layer].polygon(f, fill=255); s.clock[layer].polygon(f, fill=float(t0 + (t1 - t0) * u[i]))
        for i in range(m):
            r = ww[i] * s.k
            if r < .6: continue
            x, y = s.at(*p[i]); b = [x - r, y - r, x + r, y + r]; s.pen[layer].ellipse(b, fill=255); s.clock[layer].ellipse(b, fill=float(t0 + (t1 - t0) * u[i]))
    def dot(s, layer, x, y, r, t=0., fine=False): s.stroke(layer, [(x, y), (x + 1e-4, y)], r, t, t, fine)
    def polar(s, layer, r, a0, a1, w, t0=0., t1=1., n=90, fine=False): s.stroke(layer, [P(r(q) if callable(r) else r, a0 + (a1 - a0) * q) for q in np.linspace(0, 1, n)], w, t0, t1, fine)

P = lambda r, a: (r * sin(a), r * cos(a))
belly = lambda W, p=.8, lean=1.: lambda t: max(.0008, W * sin(pi * t ** lean) ** p)          # thin, full, thin
tail = lambda W: lambda t: max(.0008, W * min(1, t * 9) * (1 - t) ** .75)                       # set down hard, drawn away
even = lambda W: lambda t: W

def wind(s):
    for i in range(5):
        a = i * tau / 5; s.polar(0, lambda q: 1.0 - .135 * q ** 1.3, a, a + 1.95, belly(.0165, .7, .62), 0, .9); s.polar(0, lambda q: .955 - .12 * q, a + .35, a + 1.75, belly(.0050), .1, 1, fine=True); s.polar(0, lambda q: 1.012 - .05 * q, a + 1.05, a + 1.5, belly(.0034), .3, .8, fine=True)
    for i in range(3):
        a = i * tau / 3 + .3; s.polar(1, lambda q: .74 * (1 - q) ** .85 + .09, a, a + 3.5, tail(.021), 0, 1); s.polar(1, lambda q: .70 * (1 - q) ** .9 + .12, a - .34, a + 2.3, belly(.0060), .1, 1, fine=True); s.polar(1, lambda q: .60 * (1 - q) + .2, a - .75, a + .9, belly(.0038), .2, .9, fine=True)

def fire(s):
    s.polar(0, lambda q: .815 + .006 * sin(q * tau * 7), 0, tau, even(.0058), 0, 1, 260)
    n = 22
    for i in range(n):
        a = i * tau / n; h = [.185, .10, .145, .085][i % 4] * (1 + .12 * sin(i * 5.1)); lean = .15 + h * .5; t = (i * 7 % n) / n * .8
        s.stroke(0, [P(.822 + h * q, a + lean * q ** 1.6 - .10 * sin(q * pi)) for q in np.linspace(0, 1, 26)], lambda q, h=h: max(.0006, (.030 * h / .15) * (1 - q) ** .9 * (.45 + 1.1 * q ** .5)), t, t + .2)
        if i % 2: s.dot(0, *P(.86 + h * 1.25, a + lean + .06), .0062, t + .2, True)
    for i in range(3):
        a = i * tau / 3; Q = [P(.66 * (1 - q) ** .55 + .02 + .10 * q, a + 1.55 * q ** 1.5 - .42 * sin(q * pi)) for q in np.linspace(0, 1, 60)]; s.stroke(1, Q, lambda q: max(.0008, .075 * (q ** .75) * (1 - q) ** .42), 0, 1); s.polar(1, lambda q: .56 + .10 * q, a + .62, a + 1.5, belly(.0055), .4, 1, fine=True); s.dot(1, *P(.70, a + .25), .012, .7); s.dot(1, *P(.63, a + 1.9), .008, .9, True)

def water(s):
    for j, (r, k, w) in enumerate([(.955, .030, .0125), (.895, .026, .0070), (1.0, .016, .0036)]):
        n = 9; s.stroke(0, [P(r + k * sin(n * a + j * 1.9), a) for a in np.linspace(0, tau, 420)], (lambda q, w=w, n=n, j=j: w * (.35 + .65 * (.5 + .5 * cos(n * q * tau + j * 1.9 - 1.0)))), 0, 1, j == 2)
    for j, (r, w) in enumerate([(.17, .010), (.33, .012), (.50, .013), (.68, .012)]):
        for g in range(2 + (j > 1)):
            m = 2 + (j > 1); a = g * tau / m + j * 1.1; s.polar(1, r, a, a + tau / m * (.78 - .06 * j), belly(w, .5), j * .22, j * .22 + .3)
        s.polar(1, r + .038, j * 2.0, j * 2.0 + 1.9, belly(.0040), j * .22, j * .22 + .3, fine=True)
    s.dot(1, 0, 0, .030, 0); s.dot(1, *P(.415, .4), .010, .4, True); s.dot(1, *P(.59, 3.5), .011, .6, True)

def ice(s):
    H = lambda r, a: P(r * cos(pi / 6) / cos((a + pi / 6) % (pi / 3) - pi / 6), a)
    for i in range(6):
        a = i * pi / 3 - pi / 6; s.stroke(0, [H(1.05, a + pi / 3 * q) for q in np.linspace(.04, .96, 24)], belly(.0125, .35), .1 * i, .1 * i + .4); s.stroke(0, [H(.965, a + pi / 3 * q) for q in np.linspace(.20, .80, 18)], belly(.0050, .5), .3, 1, True)
        c = P(1.012, a); s.dot(0, *c, .014, .1 * i)
        for q in (.28, .5, .72): x0, x1 = H(1.05, a + pi / 3 * q), H(.985, a + pi / 3 * q); s.stroke(0, [x0, x1], tail(.0065), .5, .8)
    for i in range(6):
        a = i * pi / 3; d = np.array(P(1, a)); L = lambda b: np.array(P(1, a + b))
        s.stroke(1, [d * q for q in np.linspace(.05, .84, 30)], lambda q: .0135 * (1 - q) ** .5 + .0010, 0, 1)
        for r, l in [(.24, .10), (.37, .17), (.50, .20), (.62, .145), (.72, .085)]:
            for k in (-1, 1):
                o = d * r; v = L(k * pi / 3); s.stroke(1, [o + v * l * q for q in np.linspace(0, 1, 14)], tail(.0100), r, min(1, r + l))
                for rr, ll in [(.45, .055), (.72, .036)]: s.stroke(1, [o + v * l * rr + d * ll * q for q in np.linspace(0, 1, 8)], tail(.0058), r + .1, r + .2, True)
        s.dot(1, *(d * .84), .010, 1)
    s.stroke(1, [H(.115, a) for a in np.linspace(0, tau, 80)], .0065, 0, .1)

def storm(s):
    R = s.R
    for j in range(5):
        a0 = j * tau / 5; m = 13; pts = []
        for i in range(m): pts.append(P(.945 + (.052 if i % 2 else -.045) * R.uniform(.35, 1), a0 + (i + R.uniform(-.25, .25)) / (m - 1) * tau / 5 * .93))
        s.stroke(0, pts, belly(.0135, .4), j * .15, j * .15 + .35); s.stroke(0, [(x * .955, y * .955) for x, y in pts[2:9]], belly(.0046), j * .15, j * .15 + .4, True)
    for j in range(3):
        a = j * tau / 3 + .1; p = [np.array(P(.80, a))]; e = np.array(P(.05, a)); m = 7
        for i in range(1, m): q = i / m; b = p[0] * (1 - q) + e * q; o = np.array(P(1, a + pi / 2)); p.append(b + o * (.085 if i % 2 else -.085) * R.uniform(.5, 1) * (1 - q * .55))
        p.append(e); s.stroke(1, p, lambda q: .0065 + .0125 * q, 0, 1)
        for i, k in ((2, 1), (4, -1)):
            o = p[i]; v = np.array(P(1, a + k * 1.05)); w = np.array(P(1, a + k * .45)); s.stroke(1, [o, o + v * .09, o + v * .12 + w * .10, o + v * .20 + w * .12], tail(.0082), .3, .8)
    s.dot(1, 0, 0, .035, .9)

def mist(s):
    R = s.R
    for i in range(30):
        a = i * tau / 30 + R.uniform(-.06, .06); r = R.uniform(.865, 1.0); s.polar(0, lambda q, r=r, e=R.uniform(-.03, .03): r + e * q + .010 * sin(q * 7), a, a + R.uniform(.35, .75), belly(R.uniform(.004, .0135), 1.1), R.uniform(0, .6), 1, fine=i % 3 == 2)
    for j, (y, l, w) in enumerate([(.40, .42, .012), (.24, .60, .018), (.07, .52, .013), (-.11, .64, .019), (-.28, .50, .012), (-.43, .34, .010)]):
        k = 1 if j % 2 else -1; x = np.linspace(-l, l, 60) + k * .06; Q = [(v, y + .024 * sin(v * 7 + j * 2)) for v in x]
        if j in (1, 3): c = Q[-1] if k > 0 else Q[0]; hook = [(c[0] + k * .055 * sin(q * 4.4), c[1] + .055 * (1 - cos(q * 4.4))) for q in np.linspace(0, 1, 26)]; Q = Q + hook[1:] if k > 0 else hook[:0:-1] + Q
        s.stroke(1, Q, belly(w, .8), j * .1, .5 + j * .1); s.stroke(1, [(v * .7 - k * .1, y - .062 + .016 * sin(v * 9)) for v in x], belly(.0045), .3, 1, True)

def gravity(s):
    s.polar(0, .972, 0, tau, even(.0150), 0, 1, 260); s.polar(0, .915, 0, tau, even(.0040), 0, 1, 260, True)
    for i in range(12):
        a = i * tau / 12; big = i % 3 == 0; s.stroke(0, [P(.905 - (.215 if big else .095) * q, a) for q in np.linspace(0, 1, 14)], lambda q, b=big: (.034 if b else .014) * (1 - q) + .0006, .2 if big else .5, 1)
    for j, (r, w) in enumerate([(.60, .0050), (.435, .0068), (.315, .0086), (.225, .0105), (.155, .0125)]):
        g = .5 + j * 1.3; s.polar(1, r, g, g + tau - .42, even(w), 1 - r * 1.4, 1 - r * 1.4 + .3, 200); s.dot(1, *P(r, g - .21), w * 2.3 + .006, 1 - r * 1.4)
    s.dot(1, 0, 0, .066, 0)

def bloom(s):
    n = 6
    for k in (0, 1): s.stroke(0, [P(.92 + .046 * sin(n * a + k * pi), a) for a in np.linspace(0, tau, 420)], (lambda q, k=k: (.0105 if k else .0070) * (.7 + .3 * sin(q * tau * n))), 0, 1)
    for i in range(12):
        a = i * tau / 12 + .10; t = i / 12; out = 1 if i % 2 else -1; o = np.array(P(.92 + .040 * out, a)); d = np.array(P(1, a)) * out * .75 + np.array(P(1, a + pi / 2)) * .85; d /= np.hypot(*d); c = np.array([-d[1], d[0]]) * out; l = .105
        s.stroke(0, [o + d * l * q + c * .018 * sin(q * pi) for q in np.linspace(0, 1, 18)], lambda q: max(.0008, .021 * sin(pi * q ** .7) ** .9), t, t + .1)
    for i in range(5):
        a = i * tau / 5; d, c = np.array(P(1, a)), np.array(P(1, a + pi / 2))
        for k in (-1, 1): s.stroke(1, [d * (.09 + .36 * q) + c * k * .125 * sin(pi * q ** .8) for q in np.linspace(0, 1, 30)], belly(.0115, .4), .2, .8)
        s.stroke(1, [d * (.12 + .20 * q) for q in np.linspace(0, 1, 8)], tail(.0055), .3, .7, True)
        b = a + pi / 5; e = np.array(P(1, b)); f = np.array(P(1, b + pi / 2)); s.stroke(1, [e * (.16 + .50 * q) + f * .045 * sin(q * 5.5) for q in np.linspace(0, 1, 26)], tail(.0085), .4, 1)
        s.polar(1, lambda q: .665 + .02 * sin(q * 5), b + .02, b + .42, tail(.0075), .7, 1); s.dot(1, *P(.655, b - .05), .013, .9)
    s.dot(1, 0, 0, .046, 0)

def time(s):
    s.polar(0, .992, 0, tau, even(.0070), 0, 1, 260); s.polar(0, .835, 0, tau, even(.0040), 0, 1, 260)
    for i in range(60):
        a = i * tau / 60; five = i % 5 == 0; s.stroke(0, [P(.972 - (.118 if five else .046) * q, a) for q in np.linspace(0, 1, 6)], .0112 if i % 15 == 0 else .0074 if five else .0030, i / 60, i / 60, fine=not five)
    for i in range(24):
        a = i * tau / 24; b = tau / 24; s.stroke(1, [P(.64, a), P(.715, a + b * .16), P(.64, a + b * 1.0)], .0048, i / 24, i / 24)
    s.polar(1, .545, 0, tau, even(.0034), 0, 1, 200, True); s.stroke(1, [P(-.20 + .98 * q, 0) for q in np.linspace(0, 1, 40)], lambda q: .004 + .022 * max(0, 1 - abs(q - .60) / .34) ** 1.5, 0, 0)
    a = 2.15; s.stroke(1, [P(-.10 + .52 * q, a) for q in np.linspace(0, 1, 30)], lambda q: .005 + .020 * max(0, 1 - abs(q - .66) / .30) ** 1.4, 0, 0); s.polar(1, .052, 0, tau, even(.0085), 0, 0, 60)

def space(s):
    warp = lambda a: a - .62 * sin(a)
    s.polar(0, .985, 0, tau, even(.0088), 0, 1, 260); s.polar(0, .845, 0, tau, even(.0058), 0, 1, 260)
    for i in range(44): a = i * tau / 44; s.stroke(0, [P(.845 + .14 * q, warp(a) + .16 * q * (1 - .7 * cos(a))) for q in np.linspace(0, 1, 10)], .0050, abs(a - pi) / pi, abs(a - pi) / pi, i % 2 == 1)
    for i in range(12):
        a = warp(i * tau / 12 + .001); s.stroke(1, [P(.10 + .66 * q ** 1.0, a) for q in np.linspace(0, 1, 12)], lambda q: .0022 + .0062 * q, 0, 1)
    for j in range(5): r = .76 * (.80 ** (5 - j)) if j else .13; r = [.13, .215, .335, .50, .72][j]; e = [.0, .012, .030, .055, .0][j]; s.stroke(1, [(r * sin(a), r * cos(a) + e) for a in np.linspace(0, tau, 200)], .0040 + .0014 * j, j * .2, j * .2 + .2)

def light(s):
    s.polar(0, .795, 0, tau, even(.0062), 0, 1, 260)
    for i in range(48):
        a = i * tau / 48; k = i % 4; l = [.215, .055, .115, .055][k]; w = [.0150, .0044, .0082, .0044][k]; s.stroke(0, [P(.822 + l * q, a) for q in np.linspace(0, 1, 14)], lambda q, w=w: w * (1 - q) ** .8 + .0007, i / 48, i / 48 + .05, k % 2 == 1)
    s.polar(1, .335, 0, tau, even(.0100), 0, .3, 200); s.polar(1, .270, 1.0, 1.0 + pi, belly(.034, .9), 0, .5)
    for i in range(12):
        a = i * tau / 12; s.stroke(1, [P(.405 + (.27 if i % 2 == 0 else .15) * q, a + .075 * sin(q * tau) * (1 if i % 2 == 0 else 0)) for q in np.linspace(0, 1, 30)], tail(.0118 if i % 2 == 0 else .0080), .4, 1)
    for i in range(12): s.dot(1, *P(.735, i * tau / 12), .0075, .9, True)

def cut(s):
    R = s.R
    for i in range(17):
        o = (i - 8) / 8; r = .94 + o * .040; e = 5.55 + R.uniform(-1.3, .55) * (abs(o) + .25); b = R.uniform(-.05, .05); s.polar(0, lambda q, r=r: r + .035 * (q - .5) + .004 * sin(q * 11 + i), .25 + b, .25 + e, (lambda q, i=i: .0052 * min(1, q * 14) * (1 - q ** 5) + .0003), 0, 1, 200, fine=i % 4 == 1)
    s.stroke(1, [(.035 * sin(q * pi), -1.02 + 2.04 * q) for q in np.linspace(0, 1, 70)], lambda q: max(.0008, .024 * (q * 1.02) ** .5 * (1 - q) ** .75 * 1.6), 0, 1)
    s.stroke(1, [(.075 + .03 * sin(q * pi), -.62 + 1.30 * q) for q in np.linspace(0, 1, 50)], belly(.0044), .1, .9, True); s.stroke(1, [(-.055 + .03 * sin(q * pi), -.80 + 1.0 * q) for q in np.linspace(0, 1, 50)], belly(.0034), .1, .7, True)
    for y, x in ((.34, .16), (.05, -.15), (-.30, .13)): s.stroke(1, [(x * .35, y - .02), (x, y + .035)], tail(.0060), .5, .7, True)

def tile(f):
    s = Sheet(); f(s); far = REACH * s.k; ch = []; when = None
    for i in (0, 1):
        a = np.array(s.ink[i]) > 127; d_out, near = nd.distance_transform_edt(~a, return_indices=True); d_in = nd.distance_transform_edt(a); ch.append(np.clip(.5 + (d_in - d_out) / (2 * far), 0, 1)); t = np.array(s.when[i])[tuple(near)]; when = (t, d_out) if when is None else (np.where(d_out < when[1], t, when[0]), 0)
    q = np.stack([ch[0], ch[1], np.clip(when[0], 0, 1)], 2); k = N // TILE; return q.reshape(TILE, k, TILE, k, 3).mean((1, 3))

if __name__ == '__main__':
    A = np.zeros((3 * TILE, 4 * TILE, 3)); E = [Image.new('L', (4 * 192, 3 * 192)) for _ in '01']
    for i, n in enumerate(ORDER):
        x, y = i % 4, i // 4; A[y * TILE:(y + 1) * TILE, x * TILE:(x + 1) * TILE] = tile(globals()[n]); s = Sheet(2.3, False, 768, .455); globals()[n](s); [E[j].paste(s.ink[j].resize((192, 192), Image.LANCZOS), (x * 192, y * 192)) for j in (0, 1)]
    Image.fromarray((A * 255 + .5).astype(np.uint8)).save(OUT / 'sigils.png', optimize=True); Image.merge('RGB', (*E, Image.new('L', E[0].size))).save(OUT / 'emblems.png', optimize=True)
    if len(sys.argv) > 1:
        a = A[..., :2] * 2 - 1; ink = np.clip(.5 + a * REACH * .46 * TILE * 1.0, 0, 1); b = np.array([44, 40, 58]) / 255; o = b + (np.array([.95, .93, .88]) - b) * np.clip(ink[..., :1] + ink[..., 1:2], 0, 1); im = Image.fromarray((o * 255).astype(np.uint8)); im.resize((1536, 1152), Image.LANCZOS).save(sys.argv[1] + '_a.png')
