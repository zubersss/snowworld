import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,bmesh,numpy as np,json,math,sys
from scipy.sparse import coo_matrix,diags; from scipy.sparse.csgraph import dijkstra,connected_components
q=np.load(S+'deer1.npz'); P,F=q['P'].copy(),q['F']; K=.47; G=P[:,1].min(); Jn=json.load(open(S+'joints0.json'))
rmp=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# the belly hangs a little lower in winter
P[:,1]-=.13*rmp(1.55,1.95,P[:,2])*rmp(2.85,2.45,P[:,2])*rmp(2.25,1.75,P[:,1])*rmp(1.4,1.6,P[:,1])*rmp(.42,.25,abs(P[:,0]))
ZM=1.95; P=(P-[0,G,ZM])*K; J={k:[((np.array(Jn[a][k])-[0,G,ZM])*K).tolist() for a in ('at','tip')] for k in Jn['at']}; json.dump(J,open(S+'joints.json','w'))
bpy.ops.wm.read_factory_settings(use_empty=True)
def new(P,F,name='m'): m=bpy.data.meshes.new(name); m.from_pydata(P.tolist(),[],F.tolist()); m.update(); o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); return o
def get(o): m=o.data; m.calc_loop_triangles(); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); t=np.empty(len(m.loop_triangles)*3,'i4'); m.loop_triangles.foreach_get('vertices',t); return v.reshape(-1,3),t.reshape(-1,3)
o=new(P,F); b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(0,0,0),plane_no=(-1,0,0),clear_outer=True,dist=1e-5); 
for v in b.verts:
    if abs(v.co.x)<1e-4: v.co.x=0
b.to_mesh(o.data); b.free(); Hi=get(o); np.savez(S+'half_hi.npz',P=Hi[0],F=Hi[1]); print('half hi',len(Hi[1]))
# fewer triangles where it is round and plain, more in the face and the feet
m=o.modifiers.new('d','DECIMATE'); m.ratio=5200/len(Hi[1]); bpy.ops.object.modifier_apply(modifier='d'); P,F=get(o); P[np.abs(P[:,0])<1e-4,0]=0; print('lod0 half',len(P),len(F))
# --- which piece of the hide each face belongs to
N=np.zeros_like(P); f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); [N.__setitem__((slice(None),c),N[:,c]+np.bincount(F[:,k],f[:,c],len(P))) for k in range(3) for c in range(3)]; fn=f/np.linalg.norm(f,axis=1,keepdims=True); N/=np.linalg.norm(N,axis=1,keepdims=True); C=P[F].mean(1)
ear=np.array(J['ear_l'][0]),np.array(J['ear_l'][1]); y1=lambda v:(v-G)*K
part=np.zeros(len(F),int); knee=J['shin_l'][0][1]+.05; hock=J['hock_l'][0][1]+.09
part[(C[:,1]<knee)&(C[:,2]>.1)]=1; part[(C[:,1]<hock)&(C[:,2]<.1)]=2
an=(C[:,1]>1.665+.16*np.clip((.68-C[:,2])/.1,0,1)*0)&(C[:,2]<.735)&(C[:,0]>.03); part[(C[:,1]>1.70)|((C[:,1]>1.675)&(C[:,2]<.70)&(C[:,0]>.045)&(C[:,2]>.6))]=3
part[(C[:,0]>.125)&(C[:,1]>1.5)&(C[:,1]<1.68)&(part!=3)]=4
sub=part*10; sub[part==3]+=(fn[part==3]@np.array([1,0,0])<0); er=part==4; sub[er]+=(fn[er]@np.array([0,.25,.97])<0)
# scraps of fewer than thirty faces belong to their neighbours
def pieces(sub):
    e={}; r=[]; c=[]
    for i,t in enumerate(F):
        for a,b_ in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])):
            k=(min(a,b_),max(a,b_)); j=e.get(k)
            if j is None: e[k]=i
            else: r.append(i); c.append(j)
    r=np.array(r); c=np.array(c); k=sub[r]==sub[c]; n,l=connected_components(coo_matrix((np.ones(k.sum()),(r[k],c[k])),shape=(len(F),)*2),directed=False); return n,l,r,c
for _ in range(6):
    n,l,r,c=pieces(sub); size=np.bincount(l); small=[i for i in range(n) if size[i]<30]
    if not small: break
    for i in small:
        x=np.r_[sub[c[(l[r]==i)&(l[c]!=i)]],sub[r[(l[c]==i)&(l[r]!=i)]]]
        if len(x): sub[l==i]=np.bincount(x).argmax()
print('pieces',n); np.savez(S+'lod0.npz',P=P,F=F,sub=sub)
Ed={}; 
for i,t in enumerate(F):
    for a,b_ in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])): Ed.setdefault((min(a,b_),max(a,b_)),[]).append(i)
seams={e for e,l in Ed.items() if len(l)==2 and sub[l[0]]!=sub[l[1]]}
# the cuts down the inside of the legs, and from the leg up to the middle of the belly
E=np.array(list(Ed)); L=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1); inn=np.clip(1+(N[E].mean(1)[:,0]),0,2); cost=L*(.15+inn**2*4)
def path(src,dst,ok):
    k=ok[E].all(1); G_=coo_matrix((cost[k],(E[k,0],E[k,1])),shape=(len(P),)*2).tocsr(); d,p=dijkstra(G_,directed=False,indices=src,return_predecessors=True); e=dst[np.argmin(d[dst])]; out=[]
    while e!=src and e>=0: a=p[e]; out.append((min(a,e),max(a,e))); e=a
    return out
for z0,z1 in ((.1,.9),(-.9,.1)):
    leg=(P[:,2]>z0)&(P[:,2]<z1)&(P[:,1]<1.02); foot=np.flatnonzero(leg&(P[:,1]<.02)); src=foot[np.argmin(P[foot,0])]; mid=np.flatnonzero((P[:,0]==0)&(P[:,1]<1.02)&(P[:,2]>z0)&(P[:,2]<z1)); r=path(src,mid,P[:,1]<1.1); seams|=set(r); print('cut',len(r))
m=o.data; m.edges.foreach_set('use_seam',[(min(e.vertices),max(e.vertices)) in seams for e in m.edges]); 
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.004); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.006,rotate=True); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.wm.save_as_mainfile(filepath=S+'lod0.blend')
uv=np.empty(len(m.loops)*2); m.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); lv=np.empty(len(m.loops),'i4'); m.loops.foreach_get('vertex_index',lv); T=uv.reshape(-1,3,2); a2=np.abs((lambda a,b:a[:,0]*b[:,1]-a[:,1]*b[:,0])(T[:,1]-T[:,0],T[:,2]-T[:,0]))/2+1e-12; a3=np.linalg.norm(f,axis=1)/2; print('filled',a2.sum(),'texel mm',1000/1024*np.sqrt(a3.sum()/a2.sum()),'stretch',np.percentile(np.sqrt(a3/a2)*1000/1024,[2,20,50,80,98]).round(2)); np.savez(S+'uv0.npz',P=P,F=lv.reshape(-1,3),uv=T,sub=sub)
