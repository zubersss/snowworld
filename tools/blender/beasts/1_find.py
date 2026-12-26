# load the scan, find its plane of symmetry, turn it: x left, y up, z ahead
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,numpy as np,sys
from scipy.spatial import cKDTree
from scipy.optimize import minimize
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=ROOT+'assets/raw/beasts/stag.glb')
V=[];F=[];n=0
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    m=o.data; v=np.array([(o.matrix_world@q.co)[:] for q in m.vertices]); m.calc_loop_triangles(); t=np.array([q.vertices[:] for q in m.loop_triangles]); V.append(v);F.append(t+n);n+=len(v)
V=np.concatenate(V);F=np.concatenate(F)
# weld
K=np.round(V*2e4).astype(np.int64); _,i,j=np.unique(K,axis=0,return_index=True,return_inverse=True); V=V[i];F=j.ravel()[F]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]; print(len(V),len(F))
V=np.c_[V[:,0],V[:,2],V[:,1]] # x, up, ahead (left handed swap handled below)
F=F[:,::-1]
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
E=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]]; nc,lab=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(V),)*2)); c=np.bincount(lab); print(nc,np.sort(c)[::-1][:12])
np.savez(S+'raw.npz',V=V,F=F,lab=lab)
