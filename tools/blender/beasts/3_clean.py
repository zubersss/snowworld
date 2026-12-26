import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,bmesh,numpy as np,sys,math
from scipy.spatial import cKDTree
from scipy.optimize import minimize

q=np.load(S+'t2.npz');P,F=q['P'],q['F']
def comp(P,F,least=400):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    E=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]]; nc,l=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(P),)*2)); c=np.bincount(l,minlength=nc); f=c[l[F[:,0]]]>=least; F=F[f]; u,i=np.unique(F,return_inverse=True); return P[u],i.reshape(-1,3),l[u]
# the stand and the plant go
bl=np.array([(-.3,2.26),(-.1,2.35),(0,2.42),(.1,2.50),(.2,2.575),(.3,2.645),(.42,2.735),(.5,2.80),(.6,2.89),(.7,2.975),(.8,3.075),(.95,3.2)]); under=lambda P,o=0: (P[:,1]<np.interp(P[:,2],bl[:,0],bl[:,1])+o)
bad=(under(P)&(P[:,2]>-.02)&(P[:,2]<1.16))|(P[:,1]<.66)
keep=~bad[F].any(1); P,F,l=comp(P,F[keep],3000); print('left',len(P),len(F),np.unique(l,return_counts=True))
def new(P,F,name='m'): m=bpy.data.meshes.new(name); m.from_pydata(P.tolist(),[],F.tolist()); m.update(); o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); return o
def get(o): m=o.data; m.calc_loop_triangles(); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); t=np.empty(len(m.loop_triangles)*3,'i4'); m.loop_triangles.foreach_get('vertices',t); return v.reshape(-1,3),t.reshape(-1,3)
bpy.ops.wm.read_factory_settings(use_empty=True)
def smooth(P,F,w,n,l=.5):
    from scipy.sparse import coo_matrix,diags; E=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]]; E=np.r_[E,E[:,::-1]]; A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(P),)*2).tocsr(); A.data[:]=1; D=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1)); A=D@A
    for i in range(n): P=P+(A@P-P)*(w*l)[:,None]
    return P
# the head is brought round to look ahead: the neck turns with it, more the higher
ramp=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def twist(P,a,cx,cz,lo=4.05,hi=4.62): t=ramp(lo,hi,P[:,1])*a; c,s=np.cos(t),np.sin(t); x,z=P[:,0]-cx*ramp(lo,hi,P[:,1]),P[:,2]-cz; return np.c_[x*c+z*s,P[:,1],-x*s+z*c+cz]
R=np.abs(P[:,1]-4.45)<.05; cx,cz=P[R,0].mean(),P[R,2].mean(); print('neck axis',cx,cz,P[R].min(0),P[R].max(0))
def cost(p):
    Q=twist(P[hd],p[0],p[1],cz); return np.minimum(cKDTree(Q).query(Q*[-1,1,1])[0],.05).mean()
hd=np.flatnonzero((P[:,1]>4.62)&(P[:,1]<5.02)); hd=hd[::4]
best=min((minimize(cost,[math.radians(a),cx],method='Nelder-Mead') for a in (-60,-50,50,60)),key=lambda r:r.fun); print('head',math.degrees(best.x[0]),best.x[1],best.fun)
P=twist(P,best.x[0],best.x[1],cz)
if P[P[:,1]>4.6][:,2].max()-cz<cz-P[(P[:,1]>4.6)&(P[:,1]<5)][:,2].min(): print('faces back?')
np.savez(S+'t3.npz',P=P,F=F)
