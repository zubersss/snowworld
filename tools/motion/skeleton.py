"""Writes the magus's bones (places and parents, all turned the same way at rest) for the motion tools and the game.
Run: python tools/motion/skeleton.py   (numpy)"""
import sys, os, json, numpy as np
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, R + '/tools/blender')
import human
TALL = 1.86
def magus():
    """The finished body in metres, feet on the ground, and its bones: name -> (head, tail, parent)."""
    V, VT, F, FT, G = human.base(); V = human.shape(V, .70, 'averagemuscle', 'averageweight', .30, human.FACE); g = V[:13380, 1].min(); k = TALL / (V[:13380, 1].max() - g); B = human.skeleton(V, F, G); fit = lambda p: (np.asarray(p) - [0, g, 0]) * k; return fit(V), VT, F, FT, G, {n: (fit(a), fit(b), p) for n, (a, b, p) in B.items()}
ORDER = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [n + s for s in ('_l', '_r') for n in ('clavicle', 'upperarm', 'lowerarm', 'hand')] + [n + s for s in ('_l', '_r') for n in ('thigh', 'calf', 'foot', 'ball')] + [f'{f}_0{i}{s}' for s in ('_l', '_r') for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]
if __name__ == '__main__':
    V, *_, B = magus(); bones = [dict(name=n, parent=ORDER.index(B[n][2]) if B[n][2] in ORDER else -1, at=np.round(B[n][0], 5).tolist(), end=np.round(B[n][1], 5).tolist()) for n in ORDER]; os.makedirs(R + '/assets/work/magus', exist_ok=True); json.dump(dict(tall=TALL, bones=bones), open(R + '/assets/work/magus/skeleton.json', 'w')); print(len(bones), [(b['name'], b['parent'], np.round(b['at'], 2).tolist()) for b in bones[:22]])
