import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import numpy as np
from scipy.spatial import cKDTree
from scipy.optimize import minimize

q=np.load(S+'raw.npz');V=q['V']; print(V.min(0),V.max(0))
lo,hi=V.min(0),V.max(0)
# trunk: between 45 % and 78 % of the height
h=(V[:,1]-lo[1])/(hi[1]-lo[1]); T=V[(h>.42)&(h<.75)]; rng=np.random.default_rng(1); T=T[rng.choice(len(T),9000,False)]; tr=cKDTree(T)
def cost(p):
    n=np.array([1,p[0],p[1]]); n/=np.linalg.norm(n); d=T@n-p[2]; R=T-2*d[:,None]*n; e=tr.query(R)[0]; return np.minimum(e,.12).mean()
best=min((minimize(cost,[a,b,np.median(T[:,0])+a*np.median(T[:,1])+b*np.median(T[:,2])],method='Nelder-Mead',options=dict(xatol=1e-4,fatol=1e-6,maxiter=600)) for a in (-.2,0,.2,.4) for b in (-.3,0,.3)),key=lambda r:r.fun); print(best.fun,best.x)
p=best.x;n=np.array([1,p[0],p[1]]);L=np.linalg.norm(n);n/=L;d=p[2]
up=np.array([0,1.,0]);up-=n*(up@n);up/=np.linalg.norm(up);z=np.cross(n,up)
if z[2]<0: z=-z
M=np.stack([n,up,z]); P=V@M.T; P[:,0]-=d; print(np.linalg.det(M)); m=(P.min(0)+P.max(0))/2; P=P-[0,0,m[2]]; np.savez(S+'t2.npz',P=P,F=q['F']); print(P.min(0),P.max(0))
