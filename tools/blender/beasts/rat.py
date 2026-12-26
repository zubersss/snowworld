import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,numpy as np,glob
bpy.ops.wm.read_factory_settings(use_empty=True); f=glob.glob(ROOT+'assets/raw/models/street_rat/*.gltf')+glob.glob(ROOT+'assets/raw/beasts/rat/*.gltf'); print(f); bpy.ops.import_scene.gltf(filepath=f[0])
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    m=o.data; m.calc_loop_triangles(); v=np.array([(o.matrix_world@q.co)[:] for q in m.vertices]); print(o.name,len(v),len(m.loop_triangles),v.min(0),v.max(0),[x.name for x in m.materials]); t=np.array([q.vertices[:] for q in m.loop_triangles]); l=np.array([q.loops[:] for q in m.loop_triangles]); uv=np.empty(len(m.loops)*2); m.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); np.savez(S+'rat0.npz',P=np.c_[v[:,0],v[:,2],-v[:,1]],F=t,uv=uv[l])
# its skin: the scan's own pictures at half their size
from PIL import Image
for k,n in (('diff','a'),('nor_gl','n')): I=Image.open(glob.glob(os.path.dirname(f[0])+'/textures/street_rat_'+k+'_2k.jpg')[0]).convert('RGB').resize((1024,1024),Image.LANCZOS); (I.convert('RGBA') if n=='a' else I).save(ROOT+'assets/work/beasts/sheet9_'+n+'.png')
