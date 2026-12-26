"""The voices and the wings of the living animals, cut out of real recordings given to the public domain (CC0; listed in tools/assets.json, fetched by tools/fetch.mjs
into assets/raw/sound). Only the buzzard is made here. Run: python tools/sound/animals.py   (writes public/assets/sound/wild.bin and wild.json)"""
import json, os, numpy as np, make as M
from make import SR, N, OUT, record, quieted, hp, lp, bp, white, loud, tail, tt, swell
def cut(name, spans, lo=300, hi=11000, clean=25, lead=.015, end=.05): # each span with its own short way in and out
    x = record(name); x = lp(hp(quieted(x, clean) if clean else x, lo), hi); out = []
    for a, b in spans: y = x[max(0, N(a - lead)):N(b + end)].copy(); i, o = N(lead), N(end); y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.linspace(1, 0, o) ** 2; out.append(y)
    return out
def mew(k): # a buzzard far up: a thin cry that falls
    s = 1.15; n = N(s); t = tt(s); f = np.interp(t / s, [0, .08, .22, 1], [1750, 2350, 2250, 1380]) * k * (1 + .012 * np.sin(2 * np.pi * 31 * t)); p = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(p) + .42 * np.sin(2 * p) + .2 * np.sin(3 * p) + bp(white(n), f, 9) * .5) * swell(n, .10, .55)
LIST = [ # name, loudness, the pieces
    ('caw', .20, lambda: cut('389609', [(.34, .67), (.83, 1.22), (1.37, 1.73), (1.90, 2.25), (2.56, 2.88), (3.28, 3.59), (4.09, 4.40)], 380) + cut('387543', [(.14, .43), (.86, 1.05)], 500)),
    ('croak', .20, lambda: cut('66763', [(.31, .86), (1.17, 1.76)], 520, 8000) + cut('67356', [(.51, .97), (1.41, 1.90), (2.67, 3.17), (5.99, 6.50)], 520, 8000) + cut('346318', [(.36, .74), (1.24, 1.66), (2.09, 2.54)], 420, 7500)),
    ('alarm', .20, lambda: cut('182090', [(1.22, 1.85), (2.03, 2.70), (2.77, 3.70), (3.86, 4.60), (4.83, 5.62)], 400)),
    ('wings', .15, lambda: cut('392404', [(3.0, 5.2), (8.7, 11.2)], 170, 6500, 15, .1, .4) + cut('409779', [(.04, 1.05), (2.03, 2.80)], 150, 8000, 10, .02, .1)),
    ('flutter', .13, lambda: cut('240476', [(.04, .56)], 260, 9000, 10) + cut('330964', [(.56, 1.30)], 220, 9000, 0) + cut('330965', [(.32, .93)], 220, 9000, 0)),
    ('chatter', .12, lambda: cut('342161', [(.26, .46)], 700) + cut('342160', [(.10, .60)], 700) + cut('342163', [(.10, .28)], 1200) + cut('342164', [(.26, .94), (2.04, 2.24), (2.38, 3.07)], 900)),
    ('chip', .10, lambda: cut('369546', [(.09, .41), (1.00, 1.24), (1.25, 1.50), (2.02, 2.27), (2.39, 2.63)], 1600)),
    ('hoot', .20, lambda: cut('415153', [(.46, 1.45), (3.08, 5.15)], 250, 3500, 25, .03, .15) + cut('398734', [(1.10, 3.42)], 220, 2500, 25, .03, .12)),
    ('screech', .17, lambda: cut('203520', [(4.72, 5.60), (8.74, 10.0), (12.13, 12.98)], 450, 7000)),
    ('squeak', .11, lambda: cut('143125', [(6.40, 6.50), (6.92, 7.05), (7.38, 7.54), (7.86, 8.04), (8.55, 8.68), (9.36, 9.54), (9.81, 9.97)], 1400, 12000, 20, .008, .03)),
    ('gnaw', .10, lambda: cut('143250', [(1.50, 2.64), (5.63, 6.46), (14.47, 15.0), (15.24, 16.06)], 900, 9000, 15, .01, .03)),
    ('snort', .20, lambda: cut('400702', [(6.18, 6.66), (17.74, 18.18)], 220, 9000, 15)),
    ('bugle', .20, lambda: cut('263487', [(.45, 3.1)], 650, 5200, 30, .06, .35)),
    ('mew', .14, lambda: [mew(1), mew(.94)])]
if __name__ == '__main__':
    spots = {}; line = [np.zeros(N(.1))]; at = .1
    for name, k, make in LIST:
        spots[name] = []
        for x in make(): x = tail(loud(x, k)); spots[name].append([round(at, 4), round(len(x) / SR, 4)]); line += [x, np.zeros(N(.06))]; at = round((at + len(x) / SR + .06) * SR) / SR
    one = np.concatenate(line).astype('f4'); M.pack(one, 1, 'wild', '72k'); json.dump(dict(spots=spots), open(OUT + 'wild.json', 'w'), separators=(',', ':')); np.save(M.ROOT + '/assets/work/wild.npy', one); print(round(len(one) / SR, 1), 's', os.path.getsize(OUT + 'wild.bin') // 1024, 'KB')
