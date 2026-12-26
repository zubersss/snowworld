"""Movements played as whole clips: everything the dead do, and what is done to the magus. Walks and idles are closed into loops; rises, falls and blows are kept as they were.
Run: python tools/motion/acts.py dead | magus       (numpy; writes public/assets/dead/motion.* or public/assets/magus/acts.*)
Source: CMU Graphics Lab motion capture database (free for all uses, credit asked)."""
import sys, os, json, numpy as np
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WHO = sys.argv[1] if len(sys.argv) > 1 else 'dead'
if WHO == 'dead': os.environ['SKELETON'] = R + '/assets/work/dead/walker_skeleton.json'
sys.path.insert(0, R + '/tools/motion'); import build as B
from build import *
# name: clip, from s, to s, kind (loop: closed walk or idle; act: once), least length of a loop in s
DEAD = dict(
    shamble=('120_22', 2.3, 9.2, 'loop', 1.8), drag=('91_25', 15.8, 25., 'loop', 2.2), creep=('77_34', 2.9, 6.6, 'loop', 1.1), reach=('104_41', 3., 11., 'loop', 2.), stumble=('104_13', .7, 4.5, 'loop', 1.1), crawl=('133_01', 4.6, 7.9, 'loop', 1.), run=('35_17', 0., 9., 'loop', .55), sprint=('09_01', 0., 9., 'loop', .45),
    slump=('120_22', 0., 1.9, 'loop', 1.2), sway=('137_15', 0., 10., 'loop', 5.), loom=('30_15', 8.5, 14.6, 'loop', 3.), prowl=('54_02', 2.6, 5.4, 'loop', 1.3), haunt=('55_17', .3, 9.5, 'loop', 5.), drift=('54_10', 10., 22., 'loop', 6.),
    rise=('140_01', .9, 5.), rise2=('139_17', 1., 5.2), rise_back=('140_08', 1., 5.5), claw_r=('80_49', 8.85, 10.5), claw_l=('80_49', 11.7, 13.3), slam=('54_02', 12.8, 14.5), dive=('128_10', .0, .72), fall_face=('90_16', 3.5, 4.8), fall_back=('90_18', .45, 1.9), dig=('139_06', 4., 6.4, 'loop', 1.4), haul=('81_08', 4.1, 11.3, 'loop', 1.8), howl=('120_02', 5.1, 6.35), lash=('55_17', 14., 19.5), stagger=('105_59', .45, 1.9), topple=('22_12', 0., 1.3))
MAGUS = dict(stagger=('105_59', .45, 1.9), fall_back=('90_18', .45, 1.9), fall_face=('90_16', 3.5, 4.8), rise_back=('140_08', 1., 5.5), rise=('140_02', 1.3, 5.3), held=('19_03', 1.1, 4.7, 'loop', 1.6), struggle=('111_07', 2.6, 7.4, 'loop', 1.6), lie=('111_07', 5., 5.9, 'loop', .5), swim=('125_01', 11.5, 23., 'loop', 1.2))
def key(c):
    """what a frame looks like: joints about the root, and how they move"""
    P = local(c); v = np.gradient(P, axis=0) * FPS; return np.concatenate([P.reshape(len(P), -1), v.reshape(len(P), -1) * .12, np.gradient(c['root'], axis=0) * FPS * .3], 1)
def local(c):
    W = np.zeros((len(c['L']), NB, 4))
    for i in range(NB): W[:, i] = c['L'][:, i] if i == 0 else mul(W[:, PAR[i]], c['L'][:, i])
    return fk(W, c['hip'])
def slerp(a, b, k): b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return unit(a * (1 - k) + b * k)
def loop(c, least):
    f = key(c); n = len(f); m = int(least * FPS); best = (1e9, 0, n - 1)
    for i in range(0, n - m):
        d = np.sqrt(((f[i + m:] - f[i]) ** 2).mean(1)) ; j = int(np.argmin(d)); best = min(best, (float(d[j]), i, i + m + j))
    e, i, j = best; w = min(8, i, (j - i) // 3)                                              # the last frames lead over into what came before the first
    q = {k: v[i:j].copy() for k, v in c.items()}
    for t in range(w):
        k = (t + 1) / (w + 1); k = k * k * (3 - 2 * k); a = j - w + t; b = i - w + t; q['L'][j - i - w + t] = slerp(c['L'][a], c['L'][b], k); q['hip'][j - i - w + t] = c['hip'][a] * (1 - k) + c['hip'][b] * k
    return q, e, (i, j)
def still(c):
    """An act keeps one facing (his own when he stands, at the start or the end), and a calm path."""
    W, hip = c['W'], c['hip']; n = len(W); up = hip[:, 1]; k = slice(max(0, n - 6), n) if up[-6:].mean() > up[:6].mean() else slice(0, 6); f = rot(W[k, 0], np.broadcast_to([0, 0, 1.], hip[k].shape)).mean(0); yaw = np.full(n, np.arctan2(f[0], f[2])); q = yaw_q(-yaw); root = smooth_on(hip[:, [0, 2]], min(25, n // 2 * 2 - 1)); L = np.zeros_like(W)
    for i in range(NB): L[:, i] = mul(q, W[:, i]) if i == 0 else mul(conj(W[:, PAR[i]]), W[:, i])
    return dict(L=L, hip=rot(q, np.stack([hip[:, 0] - root[:, 0], hip[:, 1], hip[:, 2] - root[:, 1]], 1)), root=root, yaw=yaw, contact=c['contact'])
if __name__ == '__main__':
    rows, parts = [], {k: [] for k in ('L', 'hip', 'path', 'contact')}; at = 0
    for name, (f, a, b, *how) in (DEAD if WHO == 'dead' else MAGUS).items():
        r = retarget(find(f)); T = len(r['W']); i, j = int(a * FPS), min(int(b * FPS), T); note = ''
        if how: c = split(r, True); c = {k: v[i:j] for k, v in c.items()}; c, e, w = loop(c, how[1]); note = f'loop error {e:.3f}'
        else: c = still({k: (v[i:j] if hasattr(v, '__len__') else v) for k, v in r.items()})
        n = len(c['L']); y = c['yaw']; d = np.diff(c['root'], axis=0, append=c['root'][-1:] * 2 - c['root'][-2:-1]); fwd = np.sin(y) * d[:, 0] + np.cos(y) * d[:, 1]; side = np.cos(y) * d[:, 0] - np.sin(y) * d[:, 1]      # steps ahead and to the left, in his own direction
        speed = float(np.hypot(*(c['root'][-1] - c['root'][0])) / (n - 1) * FPS) if how else 0; pace = float(np.hypot(d[:, 0], d[:, 1]).sum() / n * FPS); rows.append([name, at, n, 1 if how else 0, round(pace, 3)]); at += n; print(f'{name:10} {n / FPS:5.2f} s  pace {pace:.2f} m/s (straight {speed:.2f})  hips {c["hip"][:, 1].min():.2f}..{c["hip"][:, 1].max():.2f}', note)
        parts['L'].append(c['L']); parts['hip'].append(c['hip']); parts['path'].append(np.stack([side, fwd], 1)); parts['contact'].append(c['contact'])
    q = np.concatenate(parts['L']); q = unit(q); q = q * np.where(q[..., 3:] < 0, -1, 1); blob = bytearray(); info = {}
    for name, a in (('turns', np.round(q[..., :3] * 32767).astype('i2')), ('hip', np.round(np.concatenate(parts['hip']) * 16384).astype('i2')), ('path', np.concatenate(parts['path']).astype('f4')), ('contact', (np.concatenate(parts['contact']) @ [1, 2]).astype('u1'))):
        blob.extend(b'\0' * (-len(blob) % 4)); info[name] = [len(blob), a.size, a.dtype.name]; blob.extend(np.ascontiguousarray(a).tobytes())
    d = R + ('/public/assets/dead/motion' if WHO == 'dead' else '/public/assets/magus/acts'); os.makedirs(os.path.dirname(d), exist_ok=True); open(d + '.bin', 'wb').write(blob); json.dump(dict(fps=FPS, frames=at, bones=NB, clips=rows, parts=info), open(d + '.json', 'w'), separators=(',', ':')); print(len(blob) >> 10, 'KB', at, 'frames')
    if WHO == 'dead':                                                                         # how they mostly stand: the clothes are draped on this
        for k, n in (('walker', 0), ('husk', 0), ('wraith', [r[0] for r in rows].index('haunt'))): a = rows[n]; m = q[a[1]:a[1] + a[2]]; e = np.array([np.linalg.eigh(m[:, i].T @ m[:, i])[1][:, -1] for i in range(NB)]); e *= np.where(e[:, 3:] < 0, -1, 1); np.savez(R + f'/assets/work/dead/{k}_stand.npz', L=e, hip=np.concatenate(parts['hip'])[a[1]:a[1] + a[2]].mean(0))
