import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,bmesh,numpy as np,math,sys

q=np.load(S+'t3.npz');P,F=q['P'].copy(),q['F']; P[:,0]*=-1; F=F[:,::-1]      # the better side becomes the left one (x > 0)
bpy.ops.wm.read_factory_settings(use_empty=True)
def new(P,F,name='m'): m=bpy.data.meshes.new(name); m.from_pydata(P.tolist(),[],F.tolist()); m.update(); o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); return o
def get(o): m=o.data; m.calc_loop_triangles(); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); t=np.empty(len(m.loop_triangles)*3,'i4'); m.loop_triangles.foreach_get('vertices',t); return v.reshape(-1,3),t.reshape(-1,3)
def edit(o,f): b=bmesh.new(); b.from_mesh(o.data); r=f(b); b.to_mesh(o.data); b.free(); o.data.update(); return r
def fill(b): b.edges.ensure_lookup_table(); e=[x for x in b.edges if x.is_boundary]; r=bmesh.ops.holes_fill(b,edges=e,sides=0); bmesh.ops.triangulate(b,faces=r['faces'])
def cut(co,no,cap=True): return lambda b:(bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=co,plane_no=no,clear_outer=True),cap and fill(b))
o=new(P,F); edit(o,fill); edit(o,cut((-.004,0,0),(-1,0,0))); H,HF=get(o)
# the hoof of the fore leg, once more, for the hind one: the fore cannon from here down, turned and moved onto the cut
c0=np.array([.255,3.06,1.285]); ax=np.array([.265,3.10,1.283])-np.array([.243,2.92,1.268]); ax/=np.linalg.norm(ax)
f=new(H,HF,'hoof'); edit(f,cut(tuple(c0),tuple(ax))); hp,hf=get(f); keep=(hp[hf].mean(1)[:,2]>1.1); hf=hf[keep]; u,i=np.unique(hf,return_inverse=True); hp,hf=hp[u],i.reshape(-1,3); print('hoof',len(hp),hp.min(0),hp.max(0))
z=H[(abs(H[:,1]-.70)<.02)&(H[:,2]<-.4)]; c1=z.mean(0); a1=np.array([.327,1.16,-1.125])-np.array([.277,.68,-.965]); a1/=np.linalg.norm(a1); s=1.12
def frame(a): x=np.array([1.,0,0]); x-=a*(x@a); x/=np.linalg.norm(x); return np.stack([x,a,np.cross(x,a)])
hp=(hp-c0)@frame(ax).T@frame(a1)*s+c1+a1*.03; full=np.r_[H,hp]; FF=np.r_[HF,hf+len(H)]; M=full*[-1,1,1]; allP=np.r_[full,M]; allF=np.r_[FF,FF[:,::-1]+len(full)]
for x in list(bpy.data.objects): bpy.data.objects.remove(x)
o=new(allP,allF); m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.0125; m.adaptivity=0; bpy.ops.object.modifier_apply(modifier='r'); print(len(o.data.vertices))
P,F=get(o); from scipy.sparse import coo_matrix,diags; from scipy.sparse.csgraph import connected_components
E=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]]; nc,l=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(P),)*2)); c=np.bincount(l); print('parts',np.sort(c)[::-1][:6]); F=F[l[F[:,0]]==c.argmax()]; u,i=np.unique(F,return_inverse=True); P,F=P[u],i.reshape(-1,3)
# the belly where the plant was: rounded, then smoothed with its surroundings; the seam of the collar likewise
E=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]]; E=np.r_[E,E[:,::-1]]; A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(P),)*2).tocsr(); A.data[:]=1; A=diags(1/np.asarray(A.sum(1)).ravel())@A
rmp=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
bl=np.array([(-.5,2.1),(-.3,2.26),(-.1,2.35),(0,2.42),(.1,2.50),(.2,2.575),(.3,2.645),(.42,2.735),(.5,2.80),(.6,2.89),(.7,2.975),(.8,3.075),(.95,3.2)]); d=P[:,1]-np.interp(P[:,2],bl[:,0],bl[:,1]); near=rmp(.16,.03,d)*rmp(.36,.20,abs(P[:,0]))*rmp(-.12,.02,P[:,2])*rmp(.95,.8,P[:,2]); P[:,1]-=near*.045*np.clip(1-(P[:,0]/.24)**2,0,1); P[:,2]+=near*.045*np.clip(1-(P[:,0]/.24)**2,0,1)
def smooth(P,w,n): 
    for _ in range(n): P=P+(A@P-P)*(w*.5)[:,None]
    return P
P=smooth(P,np.clip(near*1.5,0,1),160); neck=rmp(4.28,4.36,P[:,1])*rmp(4.58,4.48,P[:,1]); P=smooth(P,neck,60); mid=rmp(.05,.0,abs(P[:,0]))*rmp(4.65,4.5,P[:,1]); P=smooth(P,mid,25); P=smooth(P,np.full(len(P),.35)*(P[:,1]<4.5),6)
for x in list(bpy.data.objects): bpy.data.objects.remove(x)
o=new(P,F); m=o.modifiers.new('d','DECIMATE'); m.ratio=70000/len(F); m.use_symmetry=True; m.symmetry_axis='X'; bpy.ops.object.modifier_apply(modifier='d'); P,F=get(o); print('whole',len(P),len(F)); np.savez(S+'whole.npz',P=P,F=F)
