"""Reads a motion-capture skeleton file: joint names, parents, rest offsets, and every joint's turn and the hips' path over time."""
import json, numpy as np
def quat_slerp_resample(t, q, T):
    i = np.clip(np.searchsorted(t, T, 'right') - 1, 0, len(t) - 2); f = np.clip((T - t[i]) / np.maximum(t[i + 1] - t[i], 1e-9), 0, 1)[:, None]; a, b = q[i], q[i + 1]; b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b); r = a * (1 - f) + b * f; return r / np.linalg.norm(r, axis=1, keepdims=True)
def load(path, fps=30):
    raw = open(path, 'rb').read(); n = int.from_bytes(raw[12:16], 'little'); g = json.loads(raw[20:20 + n]); b = raw[28 + n:]
    def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); return np.frombuffer(b, '<f4', a['count'] * c, o).reshape(-1, c).astype('f8')
    N = g['nodes']; names = [x.get('name') for x in N]; par = [-1] * len(N)
    for i, x in enumerate(N):
        for c in x.get('children') or []: par[c] = i
    off = np.array([x.get('translation', [0, 0, 0]) for x in N], 'f8'); a = g['animations'][0]; end = max(acc(s['input'])[-1, 0] for s in a['samplers']); T = np.arange(0, end, 1 / fps); Q = np.tile([0, 0, 0, 1.], (len(T), len(N), 1)); P = np.tile(off[0], (len(T), 1))
    for c in a['channels']:
        s = a['samplers'][c['sampler']]; t, v = acc(s['input'])[:, 0], acc(s['output']); k = c['target']['node']
        if c['target']['path'] == 'rotation': Q[:, k] = quat_slerp_resample(t, v, T)
        elif c['target']['path'] == 'translation' and par[k] < 0: P = np.stack([np.interp(T, t, v[:, j]) for j in range(3)], 1)
    return dict(names=names, parents=par, offsets=off, Q=Q, P=P, fps=fps)
def mul(a, b): ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0); return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def rot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)
def world(m):
    """Every joint's turn and place in the room, for all frames."""
    n = len(m['names']); G = np.zeros_like(m['Q']); X = np.zeros((*m['Q'].shape[:2], 3))
    for j in range(n):
        p = m['parents'][j]
        if p < 0: G[:, j] = m['Q'][:, j]; X[:, j] = m['P']
        else: G[:, j] = mul(G[:, p], m['Q'][:, j]); X[:, j] = X[:, p] + rot(G[:, p], np.broadcast_to(m['offsets'][j], X[:, p].shape))
    return G, X
