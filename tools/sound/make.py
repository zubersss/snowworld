"""Every sound of the game. The voices and the creaking are made from nothing: noise, resonances and throats that do not exist.
Boots in snow and fire are cut from real recordings given to the public domain (CC0; listed in tools/assets.json, fetched by tools/fetch.mjs into assets/raw/sound).
Run: python tools/sound/make.py            (needs numpy, scipy, numba and ffmpeg with libopus; writes public/assets/sound/)
     python tools/sound/make.py x.npz       (also keeps the plain waves, for checking)"""
import sys, os, json, wave, subprocess, numpy as np
from numba import njit
from scipy.signal import fftconvolve, resample_poly, find_peaks
SR = 48000; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = ROOT + '/public/assets/sound/'
G = np.random.default_rng(7); N = lambda s: int(round(s * SR)); U = lambda a, b: float(G.uniform(a, b)); tt = lambda s: np.arange(N(s)) / SR; white = lambda n: G.standard_normal(n)

# --- tools -------------------------------------------------------------------------------------------------------
@njit(cache=True)
def svf(x, f, q, kind):
    y = np.empty_like(x); a = b = 0.
    for i in range(len(x)):
        g = np.tan(np.pi * min(f[i], 21000.) / 48000.); k = 1 / q; v1 = (a + g * (x[i] - b)) / (1 + g * (g + k)); v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b
        y[i] = k * v1 if kind == 0 else v2 if kind == 1 else x[i] - k * v1 - v2
    return y
arr = lambda f, n: np.full(n, float(f)) if np.isscalar(f) else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(f)), f) if len(f) != n else np.asarray(f, 'f8')
def bp(x, f, q=1.): return svf(np.asarray(x, 'f8'), arr(f, len(x)), float(q), 0)
def lp(x, f, q=.7): return svf(np.asarray(x, 'f8'), arr(f, len(x)), float(q), 1)
def hp(x, f, q=.7): return svf(np.asarray(x, 'f8'), arr(f, len(x)), float(q), 2)
def slow(n, hz, lo=0., hi=1.): k = max(4, int(n / SR * hz) + 4); return np.interp(np.linspace(0, k - 3, n), np.arange(k), G.random(k)) * (hi - lo) + lo
def smoothed(n, hz, lo=0., hi=1.): x = slow(n, hz); w = max(3, int(SR / hz * .5)); k = np.hanning(w); return lo + (hi - lo) * np.convolve(np.pad(x, w, 'edge'), k / k.sum(), 'same')[w:-w]
def env(n, a, d, p=2.): t = np.arange(n) / SR; return np.minimum(t / max(a, 1e-4), 1) * np.exp(-np.maximum(t - a, 0) / d) * np.minimum((n - np.arange(n)) / (.012 * SR), 1)
def swell(n, up=.35, down=.45): x = np.linspace(0, 1, n); s = lambda q: q * q * (3 - 2 * q); return s(np.clip(x / up, 0, 1)) * s(np.clip((1 - x) / down, 0, 1))
def put(y, x, at): i = N(at); m = min(len(x), len(y) - i); (m > 0) and y.__setitem__(slice(i, i + m), y[i:i + m] + x[:m]); return y
def norm(x, peak): return x * (peak / (np.abs(x).max() + 1e-9))
def loud(x, rms, peak=.95):
    k = np.sqrt(np.convolve(x * x, np.ones(2400) / 2400, 'same').max()) + 1e-9; x = x * rms / k; return np.tanh(x / peak) * peak
def room(x, s=2.6, dark=2600, wet=.5, echo=((.31, .35), (.74, .22)), dry=1.):
    n = N(s); t = np.arange(n) / SR; h = white(n) * np.exp(-t * 6.9 / s); h = lp(h, np.geomspace(dark * 2, dark * .3, 64)); h[:N(.012)] *= np.linspace(0, 1, N(.012)); h /= np.sqrt((h * h).sum()); y = np.zeros(len(x) + n); y[:len(x)] = x * dry; w = fftconvolve(x, h)[:len(y)]
    for d, k in echo: e = lp(x, dark * .8); put(w, e * k * 1.2, d)
    y[:len(w)] += w * wet; return y
@njit(cache=True)
def pulses(f, jit, sub, seed):
    np.random.seed(seed); y = np.zeros(len(f)); ph = 0.; k = 1.; n = 0; step = 1.
    for i in range(len(f)):
        ph += f[i] * step / 48000.
        if ph >= 1: ph -= 1; n += 1; step = 1 + jit * (np.random.random() * 2 - 1); k = (1 - sub if n % 2 else 1.) * (1 - .6 * jit * np.random.random())
        y[i] = k * (np.sin(np.pi * min(ph / .6, 1.)) ** 2 - .35) if ph < .6 else -.35 * k
        if ph < .02: y[i] += k * .9
    return y
VOW = dict(u=(330, 760, 2300, 3300), o=(480, 860, 2450, 3400), a=(740, 1180, 2500, 3500), e=(520, 1750, 2500, 3600), i=(320, 2250, 2950, 3700), x=(620, 1450, 2350, 3300))
def throat(s, f0, vow, breath=.3, jit=.06, sub=.2, rough=0., q=9., size=1., seed=1, air=(1, .7, .4, .22), drive=1.6):
    """a voice: f0 over time, vowels it moves through, breath, roughness. size > 1 = a longer, bigger throat"""
    n = N(s); f = arr(f0, n) * (1 + .03 * (smoothed(n, 7) - .5)); src = pulses(f, jit, sub, seed); src = np.diff(src, prepend=0) * 6 + src; no = white(n) * (.35 + .65 * np.clip(pulses(f, jit, sub, seed) + .35, 0, 1)); x = src * (1 - breath) + no * breath * 1.3
    if rough: x = x * (1 - rough * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(smoothed(n, 9, 24, 74)) / SR)) * smoothed(n, 4, .5, 1))
    F = np.array([VOW[v] for v in vow], 'f8') / size; y = np.zeros(n)
    for j in range(4): y += bp(x, arr(F[:, j], n) * (1 + .05 * (smoothed(n, 5) - .5)), q * (1 + .25 * j)) * air[j] * 3
    return np.tanh((y + x * .03) * drive) / drive

# --- the ground under a foot ---------------------------------------------------------------------------------------
def snow(s, grains, body, squeak, lo=1300, hi=6800, toe=.13, crust=0.):
    n = N(s); y = np.zeros(n)
    for _ in range(grains):
        at = abs(G.normal(.022, .018)) if G.random() < .5 else abs(G.normal(toe, .035)); d = U(.0015, .0085); m = N(d * 5); g = bp(white(m) * np.exp(-np.arange(m) / SR / d), np.exp(U(np.log(lo), np.log(hi))), U(1.2, 3.5)); put(y, g * G.lognormal(-.6, .75), at)
    for a, k in ((.004, 1), (toe - .02, .6)): m = N(.16); put(y, (bp(white(m), 230, .8) * 1.4 + lp(white(m), 120) * 1.4 + bp(white(m), 480, 1.1) * .5) * env(m, .006, .032) * body * k, a)
    m = N(s - .02); put(y, bp(white(m), 3300, .5) * env(m, .02, .06) * .32, .006)
    if squeak: # cold dry snow cries when it is pressed
        d = U(.07, .13); m = N(d); f = np.linspace(U(620, 900), U(900, 1400), m); q = pulses(f, .10, .3, int(G.integers(1e6))) * swell(m, .3, .5); put(y, (bp(q, f * 1.0, 5) + bp(q, f * 2.02, 6) * .6 + bp(white(m), f * 1.5, 4) * .4) * squeak, .035)
    if crust: # breaking through a frozen crust
        for _ in range(int(crust * 7)): m = N(.02); put(y, bp(white(m) * np.exp(-np.arange(m) / SR / .0022), U(1700, 4200), 5) * U(.6, 2.2), U(.01, toe + .05))
    return y
def drag(): n = N(.85); y = np.zeros(n); m = N(.62); put(y, (bp(white(m), smoothed(m, 9, 700, 2300), 1.1) + bp(white(m), 4200, .8) * .4) * swell(m, .3, .5) * smoothed(m, 22, .25, 1) * .8, .0); put(y, snow(.4, 16, 1.1, .25), .44); return y
def bubble(f, d): m = N(d); t = np.arange(m) / SR; return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.6 * t / d * .35)) / SR) * env(m, .002, d * .25)
def wade(s=.8, k=1.): n = N(s); y = bp(white(n), arr([500, 1300, 700], n), .8) * swell(n, .22, .7) * smoothed(n, 16, .3, 1) * .9 * k + bp(white(n), 3200, .7) * swell(n, .15, .6) * .22 * k + lp(white(n), 260) * env(n, .03, .12) * 1.2; [put(y, bubble(U(320, 1250), U(.03, .10)) * U(.1, .45), U(.05, s - .15)) for _ in range(16)]; return y

# --- him -------------------------------------------------------------------------------------------------------------
def heart(): n = N(.62); y = np.zeros(n); b = lambda k, f: (lambda m, t: (np.sin(2 * np.pi * np.cumsum(f * np.exp(-t * 5) + 34) / SR) * .6 + .8 * np.sin(2 * np.pi * np.cumsum(2 * f * np.exp(-t * 6) + 90) / SR) + .7 * np.sin(2 * np.pi * np.cumsum(4 * f * np.exp(-t * 7) + 130) / SR) + bp(white(m), 380, 1.5) * .7) * env(m, .008, .055) * k)(N(.3), tt(.3)); put(y, b(1, 72), 0); put(y, b(.7, 88), .20); return y
def breath(s, hard, inn): n = N(s); f = np.array([700, 1100, 900] if inn else [1250, 820, 560]); x = white(n); y = bp(x, arr(f, n), 1.8) + bp(x, arr(f * 2.3, n), 2.2) * (.75 if inn else .4) + bp(x, 4200, 1) * (.25 if inn else .1); y *= swell(n, .45 if inn else .18, .3 if inn else .7); return y * (1 + hard * .6 * (smoothed(n, 28) - .5)) + (throat(s, [118, 104], 'xu', .85, .1, seed=int(G.integers(1e6)), size=1.05) * swell(n, .2, .7) * .5 * hard if not inn else 0)
def grunt(s, f, v, br=.35): n = N(s); return throat(s, f, v, br, .09, .3, .35, seed=int(G.integers(1e6)), size=1.06) * env(n, .015, s * .34)

# --- them ------------------------------------------------------------------------------------------------------------
sd = lambda: int(G.integers(1e6))
def moan(): s = U(2.2, 3.1); n = N(s); a = U(62, 84); y = throat(s, a * np.array([1, 1.22, 1.35, 1.1, .82]), G.choice(['uoau', 'uoxo', 'oaou', 'uaou']), .30, .10, .45, .5, seed=sd(), size=1.18, q=11) + throat(s, a * 1.5 * np.array([.97, 1.16, 1.3, 1.12, .8]), 'uoou', .5, .14, .5, .6, seed=sd(), size=1.1) * .30; return y * swell(n, .3, .45)
def rasp(): s = U(1.0, 1.6); n = N(s); y = throat(s, [58, 74, 50], 'xax', .62, .22, .5, .8, seed=sd(), size=1.12, q=7) + bp(white(n), smoothed(n, 9, 1300, 2700), 3) * .5 * smoothed(n, 26, .1, 1); y *= swell(n, .25, .5); [put(y, bubble(U(240, 620), .04) * .25, U(.1, s - .2)) for _ in range(9)]; return y      # wet at the bottom
def lunge(f=95): s = U(.8, 1.05); n = N(s); y = throat(s, f * np.array([1.1, 2.0, 2.4, 1.5]), 'oaae', .28, .12, .5, .85, seed=sd(), size=1.1, drive=3.5) + throat(s, f * 2.03 * np.array([1.0, 2.0, 2.5, 1.3]), 'xaae', .5, .2, .4, .9, seed=sd(), drive=3) * .5; return y * env(n, .05, .38)
def rattle(s=2.0, lo=11, hi=34): # a dry throat clicking open and shut
    n = N(s); f = smoothed(n, 3, lo, hi); x = np.zeros(n); ph = np.cumsum(f * (1 + .3 * (slow(n, 30) - .5))) / SR; k = np.flatnonzero(np.diff(np.floor(ph)) > 0); m = N(.03); c = np.exp(-np.arange(m) / SR / .0012)
    for i in k: j = min(m, n - i); x[i:i + j] += (white(m) * .6 + .8)[:j] * c[:j] * U(.45, 1)
    y = sum(bp(x, arr(F, n), q) * g for F, q, g in (([560, 760, 520], 9, 5), ([1250, 1600, 1150], 11, 4.2), ([2500, 2750, 2350], 10, 2.6), ([3700, 3900, 3500], 8, 1.4))); return (y + bp(white(n), 1700, 2) * .05 * smoothed(n, 5)) * swell(n, .12, .3)
def screech(): s = U(.75, 1.0); n = N(s); y = throat(s, np.array([240, 520, 610, 380]) * U(.9, 1.1), 'xiea', .45, .25, .6, .95, seed=sd(), size=.92, drive=4) + rattle(s, 38, 80) * .5; return y * env(n, .04, .33)
def whisper(s=2.6): # words, but in no tongue
    n = N(s); y = np.zeros(n); at = .05
    while at < s - .35:
        d = U(.11, .30); m = N(d); v = G.choice(list('uoaeix'), 2); F = np.array([VOW[q] for q in v], 'f8'); x = white(m); z = sum(bp(x, arr(F[:, j], m), 7) * (.7, 1, .8, .5)[j] for j in range(4)) * swell(m, .3, .5)
        if G.random() < .6: c = N(U(.05, .13)); put(z, bp(white(c), G.choice([2600, 4600, 6200]), 1.6) * swell(c) * .7, 0)
        put(y, z * U(.4, 1), at); at += d + (U(.02, .09) if G.random() < .7 else U(.15, .4))
    e = np.zeros(n); put(e, y, .06); return (y + e * .5 + y[::-1] * .45) * swell(n, .15, .3)
def howl(s=3.4): # it screams with several throats at once
    n = N(s); y = np.zeros(n); up = np.array([.45, .8, 1.08, 1.15, 1.0, .82, .5])
    for f, k in ((392, 1), (415, .8), (587, .7), (622, .6), (880, .35), (196, .6)): y += throat(s, f * up * U(.985, 1.015), 'uaeao', .35, .12, .25, .55, seed=sd(), drive=3, q=6) * k * smoothed(n, 5, .5, 1)
    y = y * (1 + .35 * np.sin(2 * np.pi * 31 * tt(s)[:n])) + bp(white(n), arr([900, 2100, 2600, 1500], n), 2) * .9; y *= swell(n, .14, .42); pre = room(y[:N(.5)][::-1] * .5, .8, 3000, 1, (), 0)[::-1][-N(.55):]; return room(np.concatenate([pre * .5, y])[:n + N(.55)], 2.2, 2400, .6)
def panting():
    s = 1.8; y = np.zeros(N(s)); at = .02; inn = True
    while at < s - .4: d = U(.20, .27); m = N(d); x = white(m); z = bp(x, arr([900, 1500] if inn else [1300, 800], m), 3) + bp(x, arr([2300, 3000] if inn else [2600, 2000], m), 4) * .7 + throat(d, [150, 210] if inn else [120, 90], 'xe' if inn else 'ax', .6, .3, .6, .9, seed=sd(), size=1.05) * (.55 if inn else .8); put(y, z * swell(m, .3, .5) * U(.7, 1), at); at += d * .92; inn = not inn
    return y
def shriek(): s = U(1.05, 1.35); n = N(s); f = np.array([420, 900, 1080, 980, 520]) * U(.9, 1.08); y = throat(s, f, 'aeaex', .30, .16, .5, .8, seed=sd(), size=.95, drive=5) + throat(s, f * .498, 'aaaeo', .4, .2, .6, .9, seed=sd(), size=1.1, drive=4) * .8 + bp(white(n), 2900, 2) * .4; return y * env(n, .035, .5)
def cracks(s, k, lo, hi, d=.004): y = np.zeros(N(s)); [put(y, sum(bp(white(N(.05)) * np.exp(-np.arange(N(.05)) / SR / d), U(lo, hi), 7) for _ in range(3)) * U(.5, 1.4), abs(G.normal(.02, s * .25))) for _ in range(k)]; return y
def bite(): n = N(.55); y = cracks(.55, 9, 700, 2600) * 1.6 + bp(white(n), arr([500, 1500, 600], n), 2) * swell(n, .15, .6) * smoothed(n, 38, .1, 1); [put(y, bubble(U(260, 900), .035) * .5, U(.02, .4)) for _ in range(12)]; return y
def thump(s, f, k): n = N(s); t = tt(s); return (np.sin(2 * np.pi * np.cumsum(f * np.exp(-t * 7) + 45) / SR) * .30 + bp(white(n), 330, .9) * 1.6 + bp(white(n), 620, 1.) * .9 + bp(white(n), 1500, .7) * .6 * k) * env(n, .004, .07)
def swish(): n = N(.38); return (bp(white(n), arr([500, 1900, 700], n), 1.6) + bp(white(n), arr([1500, 3800, 1700], n), 2) * .4) * swell(n, .4, .5)
def dig(): y = np.zeros(N(1.5)); [put(y, snow(.35, 22, .7, 0, 900, 5200, .09), at) for at in (.0, .24, .43, .71, .9)]; m = N(1.4); return put(y, bp(white(m), 520, .8) * smoothed(m, 9, 0, 1) * .5 * swell(m, .1, .4), 0)

# --- far away ----------------------------------------------------------------------------------------------------------
far = lambda x, dark=1500, wet=1.2, dry=.35, s=3.6: room(lp(x, dark), s, dark, wet, ((.42, .5), (.93, .33), (1.6, .18)), dry)
def farhowl(): s = U(3.0, 3.8); a = U(120, 170); n = N(s); y = throat(s, a * np.array([.8, 1.25, 1.62, 1.7, 1.66, 1.4, .9]), 'uoooou', .22, .05, .3, .25, seed=sd(), size=1.12, q=10) + throat(s, a * 1.06 * np.array([.7, .9, 1.4, 1.75, 1.6, 1.3, .8]), 'uooau', .3, .08, .4, .4, seed=sd(), size=1.05) * .5; return far(y * swell(n, .3, .4), 1700)
def ice(): # a lid of ice under strain sings: high sounds arrive before low ones
    y = np.zeros(N(1.6))
    for _ in range(int(G.integers(2, 5))): d = U(.10, .32); m = N(d); t = np.arange(m) / SR; f = U(140, 260) + U(3500, 8000) * np.exp(-t / d * 7); put(y, (np.sin(2 * np.pi * np.cumsum(f) / SR) + .5 * np.sin(2 * np.pi * np.cumsum(f * 1.51) / SR)) * env(m, .001, d * .3) * U(.4, 1), U(0, .9))
    put(y, thump(.5, 60, .1) * .3, .02); return far(y, 3800, 1.3, .4, 4.2)
def creak(): # wood that sticks and slips
    s = U(1.6, 2.6); n = N(s); f = smoothed(n, 2.2, 14, 78); ph = np.cumsum(f * (1 + .5 * (slow(n, 40) - .5))) / SR; x = np.zeros(n); k = np.flatnonzero(np.diff(np.floor(ph)) > 0); x[k] = G.uniform(.4, 1, len(k)); base = U(.8, 1.2); y = sum(bp(x, base * F * (1 + .06 * smoothed(n, 2, -1, 1)), q) * g * 40 for F, q, g in ((330, 16, 1), (560, 22, .9), (870, 26, .7), (1330, 30, .5), (2050, 26, .3), (3100, 20, .16))); return room(y * swell(n, .2, .35) * smoothed(n, 5, .3, 1), 1.9, 2300, .5)
def snap(): y = cracks(.5, 3, 900, 3200, .006) * 2; put(y, cracks(.4, 9, 1500, 5200, .002) * .5, .05); return far(np.pad(y, (0, N(.4))), 3400, .9, .6, 2.6)
def knock(): y = np.zeros(N(1.7)); [put(y, sum(np.sin(2 * np.pi * f * tt(.3)) * env(N(.3), .001, d) * g for f, d, g in ((172, .05, .5), (263, .04, .7), (418, .030, 1), (760, .018, .8), (1240, .010, .5))) + cracks(.3, 1, 1200, 2400, .002)[:N(.3)] * .5, at) for at in np.cumsum([0, U(.38, .5), U(.42, .6)])]; return room(y, 1.6, 1500, .55)
def bowed(s=7.): # metal and water, drawn with a bow
    n = N(s); y = np.zeros(n); b = U(210, 300); bend = 1 + .035 * (smoothed(n, .8) - .5) + .05 * np.linspace(0, 1, n) * U(-1, 1)
    for r in (1, 1.06, 1.49, 1.58, 2.11, 2.24, 2.83, 3.17, 3.76, 4.31, 5.07, 6.2): f = b * r * bend * U(.995, 1.005); a = smoothed(n, U(.5, 1.6)) ** 2; j = np.cumsum(white(n)) * .004; y += (np.sin(2 * np.pi * np.cumsum(f) / SR + j - np.linspace(0, j[-1], n)) + bp(white(n), f, 60) * 2.4) * a / r ** .1
    return room(y * swell(n, .45, .4), 4.5, 3000, .8)
def caw():
    y = np.zeros(N(1.7)); at = .0; f = U(380, 470)
    for _ in range(int(G.integers(2, 4))): d = U(.26, .36); m = N(d); z = throat(d, f * np.array([.82, 1.1, 1.05, .8]), 'xaax', .35, .16, .55, .9, q=5, size=.72, seed=sd(), drive=4); put(y, z * swell(m, .15, .5), at); at += d + U(.12, .22)
    return far(y, 3000, .8, .55, 3.)
def sheds(): n = N(1.5); return room((bp(white(n), arr([2600, 1400, 700], n), .7) * swell(n, .4, .4) * .7 + np.pad(thump(.5, 70, .3), (N(.75), n - N(1.25))) * .8), 1.4, 2200, .35)      # a branch lets its snow go
def shutter(): y = np.zeros(N(2.)); put(y, creak()[:N(1.1)] * .5 / 3, 0); put(y, thump(.35, 120, .9) + cracks(.35, 3, 500, 1600, .006), .95); put(y, (thump(.35, 130, .9)) * .4, 1.18); return room(y, 1.3, 2000, .4)
def sigh(low): # wind that almost has a voice
    s = 5.; n = N(s); f = smoothed(n, .7, .84, 1.2) * low; x = white(n); return room((bp(x, f, 24) * 3 + bp(x, f * 1.5, 26) * 1.6 + bp(x, f * 2.02, 26) + bp(x, 700, .7) * .12) * swell(n, .45, .45), 2.6, 2600, .5)
def bell(): t = tt(7.); y = sum(np.sin(2 * np.pi * 174 * r * t * (1 + 1e-4 * i)) * np.exp(-t / d) * g for i, (r, d, g) in enumerate(((.5, 3.2, .3), (1, 3.0, .6), (1.19, 2.6, .6), (1.5, 2., .5), (2, 2.2, 1), (2.51, 1.4, .8), (2.66, 1.2, .6), (3.01, 1.1, .6), (4.1, .7, .5)))); y[:N(.004)] *= np.linspace(0, 1, N(.004)); return far(y, 2200, .9, .5, 4.)[:N(6.5)]
def scream(): s = 1.9; n = N(s); f = np.array([520, 880, 990, 930, 700, 430]) * U(.92, 1.06); return far(throat(s, f, 'aaeax', .22, .06, .15, .35, seed=sd(), size=.9, drive=2.5) * swell(n, .1, .5), 1900, 1.3, .3, 4.)
def running(): y = np.zeros(N(2.3)); at = 0.; [put(y, snow(.32, 20, 1.3, 0) * k, a) for a, k in zip(np.cumsum([0, .30, .28, .27, .27, .29, .31]), (.4, .6, .85, 1, .8, .5, .3))]; return room(lp(y, 3200), 1.4, 1800, .4)

# --- what never stops: two loops of the valley, for each ear -----------------------------------------------------------------
LONG = 26.
def ring(lo, hi, n, slope=0.): # noise that closes on itself
    F = np.fft.rfftfreq(n, 1 / SR); A = np.where((F > lo) & (F < hi), np.maximum(F, 1) ** slope, 0) * np.exp(1j * G.uniform(0, 2 * np.pi, len(F))); y = np.fft.irfft(A, n); return y / y.std()
def tide(n, parts, lo=0., hi=1.): t = np.arange(n) / n; y = sum(np.sin(2 * np.pi * (k * t + G.random())) / (1 + .25 * k) for k in parts); y = (y - y.min()) / (y.max() - y.min()); return lo + (hi - lo) * y
def moaning(n, f, wide, sway): # a narrow band of wind that wanders and comes home at the end of the loop
    base = ring(0, wide, n) + 1j * ring(0, wide, n); w = f * (1 + sway * (tide(n, (1, 2, 3, 5)) - .5)); ph = np.cumsum(w) / SR; ph *= round(ph[-1]) / ph[-1]; return np.real(base * np.exp(2j * np.pi * ph)) / 1.41
def night():
    n = N(LONG); L = np.zeros(n); R = np.zeros(n); both = lambda x, pan, k=1.: (L.__iadd__(x * k * np.sqrt(.5 - pan / 2)), R.__iadd__(x * k * np.sqrt(.5 + pan / 2)))
    both(ring(110, 520, n, -.3) * tide(n, (1, 2, 4), .30, 1), -.2, .15); both(ring(110, 520, n, -.3) * tide(n, (1, 3, 4), .30, 1), .25, .15); both(ring(420, 1100, n, -.5) * tide(n, (1, 2, 5), .1, 1), 0, .10)
    for f, pan, k in ((207.65, -.7, .30), (220, .55, .28), (311.1, .2, .40), (329.6, -.35, .38), (466.2, .8, .34), (493.9, -.85, .30), (698.5, .1, .16), (740, .5, .13)): both(moaning(n, f, 5.5, .07) * tide(n, (1, 2, 3), 0, 1) ** 2, pan, k)      # half steps apart, so it never rests
    t = np.arange(n) / SR; hold = lambda f: np.sin(2 * np.pi * round(f * LONG) / LONG * t); low = (hold(55) + hold(58.3) + .55 * hold(110) + .55 * hold(116.5) + .22 * hold(165) + .22 * hold(174.6)) * tide(n, (1, 2), .3, 1); both(low, 0, .115)
    both(ring(1200, 2600, n) * tide(n, (2, 3, 5), 0, 1) ** 3, .5, .030); both(ring(5200, 9000, n) * tide(n, (1, 4, 7), 0, 1) ** 3, -.5, .012); return np.stack([L, R])
def day():
    n = N(LONG); L = np.zeros(n); R = np.zeros(n); both = lambda x, pan, k=1.: (L.__iadd__(x * k * np.sqrt(.5 - pan / 2)), R.__iadd__(x * k * np.sqrt(.5 + pan / 2)))
    for pan in (-.8, 0, .8): both(ring(140, 900, n, -.7) * tide(n, (1, 2, 3, 5), .25, 1), pan, .22); both(ring(700, 3200, n, -.5) * tide(n, (2, 3, 5, 7), 0, 1) ** 2, pan, .055); both(ring(4000, 10000, n) * tide(n, (3, 5, 8), 0, 1) ** 3, pan, .016)
    both(moaning(n, 523, 9, .10) * tide(n, (1, 3), 0, 1) ** 3, .4, .040); both(moaning(n, 349, 8, .08) * tide(n, (1, 2), 0, 1) ** 3, -.5, .050); return np.stack([L, R])

# --- boots in real snow: single footfalls cut out of recordings ------------------------------------------------------------------
Q = np.random.default_rng(11); V = lambda a, b: float(Q.uniform(a, b))      # its own dice, so the voices above stay exactly as they were
def record(name):
    with wave.open(f'{ROOT}/assets/raw/sound/{name}.wav') as w: sr, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, w.getnchannels()).mean(1) / 32768.
    k = int(np.gcd(SR, sr)); return resample_poly(x, SR // k, sr // k)
def quieted(x, floor): # what lies under the steps (wind, the recorder's own hiss) is taken away band by band
    n = 1024; h = 256; W = np.hanning(n); p = np.pad(x, (n, n)); m = (len(p) - n) // h; F = np.array([np.fft.rfft(p[i * h:i * h + n] * W) for i in range(m)]); P = np.abs(F); lo = np.percentile(P, floor, 0); g = np.clip(1 - 1.9 * lo / (P + 1e-9), .03, 1); g = (g + np.roll(g, 1, 0) + np.roll(g, -1, 0)) / 3
    y = np.zeros(len(p)); c = np.zeros(len(p)); [(y.__setitem__(slice(i * h, i * h + n), y[i * h:i * h + n] + np.fft.irfft(F[i] * g[i]) * W), c.__setitem__(slice(i * h, i * h + n), c[i * h:i * h + n] + W * W)) for i in range(m)]; return (y / np.maximum(c, 1e-3))[n:n + len(x)]
def footfalls(name, floor=20, lo=.16, hi=.46, strong=.25):
    x = hp(quieted(record(name), floor), 90); h = N(.01); r = np.sqrt(np.array([np.mean(x[i:i + h] ** 2) for i in range(0, len(x) - h, h)])); e = np.convolve(r, np.hanning(17) / np.hanning(17).sum(), 'same'); pk, _ = find_peaks(e, distance=26, prominence=e.max() * strong); out = []
    for q in pk:
        a = q; b = q; edge = e[q] * .13
        while a > 0 and e[a] > edge and q - a < 24: a -= 1
        while b < len(e) - 1 and e[b] > edge and b - q < 34: b += 1
        if (b - a) * .01 < lo or a < 2: continue
        y = x[a * h:min(b * h, a * h + N(hi))].copy(); top = np.sqrt(np.convolve(y * y, np.ones(1200) / 1200, 'same').max()); y = np.tanh(y / (top * 3.2)) * top * 3.2      # single hard clicks are pressed down: snow has none
        u, d = N(.014), N(.09); y[:u] *= np.linspace(0, 1, u) ** 2; y[-d:] *= np.linspace(1, 0, d) ** 2; out.append(y / top)
    return out
def boot(y, weight=.5, bright=6200, rate=1.): # one footfall as he makes it: a little darker, with his weight under it
    y = np.interp(np.arange(0, len(y) - 1, rate), np.arange(len(y)), y); n = len(y); y = lp(y, bright, .6); m = min(n, N(.16)); w = lp(bp(Q.standard_normal(m), 128, .8), 260) * env(m, .016, .040); w /= np.abs(w).max() + 1e-9; y = y.copy(); y[:m] += w * weight * .9; return y
BOOTS = {}
def boots():
    if not BOOTS: fine = footfalls('231852') + footfalls('187381'); crust = footfalls('262699') + footfalls('422630') + footfalls('379212', 30, .2, .6); BOOTS.update(step=[boot(y, V(.35, .6), V(5200, 6600)) for y in fine], crunch=[boot(y, V(.5, .8), V(4300, 5600), V(.92, 1.)) for y in crust]); print({k: len(v) for k, v in BOOTS.items()})
    return BOOTS
def trail(): # a dead leg pulled through deep snow, and the other one set down
    x = hp(quieted(record('379212'), 30), 140); m = N(V(.55, .75)); a = int(V(.1, .75) * (len(x) - m)); y = np.zeros(m + N(.42)); w = x[a:a + m]; w = np.tanh(w / (np.std(w) * 2.6)); put(y, lp(w, 3800) * swell(m, .35, .45) * .55, 0); b = boots()['crunch']; put(y, b[int(V(0, len(b)))] * .8, m / SR - .10); return y
def runner(): b = boots()['step']; y = np.zeros(N(2.3)); at = 0.; [put(y, b[int(V(0, len(b)))] * k, a) for a, k in zip(np.cumsum([0, .30, .28, .27, .27, .29, .31]), (.4, .6, .85, 1, .8, .5, .3))]; return room(lp(y, 2600), 1.4, 1800, .4)
REAL = {'step': (12, .17, lambda i: boots()['step'][i % len(boots()['step'])]), 'crunch': (12, .17, lambda i: boots()['crunch'][i % len(boots()['crunch'])]), 'drag': (5, .17, lambda i: trail()), 'running': (2, .20, lambda i: runner())}

# --- the list: name, how many, how loud, how it is made -------------------------------------------------------------------------
LIST = [
    ('step', 6, .20, lambda: snow(.30, 34, .8, .10, 1700, 8000, .10)), ('crunch', 7, .26, lambda: snow(.46, 40, 1.5, .55, 1100, 6200, .16, .8)), ('drag', 4, .22, drag), ('wade', 4, .22, wade), ('stroke', 3, .22, lambda: wade(1.2, 1.2)),
    ('heart', 1, .30, heart), ('inhale', 2, .12, lambda: breath(U(.7, .9), .3, True)), ('exhale', 3, .12, lambda: breath(U(.8, 1.1), .4, False)), ('gasp', 2, .16, lambda: breath(.42, 1, True)), ('huff', 3, .16, lambda: breath(.5, 1, False)), ('grunt', 3, .24, lambda: grunt(.5, [150, 128, 96], 'xa')), ('strain', 3, .20, lambda: grunt(.8, [122, 150, 118], 'xex', .5)), ('dying', 1, .24, lambda: np.concatenate([grunt(.7, [165, 140, 100], 'ax'), breath(2.2, 1, False) * .9])),
    ('moan', 4, .22, moan), ('rasp', 4, .20, rasp), ('lunge', 3, .30, lunge), ('rattle', 4, .20, lambda: rattle(U(1.5, 2.3))), ('screech', 3, .28, screech), ('whisper', 4, .13, whisper), ('howl', 1, .36, howl), ('hiss', 2, .20, lambda: whisper(1.) + bp(white(N(1.)), arr([2000, 4200, 2600], N(1.)), 2) * env(N(1.), .08, .3) * .8), ('pant', 3, .18, panting), ('shriek', 3, .32, shriek),
    ('bite', 3, .26, bite), ('hit', 3, .26, lambda: thump(.4, 110, 1.4)), ('thud', 3, .26, lambda: put(np.pad(thump(.5, 80, .5), (0, N(.1))), snow(.5, 26, .8, 0), .0)), ('swish', 3, .16, swish), ('dig', 2, .24, dig), ('break', 2, .28, lambda: put(cracks(1.1, 16, 500, 2400, .006) * 1.4, thump(.5, 90, .6), .05)),
    ('farhowl', 3, .20, farhowl), ('ice', 3, .22, ice), ('creak', 4, .18, creak), ('snap', 3, .24, snap), ('knock', 2, .24, knock), ('bowed', 3, .17, bowed), ('caw', 3, .20, caw), ('sheds', 2, .16, sheds), ('shutter', 2, .22, shutter), ('sigh', 3, .15, lambda: sigh(U(330, 560))), ('bell', 1, .20, bell), ('scream', 1, .20, scream), ('running', 2, .22, running)]

# --- the powers: real fire (public domain recordings, docs/ASSETS.md), and what heavy things sound like, made here ------------------------
def round_(x, s, seam=.7): # a stretch that closes on itself; .3 s of it repeated at both ends so that a player may cut anywhere there
    n = N(s); m = N(seam); x = np.resize(x, n + m).copy(); k = np.sqrt(np.linspace(0, 1, m)); y = x[:n].copy(); y[:m] = x[:m] * k + x[n:n + m] * k[::-1]; p = N(.3); return np.concatenate([y[-p:], y, y[:p]])
def crackling(): x = hp(quieted(record('418274'), 15), 140); y = hp(record('410404'), 200); h = max(len(x), len(y)); x = np.resize(x, h) / np.sqrt((x ** 2).mean()); y = np.resize(y, h) / np.sqrt((y ** 2).mean()); z = x + .6 * y; z = np.tanh(z * .28) / .28; return z                     # single loud cracks are held back a little
def burning(s=6.): n = N(s + 1); x = crackling()[N(1):N(1) + n]; low = record('186924')[:n]; low = low / np.sqrt((low ** 2).mean()); air = bp(white(n), smoothed(n, 5, 260, 620), .8); air /= np.sqrt((air ** 2).mean()); puffs = smoothed(n, 9, .35, 1.); return round_(x * .55 + low * .35 + air * puffs * .8 + bp(white(n), smoothed(n, 7, 900, 2100), .9) * puffs * .16, s)
def catching(): s = U(1.1, 1.4); n = N(s); f = arr([240, 980, 620, 300], n); y = bp(white(n), f, .7) * swell(n, .10, .8) * 1.5 * smoothed(n, 22, .5, 1) + lp(white(n), arr([120, 420, 90], n), .8) * swell(n, .07, .7) * 2.4; c = crackling(); a = int(G.integers(0, len(c) - n)); return y + c[a:a + n] * swell(n, .25, .6) * .12
def boom(): n = N(2.6); t = tt(2.6); y = np.sin(2 * np.pi * np.cumsum(150 * np.exp(-t * 6) + 38) / SR) * env(n, .003, .42) * 1.1 + np.tanh(lp(white(n), arr([2400, 700, 220, 120], n), .7) * 3) * env(n, .003, .34) * 1.2 + bp(white(n), 340, .8) * env(n, .01, .7) * .9; [put(y, bp(white(N(.09)), U(500, 2600), 3) * env(N(.09), .002, .02) * U(.1, .5), a) for a in .25 + np.sort(G.random(34)) ** 1.5 * 1.7]; return y
def sizzle(): x = record('155660'); x = x / np.sqrt((x ** 2).mean()); s = U(1.6, 2.3); n = N(s); y = np.resize(np.concatenate([x[:N(.9)], x[:N(.9)][::-1]]), n) * smoothed(n, 26, .4, 1); return bp(y, arr([4200, 3000, 1900], n), .6) * swell(n, .04, .8) + y * swell(n, .03, .85) * .4
def slam(): n = N(2.0); t = tt(2.); y = np.sin(2 * np.pi * np.cumsum(96 * np.exp(-t * 9) + 41) / SR) * env(n, .002, .36) * 1.5 + bp(white(n), 250, .8) * env(n, .003, .16) * 2.6 + cracks(2., 14, 260, 1500, .012) * env(n, .001, .5) * 1.6; m = N(.9); put(y, snow(.5, 60, 2.2, 0, 500, 3600, .05) * 1.2, .015); return put(y, bp(white(m), arr([900, 420], m), .8) * swell(m, .1, .8) * .7, .10)
def heavy(s=6.): # a weight that leans on the ears: slow beats low down, and their voice higher up for a small loudspeaker
    n = N(s); t = tt(s); q = lambda f: np.round(f * s) / s; w = .72 + .28 * np.sin(2 * np.pi * q(1.5) * t); y = sum(np.sin(2 * np.pi * q(f) * t + p) * g for f, g, p in ((55, .8, 0), (57.5, .7, 1), (110, .5, 2), (165.3, .34, .4), (331, .22, 1.1), (334, .20, .3), (497, .10, 2))) * w; e = np.concatenate([y, y[:N(.7)]]); r = bp(white(len(e)), 420, 3.) * .5 + bp(white(len(e)), 150, 1.2) * .8; return round_(np.tanh((e + r) * .9), s)
def hollow(s=6.): # where nothing is: air torn over an edge, and something under it that breathes in
    n = N(s + .7); t = np.arange(n) / SR; y = sum(bp(white(n), smoothed(n, 1.2, f * .9, f * 1.12), 14) * g for f, g in ((310, 2.2), (466, 1.7), (702, 1.1), (1180, .5))) * smoothed(n, 5, .5, 1) + lp(white(n), 130, .8) * 2.4 * smoothed(n, 3, .5, 1); q = lambda f: np.round(f * s) / s; return round_(np.tanh(y * .7 + np.sin(2 * np.pi * q(44) * t) * .5 + np.sin(2 * np.pi * q(132) * t + 3 * np.sin(2 * np.pi * q(.33) * t)) * .28), s)
def rising(): n = N(2.2); f = arr([48, 60, 88, 120], n); y = (np.sin(2 * np.pi * np.cumsum(f) / SR) + .5 * np.sin(2 * np.pi * np.cumsum(f * 3.01) / SR) + .3 * np.sin(2 * np.pi * np.cumsum(f * 5.02) / SR)) * swell(n, .5, .35); [put(y, bp(white(N(.12)), U(300, 1700), 3) * env(N(.12), .003, .03) * U(.2, .7), a) for a in G.random(26) * 1.8]; return y + bp(white(n), arr([200, 700, 1500], n), 1.2) * swell(n, .7, .25) * .8
def clatter(): y = np.zeros(N(1.5)); [put(y, sum(np.sin(2 * np.pi * f * U(.94, 1.06) * tt(.16)) * np.exp(-tt(.16) / d) * g for f, d, g in ((U(420, 760), .018, .7), (U(1100, 1900), .010, .5), (U(2400, 3900), .005, .3))) * U(.3, 1) + bp(white(N(.16)), 500, 1) * env(N(.16), .002, .03) * .8, a) for a in np.sort(G.random(11)) ** 1.6 * 1.15]; return y
def sunrise(): n = N(3.2); t = tt(3.2); return sum(np.sin(2 * np.pi * f * t + 1.4 * np.sin(2 * np.pi * .7 * t + i)) * swell(n, .12 + .06 * i, .7) * g for i, (f, g) in enumerate(((196, .8), (293.7, .6), (392.6, .5), (587.3, .30), (881, .16), (1318, .08)))) + bp(white(n), arr([700, 2600, 1500], n), 1.5) * swell(n, .2, .7) * .35
# --- the later powers: thunder, sparks, ice, wood that grows, and time and space, which have no sound of their own and borrow one
def thunder(near): # a tearing crack, then the sky falling down the stairs
    n = N(4.2); y = np.zeros(n); [put(y, (bp(white(N(.22)), U(700, 2600), 1.1) * env(N(.22), .0008, U(.012, .04)) * 3 + hp(white(N(.22)), 3000) * env(N(.22), .0006, .012)) * U(.4, 1) * near, a) for a in np.concatenate([[0], np.sort(G.random(7)) * .16])]; roll = lp(white(n), arr([1500, 620, 300, 190, 130], n), .8) * smoothed(n, 7, .12, 1) ** 1.6; [put(y, (np.sin(2 * np.pi * np.cumsum(U(88, 130) * np.exp(-tt(.7) * 5) + 40) / SR) * .9 + bp(white(N(.7)), U(200, 420), .9) * 2.2) * env(N(.7), .012, U(.10, .22)) * k, a) for a, k in ((.03, 1.3), (.34, .8), (.62, 1.), (1.05, .6), (1.7, .5), (2.4, .3))]
    return room(np.tanh((y + roll * env(n, .03, 1.5) * 1.8) * 1.2), 3.2, 1500, .45)
def zap(): # a spark that cannot hold still
    s = U(.55, .75); n = N(s); y = np.zeros(n); [put(y, (bp(white(N(.03)), U(1500, 5200), 2) * 2 + hp(white(N(.03)), 2500)) * env(N(.03), .0004, U(.002, .008)) * U(.3, 1), a) for a in np.sort(G.random(46)) * s * .92]; t = tt(s); hum = np.sign(np.sin(2 * np.pi * 100 * t)) * .5 + np.sin(2 * np.pi * 200 * t); return y * smoothed(n, 30, .3, 1) * np.exp(-t * 2.2) * 2 + bp(np.tanh(hum * 3) + white(n) * .5, 1900, 1.4) * env(n, .003, .16) * .9 + bp(hum, 420, 1.2) * env(n, .004, .2) * .7
def frost(): # water becoming hard all at once: a rush of small cracks, and glass bending
    s = 1.8; n = N(s); y = np.zeros(n); [put(y, sum(bp(white(N(.05)) * np.exp(-tt(.05) / U(.001, .004)), U(1400, 6200), 9) for _ in range(2)) * U(.2, 1.1) * np.exp(-a * 1.3), a) for a in np.sort(G.random(120)) ** 1.5 * 1.6]; t = tt(s); g = sum(np.sin(2 * np.pi * np.cumsum(f * (1 + .16 * np.exp(-t * 5))) / SR + 1.3 * np.sin(2 * np.pi * f * 1.41 * t)) * np.exp(-t / d) * k for f, d, k in ((1310, .28, .10), (2090, .20, .08), (730, .34, .10))); return room(y * 1.5 + g + bp(white(n), arr([3600, 1800, 900], n), .8) * env(n, .02, .22) * .8, 1.2, 4200, .3)
def shatter(): # and breaking
    n = N(1.7); y = np.zeros(n); [put(y, sum(np.sin(2 * np.pi * f * tt(.22)) * np.exp(-tt(.22) / d) * g for f, d, g in ((U(900, 1900), .020, .6), (U(2300, 3900), .012, .5), (U(4200, 6800), .007, .35))) * U(.2, 1) * np.exp(-a * 2), a) for a in np.concatenate([[0, .008], np.sort(G.random(34)) ** 1.8 * 1.35])]; put(y, bp(white(N(.3)), 1700, .7) * env(N(.3), .001, .035) * 2.4, 0); put(y, thump(.4, 84, .9) * .9, 0); return room(y, 1.1, 5000, .25)
def slash(): n = N(.85); t = tt(.85); return bp(white(n), arr([900, 5200, 2600, 900], n), 1.7) * env(n, .018, .075) * 2.2 + bp(white(n), arr([300, 900, 420], n), 1.2) * env(n, .02, .13) * 1.1 + sum(np.sin(2 * np.pi * f * U(.98, 1.02) * t + .6 * np.sin(2 * np.pi * f * .37 * t)) * np.exp(-t / d) * g for f, d, g in ((1960, .16, .16), (3140, .12, .12), (4710, .07, .08))) * np.minimum(t / .02, 1)
def click(): n = N(.5); y = np.zeros(n); [put(y, (sum(np.sin(2 * np.pi * f * tt(.12)) * np.exp(-tt(.12) / d) * g for f, d, g in ((640, .010, .8), (1870, .014, .6), (3420, .010, .4))) + bp(white(N(.12)), 2400, 1.5) * env(N(.12), .0005, .004) * 1.5) * k, a) for a, k in ((0, .35), (.045, 1))]; return room(y, .7, 4000, .2)
def grow(): # wood forced up through frozen ground
    n = N(2.1); y = put(np.zeros(n), snow(.6, 60, 2.0, 0, 400, 3000, .06) * 1.3, 0); f = smoothed(n, 5, 14, 60) * np.linspace(1.3, .5, n); ph = np.cumsum(f) / SR; k = np.flatnonzero(np.diff(np.floor(ph)) > 0); imp = np.zeros(n); imp[k] = G.normal(1, .3, len(k)); return y + sum(bp(imp, c, q) * g for c, q, g in ((310, 6, 26), (560, 9, 24), (980, 11, 16), (1720, 10, 9))) * swell(n, .08, .6) + cracks(2.1, 16, 500, 2600, .006) * env(n, .001, .7) * 1.4 + lp(white(n), 190) * env(n, .01, .3) * 2.2
def tick(): n = N(.7); y = np.zeros(n); put(y, sum(np.sin(2 * np.pi * f * tt(.4)) * np.exp(-tt(.4) / d) * g for f, d, g in ((392, .09, .5), (1046, .05, .5), (2790, .018, .4))) + bp(white(N(.4)), 1500, 2) * env(N(.4), .0005, .006) * 1.4, 0); return room(y, 1.6, 2600, .5)
def back(): # the last second, played the wrong way round
    x = np.concatenate([sum(np.sin(2 * np.pi * f * tt(1.6)) * np.exp(-tt(1.6) / .45) * g for f, g in ((220, .6), (329.6, .5), (554.4, .4), (880, .2))) + bp(white(N(1.6)), arr([1800, 500], N(1.6)), 1) * np.exp(-tt(1.6) / .3) * .9]); n = len(x); [put(x, (bp(white(N(.1)), U(600, 2600), 5) * np.exp(-tt(.1) / .02)) * U(.3, .9), a) for a in G.random(9) * 1.2]; x = room(x, 1.2, 3000, .4)[:n]; return x[::-1] * np.minimum(tt(1.6) / .05, 1)
def stretch(): # a rope under load, let go
    n = N(1.9); t = tt(1.9); f = 150 * np.exp(-t * .9) + 46; y = np.sin(2 * np.pi * np.cumsum(f) / SR + 2.2 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)) * .8 + np.sin(2 * np.pi * np.cumsum(f * 4.02) / SR + 1.2 * np.sin(2 * np.pi * np.cumsum(f * 2.98) / SR)) * .4; return np.tanh(y * 1.5) * swell(n, .06, .8) + bp(white(n), arr([2400, 700, 240], n), 2.2) * swell(n, .05, .8) * 1.4
def ringing(s, parts, bend=0.): # a thing of metal or glass that goes on by itself: every part of it a pair, a hair apart, so that it beats
    t = tt(s); return sum((np.sin(2 * np.pi * f * (t + bend * np.exp(-t * 9)) + U(0, 6)) + .8 * np.sin(2 * np.pi * f * (1 + U(.0006, .0021)) * t + U(0, 6))) * np.exp(-t / d) * g for f, d, g in parts)
def steel(): # a thin blade leaves its sheath, and sings
    n = N(2.4); y = np.zeros(n); m = N(.34); put(y, bp(white(m), arr([1500, 3400, 6400], m), 3.) * swell(m, .55, .12) * (1 + .6 * np.sign(np.sin(2 * np.pi * np.cumsum(np.linspace(60, 210, m)) / SR))) * .5, 0); k = U(.97, 1.03)
    put(y, ringing(2.0, [(f * k, d, g) for f, d, g in ((1240, .55, .16), (2310, .70, .22), (3465, .42, .13), (5210, .26, .08), (7480, .12, .05))], .0004) * np.minimum(tt(2.0) / .012, 1), .27); return room(y, 2.2, 5200, .30)
def opened(): # many cuts open in the same breath
    n = N(2.6); y = np.zeros(n); at = np.sort(np.append(0, G.uniform(.01, .20, 6)))
    for i, a in enumerate(at): m = N(.32); put(y, bp(white(m), arr([1200 + 500 * i, 6800, 2200], m), 2.2) * env(m, .004, .060) * U(1.6, 2.9), a)
    m = N(1.2); t = tt(1.2); put(y, (np.sin(2 * np.pi * np.cumsum(210 * np.exp(-t * 11) + 62) / SR) * .6 + np.sin(2 * np.pi * np.cumsum(620 * np.exp(-t * 9) + 330) / SR) * .6) * env(m, .003, .20), .03); put(y, ringing(2.2, [(f, d, g) for f, d, g in ((1870, .5, .09), (2805, .6, .10), (4190, .35, .06))]) * np.minimum(tt(2.2) / .03, 1), .10); return room(y, 2.8, 3800, .45)
def cable(): # a long wire under load is let go: the high of it arrives first, and falls through every tone
    s = 1.5; n = N(s); t = tt(s) + .004; y = np.zeros(n)
    for k, (c, g, at) in enumerate(((13.5, 1., 0), (18.5, .55, .055), (27., .35, .12))): f = np.minimum((c / t) ** 1.12 + 70, 9000); put(y, np.sin(2 * np.pi * np.cumsum(f) / SR + 1.1 * np.sin(2 * np.pi * np.cumsum(f * .5) / SR)) * np.exp(-t / .24) * g * np.minimum(t / .006, 1), at)
    put(y, bp(white(N(.1)), 3200, 1.2) * env(N(.1), .0006, .012) * 1.6, 0); return room(y * U(.95, 1.05), 2.4, 3000, .5)
def prism(): # light breaks into its colours: a run of rubbed glass, each a little brighter
    n = N(2.8); y = np.zeros(n); root = U(.98, 1.02) * 587.3
    for i, r in enumerate((1, 6 / 5, 3 / 2, 9 / 5, 9 / 4, 3)): m = N(1.7); f = root * r; t = tt(1.7); put(y, (np.sin(2 * np.pi * f * t + .5 * np.sin(2 * np.pi * 5.1 * t)) + .35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / .12) + .16 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / .05)) * np.minimum(t / .02, 1) * np.exp(-t / (.62 - i * .05)) * (.8 - .06 * i) + bp(white(m), f * 2, 14) * np.exp(-t / .3) * .5, .055 * i + U(0, .012))
    return room(y, 3.2, 6000, .55)
def drops(): # a handful of water thrown up and coming down
    n = N(1.3); y = np.zeros(n); [put(y, bubble(U(420, 1700), U(.035, .11)) * U(.25, 1), at) for at in np.sort(G.uniform(0, .75, 15)) ** 1.15]; m = N(.6); put(y, bp(white(m), arr([700, 2100, 1100], m), .9) * swell(m, .3, .5) * .20, 0); return room(y, 1.6, 3600, .35)
def drunk(): # life drawn out of something: two thick swallows, and the breath after
    n = N(1.7); y = np.zeros(n)
    for at, k in ((0, 1.), (.40, .75)): m = N(.42); t = tt(.42); put(y, (np.sin(2 * np.pi * np.cumsum(210 + 240 * np.minimum(t / .16, 1) ** 2) / SR) * .9 + np.sin(2 * np.pi * np.cumsum(420 + 560 * np.minimum(t / .16, 1) ** 2) / SR) * .5 + bp(white(m), arr([260, 760, 420], m), 3.5) * 1.4) * swell(m, .42, .42) * k, at)
    m = N(.9); put(y, throat(.9, [92, 84, 60], 'oa', .9, .1, .3, .2, seed=sd(), size=1.2)[:m] * swell(m, .3, .6) * .32, .72); return room(y, 1.5, 1500, .35)
def toll(): # a great bell heard the wrong way round: it gathers out of nothing, and is cut off as it is struck
    s = 1.75; y = ringing(s, [(165 * r, d, g) for r, d, g in ((1, 1.2, .5), (2, .9, .55), (2.4, .8, .42), (3, .55, .30), (4.07, .4, .24), (5.43, .28, .15))])[::-1] * np.linspace(0, 1, N(s)) ** .6; m = N(.5); y = np.pad(y, (0, N(.9))); put(y, (np.sin(2 * np.pi * np.cumsum(120 * np.exp(-tt(.5) * 9) + 46) / SR) * 1.3 + bp(white(m), 340, .9) * .5) * env(m, .002, .11), s - .01); return room(y, 2.4, 1800, .4)
def grind(): # stone turning on stone
    n = N(1.5); f = smoothed(n, 7, 16, 52); ph = np.cumsum(f) / SR; k = np.flatnonzero(np.diff(np.floor(ph)) > 0); imp = np.zeros(n); imp[k] = G.uniform(.3, 1, len(k)); y = sum(bp(imp * 14 + white(n) * .06, q, 7) * g for q, g in ((310, 1.), (590, .8), (1130, .5), (2350, .28))) * swell(n, .18, .45); [put(y, sum(np.sin(2 * np.pi * h * U(.9, 1.1) * tt(.12)) * np.exp(-tt(.12) / .014) for h in (640, 1190, 2100)) * U(.05, .22), at) for at in G.uniform(.05, 1.1, 7)]; return room(y, 1.4, 2000, .3)
def leaves(): # dead leaves picked up and carried round
    n = N(1.5); go = swell(n, .3, .5) * smoothed(n, 9, .35, 1); y = bp(white(n), arr([500, 1500, 800], n), .8) * go * .20; [put(y, bp(white(N(.03)), U(2200, 7200), 1.6) * env(N(.03), .0006, U(.002, .008)) * U(.2, 1) * (go[min(n - 1, N(at))]), at) for at in G.uniform(0, 1.42, 150)]; return room(y, 1.2, 4200, .22)
MORE = [('fire', 1, .20, burning), ('catch', 3, .24, catching), ('boom', 2, .30, boom), ('sizzle', 3, .18, sizzle), ('slam', 3, .30, slam), ('heavy', 1, .20, heavy), ('hollow', 1, .20, hollow), ('rising', 1, .20, rising), ('clatter', 4, .20, clatter), ('sunrise', 1, .16, sunrise), ('thunder', 3, .30, lambda: thunder(1)), ('rumble', 1, .24, lambda: thunder(.04)), ('zap', 3, .20, zap), ('frost', 2, .20, frost), ('shatter', 3, .22, shatter), ('slash', 3, .22, slash), ('click', 1, .14, click), ('grow', 2, .22, grow), ('tick', 1, .16, tick), ('back', 1, .20, back), ('stretch', 1, .22, stretch),
        ('steel', 3, .13, steel), ('opened', 2, .24, opened), ('cable', 3, .20, cable), ('prism', 2, .13, prism), ('drops', 3, .13, drops), ('drunk', 2, .20, drunk), ('toll', 1, .20, toll), ('grind', 3, .18, grind), ('leaves', 3, .13, leaves)]

def tail(x): e = np.abs(x); k = np.flatnonzero(e > .006); m = min(len(x), (k[-1] if len(k) else 0) + N(.03)); x = x[:m].copy(); q = N(.02); x[-q:] *= np.linspace(1, 0, q); return x
def pack(x, ch, name, rate): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libopus', '-b:a', rate, '-f', 'ogg', OUT + name + '.bin'], input=(x.T if ch > 1 else x).astype('f4').tobytes(), check=True)
def one_more(job): # each of the powers' sounds has dice of its own, so that one can be changed alone
    name, i, seed = job; k, make = next((q[2], q[3]) for q in MORE if q[0] == name); G.bit_generator.state = np.random.default_rng(seed).bit_generator.state; x = loud(hp(make(), 45), k); return x if name in ('fire', 'heavy', 'hollow') else tail(x)
if __name__ == '__main__': # python tools/sound/make.py [more]   more: only the powers' sounds, onto what was made before (assets/work/sound.npz)
    from multiprocessing import Pool
    os.makedirs(OUT, exist_ok=True); KEPT = ROOT + '/assets/work/sound.npz'; more = sys.argv[1:] == ['more']; pad = N(.25)
    if not more:
        spots = {}; line = [np.zeros(N(.1))]; at = .1
        for name, many, k, make in LIST:
            spots[name] = []
            made = [make() for _ in range(many)]                                          # the old boots are still thrown with the same dice, so every voice after them stays the one that was chosen
            if name in REAL: many, k, real = REAL[name]; made = [real(i) for i in range(many)]
            for x in made: x = tail(loud(hp(x, 60), k)); spots[name].append([round(at, 4), round(len(x) / SR, 4)]); line += [x, np.zeros(N(.06))]; at += len(x) / SR + .06; at = round(at * SR) / SR
        beds = {}
        for k, f in (('night', night), ('day', day)): x = f(); x = x / np.abs(x).max() * .82; beds[k] = np.concatenate([x[:, -pad:], x, x[:, :pad]], 1).astype('f4')
        [pack(x, 2, k, '56k') for k, x in beds.items()]; first = np.concatenate(line).astype('f4'); np.savez(KEPT, one=first, spots=json.dumps(spots), at=at)
    else: q = np.load(KEPT); first, spots, at = q['one'], json.loads(str(q['spots'])), float(q['at'])
    jobs = [(name, i, 23 + 97 * j + i) for j, (name, many, _, _) in enumerate(MORE) for i in range(many)]; line = [first]
    with Pool(3) as P:
        for (name, i, _), x in zip(jobs, P.map(one_more, jobs, 1)): spots.setdefault(name, []).append([round(at, 4), round(len(x) / SR, 4)]); line += [x, np.zeros(N(.06))]; at += len(x) / SR + .06; at = round(at * SR) / SR
    one = np.concatenate(line).astype('f4'); pack(one, 1, 'all', '72k'); json.dump(dict(spots=spots, loop=[pad / SR, pad / SR + LONG]), open(OUT + 'sound.json', 'w'), separators=(',', ':')); print(round(len(one) / SR, 1), 's of sounds,', round(sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) / 1024), 'KB')
