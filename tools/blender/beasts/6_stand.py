import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import numpy as np,math,sys
from view import *

exec(open(HERE+'table_pose.py').read()); q=np.load(S+'w1.npz'); P,F,W,N=q['P'],q['F'],q['W'],list(q['names'])
# every bone: how far it turns in the end (degrees, about x; positive lifts the nose), and how much longer it becomes
D=math.radians; body=-47
turn=dict(hips=body-1,chest=body+1,neck1=body+8,neck2=body+15,head=-14)
want={}  # absolute directions (z, y) of the leg bones when standing
want['arm']=None; want['fore']=(.03,-1); want['shin']=(.02,-1); want['toe']=(.50,-.86); want['thigh']=(.55,-.835); want['calf']=(-.67,-.74); want['hock']=(.05,-1); want['htoe']=(.50,-.86)
longer=dict(fore=1.30,shin=1.40,toe=1.02,hock=1.0,calf=1.0,neck1=1.13,neck2=1.10)
ang=lambda v:math.degrees(math.atan2(v[1],v[0]))
T={}
for k in N:
    b=k.split('_')[0]; par,h,t=J[k]; h=np.array(h);t=np.array(t); 
    if k in turn: a=turn[k]
    elif b=='ear': a=turn['head']
    elif b=='arm': a=body-22
    else: a=ang(want[b])-ang((t-h)[[2,1]]); a=(a+180)%360-180
    s=longer.get(b,1); u=(t-h)/np.linalg.norm(t-h); T[k]=[a,s,h,t,u,par]
def rot(a,v): c,s=math.cos(D(a)),math.sin(D(a)); return np.stack([v[...,0],v[...,1]*c+v[...,2]*s,v[...,2]*c-v[...,1]*s],-1)
# where every head ends up
at={}; tip={}
for k in N:
    a,s,h,t,u,par=T[k]
    if par is None: at[k]=rot(a,h)
    else: pa,ps,ph,pt,pu,_=T[par]; v=h-ph; v=v+pu*(v@pu)*(ps-1); at[k]=at[par]+rot(pa,v)
    tip[k]=at[k]+rot(a,(t-h)*s)
# blend: quaternions about x with their dual parts; stretching first, along each bone
n=len(P); qr=np.zeros((n,2)); qd=np.zeros((n,3)); X=np.zeros((n,3)); 
stretched=P.copy()
for i,k in enumerate(N):
    a,s,h,t,u,par=T[k]; w=W[:,i:i+1]
    if s!=1: along=((P-h)@u)[:,None]; stretched+=w*u*np.maximum(along,0)*(s-1)
C=np.zeros((n,3)); S1=np.zeros(n); 
# rotations share one axis: blend the angle, and the moved origin at that angle
A=np.array([T[k][0] for k in N]); th=W@A; out=np.zeros((n,3))
half=np.radians(A)/2; c,s=np.cos(half),np.sin(half); tr=np.array([at[k]-rot(T[k][0],T[k][2]) for k in N])  # x' = R x + tr
# a stretched child starts farther down its parent: its own head is already moved there
qw,qx=W@c,W@s; # dual part: 1/2 t q ; quaternion of a turn by a about -x (as rot above): (cos, -sin,0,0)
sx=-s; dw=-.5*(tr[:,0]*sx); dx=.5*(tr[:,0]*c); dy=.5*(tr[:,1]*c+tr[:,2]*sx); dz=.5*(tr[:,2]*c-tr[:,1]*sx)
qx=W@sx; L=np.sqrt(qw**2+qx**2); qw/=L;qx/=L; Dw,Dx,Dy,Dz=[(W@v)/L for v in (dw,dx,dy,dz)]
# translation = 2 * dual * conj(real)
tx=2*(-Dw*qx+Dx*qw); ty=2*(Dy*qw-Dz*qx*1.0); tz=2*(Dz*qw+Dy*qx*1.0)
aa=2*np.arctan2(-qx,qw)
# stretched positions relative to each bone's head need the child heads in the stretched parent: undo by adding the shift
base=P.copy()
for i,k in enumerate(N):
    a,s_,h,t,u,par=T[k]
    if s_!=1: base+=W[:,i:i+1]*u*np.maximum((P-h)@u,0)[:,None]*(s_-1)
co,si=np.cos(aa),np.sin(aa); Q=np.c_[base[:,0]+tx,base[:,1]*co+base[:,2]*si+ty,base[:,2]*co-base[:,1]*si+tz]
ramp=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); Q[:,0]*=1-.11*(1-W[:,N.index('head')]-W[:,N.index('ear_l')]-W[:,N.index('ear_r')]); print('ground',[Q[(W[:,N.index(k)]>.6),1].min().round(3) for k in ('toe_l','htoe_l')]); np.savez(S+'stand.npz',P=Q,F=F,W=W); lo=Q.min(0); print(Q.min(0),Q.max(0)); 
for k in N:
    if k[-2:]!='_r': print(k,at[k].round(3),tip[k].round(3),round(T[k][0]))
json_=dict(at={k:(at[k]*[.89 if not k.startswith(('head','ear')) else 1,1,1]).tolist() for k in N},tip={k:(tip[k]*[.89 if not k.startswith(('head','ear')) else 1,1,1]).tolist() for k in N}); import json; json.dump(json_,open(S+'joints0.json','w'))
