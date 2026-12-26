import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,numpy as np,json
q=np.load(S+'stand.npz'); P,F,W=q['P'].copy(),q['F'],q['W']
bpy.ops.wm.read_factory_settings(use_empty=True)
def new(P,F,name='m'): m=bpy.data.meshes.new(name); m.from_pydata(P.tolist(),[],F.tolist()); m.update(); o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); return o
def get(o): m=o.data; m.calc_loop_triangles(); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); t=np.empty(len(m.loop_triangles)*3,'i4'); m.loop_triangles.foreach_get('vertices',t); return v.reshape(-1,3),t.reshape(-1,3)
# the soles: pressed flat on the ground, and a little broader where they stand
lo=P[:,1].min(); hoof=P[:,1]<lo+.45; front=P[:,2]>2; 
for m in (hoof&front,hoof&~front):
    g=P[m,1].min()+.055; y=P[m,1]; k=np.clip((g+.10-y)/.10,0,1); P[m,1]=np.where(y<g,g+(y-g)*.04,y); 
    d=g-(lo+.055); P[m,1]-=d*np.clip((g+.35-y)/.35,0,1)**.5 if abs(d)<.2 else 0; print('sole',g,d)
o=new(P,F); m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.0105; bpy.ops.object.modifier_apply(modifier='r'); P,F=get(o)
from scipy.sparse import coo_matrix,diags; E=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]]; E=np.r_[E,E[:,::-1]]; A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(P),)*2).tocsr(); A.data[:]=1; A=diags(1/np.asarray(A.sum(1)).ravel())@A
rmp=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); g=P[:,1].min()
w=np.clip(.30*rmp(3.3,2.9,P[:,1])*rmp(g+.02,g+.25,P[:,1])+1.*np.exp(-((P[:,1]-(g+.35))/.10)**2)*(P[:,2]<1.6)+.9*rmp(.25,.0,abs(P[:,2]-2.85))*rmp(.35,.1,abs(P[:,1]-1.8))+.8*np.exp(-((P[:,2]-1.72)/.2)**2-((P[:,1]-1.85)/.15)**2),0,1)
for i in range(70): P=P+(A@P-P)*(w*.5)[:,None]
print(len(P),len(F),P.min(0),P.max(0),(np.abs(P[:,1]-P[:,1].min())<.02).sum()); np.savez(S+'deer1.npz',P=P,F=F)
