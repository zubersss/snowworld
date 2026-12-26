"""The magus's sword for the game: the scanned estoc of Poly Haven (`antique_estoc`, CC0), its colour, metal and roughness laid into its points.
python tools/blade.py FOLDER_WITH_THE_GLTF OUT.bin   (numpy, PIL). Written: number of points, number of indices, then per point 3 floats, 4 bytes normal and metal, 4 bytes colour and roughness; then the indices."""
import json, struct, sys
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1:3]
g = json.load(open(f'{src}/m.gltf')); raw = open(f'{src}/antique_estoc.bin', 'rb').read()
def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[a['type']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(raw, t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
p = g['meshes'][0]['primitives'][0]; P, N, T, I = read(p['attributes']['POSITION']), read(p['attributes']['NORMAL']), read(p['attributes']['TEXCOORD_0']), read(p['indices']).ravel()
def at(name):
    im = np.asarray(Image.open(f'{src}/textures/antique_estoc_{name}_1k.jpg').convert('RGB').filter(ImageFilter.BoxBlur(1))) / 255.; h, w = im.shape[:2]
    return im[np.clip((T[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((T[:, 0] % 1 * w).astype(int), 0, w - 1)]
C, R = at('diff'), at('arm'); col = C * (.35 + .65 * R[:, :1]); print(len(P), 'points', len(I) // 3, 'triangles; along', P.min(0), P.max(0))
b = struct.pack('<II', len(P), len(I)); m = np.zeros(len(P), [('p', '<f4', 3), ('n', 'i1', 4), ('c', 'u1', 4)]); m['p'] = P; m['n'][:, :3] = np.round(N * 127); m['n'][:, 3] = np.round(R[:, 2] * 127); m['c'][:, :3] = np.round(col * 255); m['c'][:, 3] = np.round(R[:, 1] * 255)
open(out, 'wb').write(b + m.tobytes() + I.astype('<u2').tobytes())
