# stag, hind and rat as the game takes them: python game.py  (Blender's own python)
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,bmesh,numpy as np,json,sys,math
import mathutils
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
sys.path.insert(0,ROOT+'tools/blender'); 
OUT=ROOT+'assets/work/beasts/'
src=open(ROOT+'tools/blender/birds.py').read(); unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
a=src.index('def shade('); b=src.index('def weights('); exec(src[a:b])
BONES=['hips','chest','neck1','neck2','head','ear_l','ear_r','arm_l','fore_l','shin_l','toe_l','arm_r','fore_r','shin_r','toe_r','thigh_l','calf_l','hock_l','htoe_l','thigh_r','calf_r','hock_r','htoe_r','tail1','tail2','tail3']; IX={n:i for i,n in enumerate(BONES)}
mm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); J=json.load(open(S+'joints.json')); EYE=np.array([.0985,(3.588-.2174)*.47,(3.612-1.95)*.47])
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
def normals(P,F): N=np.zeros_like(P); f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); [N.__setitem__((slice(None),c),N[:,c]+np.bincount(F[:,k],f[:,c],len(P))) for k in range(3) for c in range(3)]; return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def new(P,F,uv): m=bpy.data.meshes.new('m'); m.from_pydata(P.tolist(),[],F.tolist()); m.update(); o=bpy.data.objects.new('m',m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); l=m.uv_layers.new(name='uv'); l.data.foreach_set('uv',uv.reshape(-1).astype('f4')); return o
def get(o): m=o.data; m.calc_loop_triangles(); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); n=len(m.loop_triangles); t=np.empty(n*3,'i4'); m.loop_triangles.foreach_get('vertices',t); l=np.empty(n*3,'i4'); m.loop_triangles.foreach_get('loops',l); uv=np.empty(len(m.loops)*2); m.uv_layers.active.data.foreach_get('uv',uv); return v.reshape(-1,3),t.reshape(-1,3),uv.reshape(-1,2)[l].reshape(-1,3,2)
def fewer(P,F,uv,n,flat=False):
    if len(F)<=n: return P,F,uv
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    o=new(P,F,uv); m=o.modifiers.new('d','DECIMATE'); m.ratio=n/len(F); bpy.ops.object.modifier_apply(modifier='d'); P,F,uv=get(o)
    if flat: e={}; [e.__setitem__(k,e.get(k,0)+1) for t in F for k in (tuple(sorted((t[0],t[1]))),tuple(sorted((t[1],t[2]))),tuple(sorted((t[2],t[0]))))]; b=np.unique([k for k,c in e.items() if c==1]); b=b[P[b,0]<.03]; P[b,0]=0
    return P,F,uv
def heat(P,F,bones): # Blender's own bone heat; coordinates swelled tenfold, it fails on small things
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    k=10/np.ptp(P,0).max(); c=lambda p:(p[0]*k,-p[2]*k,p[1]*k); u,inv=np.unique(np.round(P*1e6).astype(np.int64),axis=0,return_inverse=True); inv=inv.ravel(); Q=np.zeros((len(u),3)); Q[inv]=P; T=inv[F]; T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]
    m=bpy.data.meshes.new('m'); m.from_pydata([c(p) for p in Q],[],T.tolist()); o=bpy.data.objects.new('m',m); bpy.context.collection.objects.link(o); a=bpy.data.armatures.new('a'); A=bpy.data.objects.new('a',a); bpy.context.collection.objects.link(A); bpy.context.view_layer.objects.active=A; bpy.ops.object.mode_set(mode='EDIT')
    for n,(h,t) in bones.items(): b=a.edit_bones.new(n); b.head=c(h); b.tail=c(t)
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); A.select_set(True); bpy.context.view_layer.objects.active=A; bpy.ops.object.parent_set(type='ARMATURE_AUTO'); W=np.zeros((len(Q),len(BONES))); g={v.index:IX[v.name] for v in o.vertex_groups}
    for v in m.vertices:
        for x in v.groups: W[v.index,g[x.group]]=x.weight
    s=W.sum(1); bad=s<.01; W/=np.maximum(s,1e-9)[:,None]; 
    if bad.any(): W[bad]=W[~bad][cKDTree(Q[~bad]).query(Q[bad])[1]]
    print('heat: without',int(bad.sum())); return Q,W
blob=bytearray(); parts={}; kinds={}
def add(key,a):
    while len(blob)%4: blob.append(0)
    parts[key]=[len(blob),int(a.size),a.dtype.name]; blob.extend(a.tobytes())
def mesh(key,P,N,A,U,L,W,T): i=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,i,1); w=w/w.sum(1,keepdims=True); add(key+'_pos',P.astype('<f4')); add(key+'_nor',np.c_[np.round(np.clip(N,-1,1)*127),np.round(np.clip(A,0,1)*127)].astype('i1')); add(key+'_uvl',np.c_[U,L].astype('<f4')); add(key+'_bones',i.astype('u1')); add(key+'_weights',np.round(w*255).astype('u1')); add(key+'_tri',T.astype('<u2').ravel()); return len(T)
def ball(c,r,out,n): # the front of an eye
    out=out/np.linalg.norm(out); a=np.cross([0,1.,0],out); a/=np.linalg.norm(a); b=np.cross(out,a); P=[c+out*r]; 
    for q in ((.45,.9,1.35) if n>12 else (.62,1.25)): P+= [c+(out*math.cos(q)+(a*math.cos(t)+b*math.sin(t))*math.sin(q))*r for t in np.arange(n)*2*math.pi/n]
    F=[(0,1+i,1+(i+1)%n) for i in range(n)]+[f for j in range(len(P)//n-1) for i in range(n) for f in ((1+j*n+i,1+n+j*n+i,1+j*n+(i+1)%n),(1+j*n+(i+1)%n,1+n+j*n+i,1+n+j*n+(i+1)%n))]; P=np.array(P); return P,(P-c)/r,np.array(F)
def corners(P,N,A,W,F,uv): # one point for every place on the sheet
    k=np.c_[F.ravel(),np.round(uv.reshape(-1,2)*8192).astype(int)]; _,i,j=np.unique(k,axis=0,return_index=True,return_inverse=True); v=F.ravel()[i]; return P[v],N[v],A[v],uv.reshape(-1,2)[i],W[v],j.reshape(-1,3)
def animal(key,lods,layer,eyes,dark,force,extra):
    n=[]; Q,HW=None,None
    for l,(P,F,uv) in enumerate(lods):
        if l==0: Q,HW=heat(P,F,extra['bones']); HW=force(Q,HW)
        d,i=cKDTree(Q).query(P,k=3); w=1/(d+1e-5); W=(HW[i]*w[...,None]).sum(1)/w.sum(1)[:,None]; W=force(P,W) if l else W; u,inv=np.unique(np.round(P*1e6).astype(np.int64),axis=0,return_inverse=True); inv=inv.ravel(); PW=np.zeros((len(u),3)); PW[inv]=P; N=normals(PW,inv[F])[inv]; A=shade(P,F,N,extra['reach'],40); p,nn,a,U,w,t=corners(P,N,A,W,F,uv); L=np.c_[np.full(len(p),layer),np.ones(len(p))]
        if l<3:
            for sg in (1,-1): c,r,out=eyes; e,en,ef=ball(c*[sg,1,1],r*(1,1.05,1.25)[l],out*[sg,1,1],(18,9,5)[l]); m=len(p); wt=np.zeros((len(e),len(BONES))); wt[:,IX['head']]=1; p=np.r_[p,e]; nn=np.r_[nn,en]; a=np.r_[a,np.ones(len(e))]; U=np.r_[U,np.tile(dark,(len(e),1))]; L=np.r_[L,np.tile([layer,-1.],(len(e),1))]; w=np.r_[w,wt]; t=np.r_[t,ef+m]
        assert len(p)<65536; n.append(mesh(f'{key}_{l}',p,nn,a,U,L,w,t))
    kinds[key]=dict(tris=n,joints=extra['joints'],size=extra['size']); print(key,n)
# --- the deer
fresh(); q=np.load(S+'uv0.npz'); P0,F0,U0,sub=q['P'],q['F'],q['uv'],q['sub']
nx=np.argmin(np.linalg.norm((P0-EYE)*[.25,1,1],axis=1)); sf=P0[nx]; NN=normals(P0,F0); near=np.linalg.norm(P0-sf,axis=1)<.03; out=NN[near].mean(0); eye=(np.array([sf[0],EYE[1],EYE[2]])-out/np.linalg.norm(out)*.0125,.0185,out); print('eye',sf,out)
ax0=np.array(J['chest'][1]); ax1=np.array(J['head'][0])+[0,-.02,-.01]
def shaped(P,N,stag):
    d=ax1-ax0; t=np.clip(((P-ax0)@d)/(d@d),-.25,1.1); c=ax0+t[:,None]*d; w=mm(-.22,.18,t)*mm(1.10,.86,t)*(P[:,2]>.30)
    if stag: k=mm(-.25,.10,((P-c)@np.array([0,-.35,.94])))*mm(-.25,.15,t)*mm(1.08,.70,t)*(P[:,2]>.35); Q=P+N*(k*.030)[:,None]*[.7,1,1]; Q[np.abs(P[:,0])<1e-4,0]=0; return Q
    return P+(c-P)*(w*.21)[:,None]
def hind():
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    keep=(sub!=30)&(sub!=31); F,U=F0[keep],U0[keep]; o=new(P0,F,U); b=bmesh.new(); b.from_mesh(o.data); uvl=b.loops.layers.uv.active; b.verts.ensure_lookup_table(); [b.verts.remove(v) for v in list(b.verts) if not v.link_faces]; e=[x for x in b.edges if x.is_boundary and max(v.co.x for v in x.verts)>1e-3 and min(v.co.y for v in x.verts)>1.6]; r=bmesh.ops.holes_fill(b,edges=e,sides=0)['faces']; t=bmesh.ops.triangulate(b,faces=r)['faces']; new_=set(t)
    for f in t:
        for l in f.loops:
            s=[m for m in l.vert.link_loops if m.face not in new_]; l[uvl].uv=s[0][uvl].uv if s else (0,0)
    vs=[v for v in b.verts if v.co.y>1.61 and .53<v.co.z<.80 and v.co.x<.115]; [bmesh.ops.smooth_vert(b,verts=vs,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True) for _ in range(26)]; b.to_mesh(o.data); b.free(); print('hind closed',len(t)); return get(o)
def whole(P,F,U): return np.r_[P,P*[-1,1,1]],np.r_[F,F[:,::-1]+len(P)],np.r_[U,U[:,::-1]]
Jd={k:v for k,v in J.items()}; bn={k:(Jd[k][0],Jd[k][1]) for k in Jd}
def fdeer(P,W): # horn and skull are one; the ears are only themselves; no foot moves another
    W=W.copy(); hd=((P[:,1]>1.665)&(P[:,2]<.80))|(P[:,2]>.80); W[hd]=0; W[hd,IX['head']]=1; er=mm(.125,.165,abs(P[:,0]))*(P[:,1]>1.5)*(P[:,1]<1.69)*(P[:,2]<.75); 
    for s,n in ((1,'ear_l'),(-1,'ear_r')): m=(P[:,0]*s>.05)&(P[:,1]>1.5)&(P[:,1]<1.69)&(P[:,2]<.75); W[m]*=(1-er[m])[:,None]; W[m,IX[n]]=er[m]
    for s,n in ((1,'_l'),(-1,'_r')): # a shoulder moves its own muscle, not the whole breast
        for up,lo in (('arm','fore'),): q=[np.array(J[b+n]) for b in (up,lo)]; d=np.min([np.linalg.norm(P-a-np.clip(((P-a)@(c-a))/((c-a)@(c-a)),0,1)[:,None]*(c-a),axis=1) for a,c in q],0); k=mm(.215,.10,d); W[:,IX[up+n]]*=k; W[:,IX[lo+n]]*=k; 
    e=W.sum(1)<.02; W[e,IX['chest']]+=1
    for s,bad in ((1,'_r'),(-1,'_l')): m=P[:,0]*s>.02; W[np.ix_(m,[IX[b] for b in BONES if b.endswith(bad)])]=0
    return W/np.maximum(W.sum(1,keepdims=True),1e-9)
dk=U0[F0==nx][0]
for key,stag,(P,F,U),layer in (('stag',True,(P0,F0,U0),7),('hind',False,hind(),8)):
    base=[(P,F,U)]+[fewer(P,F,U,n,True) for n in ((1900,620,190) if stag else (1500,480,150))]; base[0]=(P,F,U) if stag else fewer(P,F,U,4200,True); lods=[]
    for p,f,u in base: p=shaped(p,normals(p,f),stag); lods.append(whole(p,f,u))
    e=eye; animal(key,lods,layer,e,dk,fdeer,dict(bones=bn,joints=Jd,size=1. if stag else .87,reach=.45))
# --- the rat
fresh(); q=np.load(S+'rat0.npz'); P,F,U=q['P'],q['F'],q['uv'].copy(); mid=(P.min(0)+P.max(0))/2; k=1/np.ptp(P,0).max(); R=.40; P=(P-mid)*k; g=P[:,1].min(); P[:,1]-=g; P*=R; U[...,1]=1-U[...,1]; v=lambda x,y,z:[x*R,(y-g)*R,z*R]
jr=dict(hips=[v(0,.05,.02),v(0,.05,.14)],chest=[v(0,.05,.14),v(0,.03,.27)],neck1=[v(0,.02,.27),v(0,.015,.31)],neck2=[v(0,.015,.31),v(0,.01,.35)],head=[v(0,.01,.35),v(0,-.03,.49)],tail1=[v(0,-.03,-.01),v(0,-.07,-.13)],tail2=[v(0,-.07,-.13),v(0,-.093,-.30)],tail3=[v(0,-.093,-.30),v(0,-.11,-.49)])
for s,m in (('l',1),('r',-1)): jr.update({'ear_'+s:[v(m*.045,.05,.345),v(m*.055,.085,.35)],'arm_'+s:[v(m*.05,.0,.30),v(m*.055,-.04,.255)],'fore_'+s:[v(m*.055,-.04,.255),v(m*.048,-.085,.295)],'shin_'+s:[v(m*.048,-.085,.295),v(m*.05,-.10,.32)],'toe_'+s:[v(m*.05,-.10,.32),v(m*.055,-.106,.37)],'thigh_'+s:[v(m*.055,.02,.06),v(m*.075,-.03,.115)],'calf_'+s:[v(m*.075,-.03,.115),v(m*.06,-.085,.07)],'hock_'+s:[v(m*.06,-.085,.07),v(m*.06,-.103,.095)],'htoe_'+s:[v(m*.06,-.103,.095),v(m*.065,-.106,.15)]})
ec=np.array(v(.030,.010,.43)); i=np.argmin(np.linalg.norm((P-ec)*[.4,1,1],axis=1)); print('rat eye',P[i]/R)
def frat(P,W):
    W=W.copy()
    for s,bad in ((1,'_r'),(-1,'_l')): m=P[:,0]*s>.008; W[np.ix_(m,[IX[b] for b in BONES if b.endswith(bad)])]=0
    return W/np.maximum(W.sum(1,keepdims=True),1e-9)
uvd=U[F==i][0]; lods=[fewer(P,F,U,n) for n in (4200,1400,420,130)]; animal('rat',lods,9,(P[i]-np.array([.0030,0,0]),.0042,np.array([1.,.25,.35])),uvd,frat,dict(bones=jr,joints=jr,size=1.,reach=.09))
json.dump(dict(bones=BONES,parts=parts,kinds=kinds),open(OUT+'game.json','w')); open(OUT+'game.bin','wb').write(blob); print('game.bin',len(blob)//1024,'KB')
