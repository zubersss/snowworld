import numpy as np
from numba import njit
from PIL import Image,ImageDraw
@njit(cache=True)
def ras(X,Y,Z,T,C,W,H):
    zb=np.full((H,W),-1e18); im=np.full((H,W,C.shape[1]),-1.0); 
    for t in range(len(T)):
        a,b,c=T[t]; x0,x1,x2=X[a],X[b],X[c]; y0,y1,y2=Y[a],Y[b],Y[c]; d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-12: continue
        for j in range(max(0,int(np.floor(min(y0,y1,y2)))),min(H,int(np.ceil(max(y0,y1,y2)))+1)):
            for i in range(max(0,int(np.floor(min(x0,x1,x2)))),min(W,int(np.ceil(max(x0,x1,x2)))+1)):
                w1=((i-x0)*(y2-y0)-(x2-x0)*(j-y0))/d; w2=((x1-x0)*(j-y0)-(i-x0)*(y1-y0))/d; w0=1-w1-w2
                if w0<-1e-6 or w1<-1e-6 or w2<-1e-6: continue
                z=w0*Z[a]+w1*Z[b]+w2*Z[c]
                if z>zb[j,i]:
                    zb[j,i]=z
                    for k in range(C.shape[1]): im[j,i,k]=w0*C[a,k]+w1*C[b,k]+w2*C[c,k]
    return im
def normals(P,F):
    n=np.zeros_like(P); f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    for k in range(3): 
        for c in range(3): n[:,c]+=np.bincount(F[:,k],f[:,c],len(P))
    return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
def view(P,F,right,up,box,px,grid=None,col=None,marks=None,light=(.4,.7,.5)):
    """box: (r0,u0,r1,u1) in the picture's own right/up; px per unit"""
    right=np.array(right,float);up=np.array(up,float);to=np.cross(right,up); r0,u0,r1,u1=box;W=int((r1-r0)*px);H=int((u1-u0)*px); X=(P@right-r0)*px;Y=(u1-P@up)*px;Z=P@to; N=normals(P,F); s=np.sign((N@to)); L=light[0]*right+light[1]*up+light[2]*to; L=L/np.linalg.norm(L); C=np.clip((N@L),0,1)*.75+.25; C=np.where(N@to<0,.12,C) ; C=C[:,None]*(col if col is not None else np.ones((len(P),3)))
    im=ras(X,Y,Z,F.astype(np.int64),C.astype(float),W,H); bg=np.array([.45,.55,.7]); im=np.where(im[...,:1]<0,bg,im); I=Image.fromarray((np.clip(im,0,1)**.8*255).astype('uint8')); D=ImageDraw.Draw(I)
    if grid:
        for g in np.arange(np.ceil(r0/grid)*grid,r1,grid): D.line([((g-r0)*px,0),((g-r0)*px,H)],fill=(255,80,60) if abs(g)<1e-9 else (90,60,60)); D.text(((g-r0)*px+2,2),f'{g:.2g}',fill=(255,255,0))
        for g in np.arange(np.ceil(u0/grid)*grid,u1,grid): D.line([(0,(u1-g)*px),(W,(u1-g)*px)],fill=(90,60,60)); D.text((2,(u1-g)*px+1),f'{g:.2g}',fill=(255,255,0))
    for k,p in (marks or {}).items(): x=(np.dot(p,right)-r0)*px;y=(u1-np.dot(p,up))*px; D.ellipse([x-3,y-3,x+3,y+3],outline=(255,0,0),width=2); D.text((x+5,y-5),k,fill=(255,0,0))
    return I
def sheet(I,cols,path):
    w=max(i.size[0] for i in I);h=max(i.size[1] for i in I);R=(len(I)+cols-1)//cols;o=Image.new('RGB',(cols*(w+4),R*(h+4)))
    for n,i in enumerate(I): o.paste(i,((n%cols)*(w+4),(n//cols)*(h+4)))
    o.save(path)
