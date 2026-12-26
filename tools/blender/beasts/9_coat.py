# the winter coat, laid hair by hair over the opened hide. python coat.py stag|hind out
import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import numpy as np,json,sys,math
from numba import njit
from PIL import Image
from scipy.ndimage import gaussian_filter,distance_transform_edt,map_coordinates
who=sys.argv[1]; Z=2048; rng=np.random.default_rng(5 if who=='stag' else 9)
q=np.load(S+'uv0.npz'); P,F,T,sub=q['P'],q['F'],q['uv'],q['sub']; J=json.load(open(S+'joints.json')); mm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
@njit(cache=True)
def ras(T,A,Z,id_):
    out=np.zeros((Z,Z,A.shape[2]),np.float32); who=np.full((Z,Z),-1,np.int32)
    for t in range(len(T)):
        x0,y0,x1,y1,x2,y2=T[t,0,0],T[t,0,1],T[t,1,0],T[t,1,1],T[t,2,0],T[t,2,1]; d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-9: continue
        for j in range(max(0,int(min(y0,y1,y2)-1)),min(Z,int(max(y0,y1,y2))+2)):
            for i in range(max(0,int(min(x0,x1,x2)-1)),min(Z,int(max(x0,x1,x2))+2)):
                X=i+.5;Y=j+.5; a=((X-x0)*(y2-y0)-(x2-x0)*(Y-y0))/d; b=((x1-x0)*(Y-y0)-(X-x0)*(y1-y0))/d; c=1-a-b; e=-.02
                if a<e or b<e or c<e: continue
                who[j,i]=t
                for k in range(A.shape[2]): out[j,i,k]=c*A[t,0,k]+a*A[t,1,k]+b*A[t,2,k]
    return out,who
N=np.zeros_like(P); f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
for k in range(3):
    for c in range(3): N[:,c]+=np.bincount(F[:,k],f[:,c],len(P))
N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
Tx=T*Z; pm,fid=ras(Tx,np.concatenate([P[F],N[F]],2),Z,0); on=fid>=0; p=pm[...,:3]; n=pm[...,3:]; x,y,z=p[...,0],p[...,1],p[...,2]
# noise that lives in the space of the animal, so that it does not know the seams
def noise(sc,seed,st=(1,1,1)):
    r=np.random.default_rng(seed).random((40,40,40)).astype('f4'); c=[(p[...,i]*sc*st[i])%39 for i in range(3)]; return map_coordinates(r,c,order=1,mode='wrap')
n1,n2,n3=noise(9,1),noise(28,2),noise(80,3); w=(n1-.5)*.6+(n2-.5)*.4
sb=np.where(on,sub[fid],-1); leg1=sb==10; leg2=sb==20; antler=(sb==30)|(sb==31); ear=sb>=40; 
C=lambda *c:(np.array(c)/255.)**2.2
def mix(a,b,t): t=np.clip(t,0,1)[...,None]; return a*(1-t)+b*t
st=who=='stag'; col=np.zeros((Z,Z,3))+C(*( (116,100,86) if st else (122,107,92)))
col=mix(col,C(74,60,50),mm(1.00,1.15,y+w*.06)*mm(.45,.30,z)*.85)                                   # darker along the back
col=mix(col,C(80,68,59),mm(.88,.70,y+w*.06)*mm(-.35,-.1,z)*.85)                                    # and underneath
col=mix(col,C(138,121,104),mm(.98,.80,y+w*.05)*mm(-.30,-.15,z)*mm(.33,.2,z)*mm(.72,.84,y)*.45)      # the paler flank
neck=mm(.33,.52,z)*mm(.80,.98,y)*mm(1.60,1.42,y+.35*np.maximum(z-.72,0)); mane=neck*(1 if st else .25); col=mix(col,C(*((70,54,43) if st else (104,86,70))),mane*(.95+w)); col=mix(col,C(48,37,31),(mm(.52,.66,z)*mm(.62,.8,y)*mm(1.45,1.2,y))*(.95 if st else .3))
rump=mm(-.425,-.50,z+.10*(y-.95)+w*.05)*mm(.66,.78,y)*mm(1.125,1.06,y+w*.04); col=mix(col,C(72,57,46),mm(-.36,-.44,z+w*.05)*mm(.70,.80,y)*mm(1.15,1.06,y)*.7); col=mix(col,C(206,190,162),rump)
low=mm(.62,.48,y); inner=np.clip(-n[...,0],0,1); col=mix(col,C(72,60,51),low*.95); col=mix(col,C(150,132,110),low*inner*.7+mm(.74,.55,y)*mm(.8,.55,y)*inner*.4)
# the head
h=np.array(J['head'][0]); e=np.array(J['head'][1]); ax=(e-h)/np.linalg.norm(e-h); al=(p-h)@ax; hd=mm(.66,.74,z)*mm(1.30,1.42,y+.3*(z-.7)); col=mix(col,C(108,92,78),hd*.9); col=mix(col,C(88,71,57),hd*mm(1.60,1.66,y+.42*(z-.80))*.8)
EYE=np.array([.0985,(3.588-.2174)*.47,(3.612-1.95)*.47]); de=np.sqrt(((p-EYE)*[.6,1.35,1])**2@np.ones(3)); col=mix(col,C(168,148,124),hd*mm(.062,.036,de)*.40); col=mix(col,C(34,27,24),mm(.0275,.0215,de)); tr=np.sqrt(((p-EYE-np.array([.004,-.018,.034]))*[.5,1.6,.75])**2@np.ones(3)); col=mix(col,C(48,38,33),mm(.026,.012,tr)*.75)
muz=mm(.86,.975,z-.10*(1.5-y)+w*.015); col=mix(col,C(62,50,43),muz*.85); chin=mm(1.468,1.448,y+w*.006)*mm(.86,.92,z); col=mix(col,C(206,194,176),chin*.9); nose=mm(.996,1.008,z+.10*(y-1.5)+w*.006)*mm(1.476,1.488,y+w*.004)*mm(1.548,1.538,y)*mm(.052,.044,x); col=mix(col,C(33,29,28),nose)
nos=np.sqrt(((p-[.030,1.512,1.012])*[1,1.3,1])**2@np.ones(3)); col=mix(col,C(5,4,4),mm(.013,.006,nos))
mouth=np.exp(-((y-(1.462+.05*(1.0-z)))/.0022)**2)*mm(.90,.93,z)*mm(1.03,1.0,z); col=mix(col,C(16,12,11),mouth*.8)
ins=ear&(n[...,2]>.15); col=mix(col,C(118,99,81),ear*1.); col=mix(col,C(168,148,124),ins*mm(.13,.17,x)*mm(.275,.225,x)*(.55+.6*n2)); col=mix(col,C(52,42,36),ear*mm(.255,.275,x)*.8)
hoof=mm(.052,.044,y+(n3-.5)*.006); col=mix(col,C(30,26,24),hoof*(leg1|leg2)); 
tip=np.zeros((Z,Z)); 
if antler.any():
    b0=np.array(J['head'][0])+[.07,.08,-.03]; # the points are worn pale: far from the beam's own line
    beam=np.array([(.085,1.71,.65),(.085,1.79,.61),(.125,1.88,.47),(.14,1.93,.38),(.135,1.955,.27)]); d=np.full((Z,Z),9.)
    for a_,b_ in zip(beam[:-1],beam[1:]): u=np.clip(((p-a_)@(b_-a_))/((b_-a_)@(b_-a_)),0,1)[...,None]; d=np.minimum(d,np.linalg.norm(p-a_-u*(b_-a_),axis=2))
    tip=mm(.055,.105,d)*antler; col=np.where(antler[...,None],mix(C(104,82,60)*np.ones((Z,Z,3)),C(66,50,37),n2*.9),col); col=np.where(antler[...,None],mix(col,C(214,200,172),tip*.9),col)
# --- which way the hair lies
fl=np.zeros((Z,Z,3)); fl[...,2]=-1; side=np.clip(np.abs(n[...,0]),0,1); fl[...,1]=-.18-.75*side*mm(1.12,.85,y); t=mm(.80,.55,y); fl=mix(fl,np.array([0,-1.,-.1]),t); nb=(np.array(J['chest'][1])-J['head'][0]); nb/=np.linalg.norm(nb); fl=mix(fl,nb+np.array([0,-.55,.0])*side[...,None],mm(.40,.55,z)*mm(.95,1.1,y)); fl=mix(fl,np.array([0,.10,-1.]),hd); fl=np.where(ear[...,None],np.array([1.,0,-.1]),fl); fl=mix(fl,np.array([0,-.9,-.45]),mm(-.40,-.48,z)*mm(.6,.8,y))
if antler.any(): fl=np.where(antler[...,None],np.array([.1,.45,-.9]),fl)
fl-=n*(fl*n).sum(2,keepdims=True); fl/=np.linalg.norm(fl,axis=2,keepdims=True)+1e-9
# the same in the flat of the sheet: how many texels right and down for a metre along the hair
A=P[F[:,1]]-P[F[:,0]]; B=P[F[:,2]]-P[F[:,0]]; a=Tx[:,1]-Tx[:,0]; b=Tx[:,2]-Tx[:,0]; g11=(A*A).sum(1);g12=(A*B).sum(1);g22=(B*B).sum(1); det=g11*g22-g12**2+1e-18
fA=(fl*A[fid]).sum(2); fB=(fl*B[fid]).sum(2); al_=(fA*g22[fid]-fB*g12[fid])/det[fid]; be=(fB*g11[fid]-fA*g12[fid])/det[fid]; U=al_*a[fid][...,0]+be*b[fid][...,0]; V=al_*a[fid][...,1]+be*b[fid][...,1]; U=np.where(on,U,0);V=np.where(on,V,0)
# smooth it inside each piece only
for piece in np.unique(sub): 
    m=sb==piece; k=gaussian_filter(m.astype('f4'),5)+1e-6; U=np.where(m,gaussian_filter(np.where(m,U,0),5)/k,U); V=np.where(m,gaussian_filter(np.where(m,V,0),5)/k,V)
long=np.full((Z,Z),.040); long=np.where(mane>.3,.040+.055*mane,long); long*=1-.70*mm(.60,.44,y); long*=1-.62*hd; long[ear]=.014; long[antler]=.05; long=np.where(mm(.74,.66,y)*mm(-.25,-.1,z)>.5,.055,long); long*=1-.75*hoof
wide=np.where((y<.5)|(hd>.5)|ear,.0013,.0021); wide=np.where(mane>.4,.0026,wide)
@njit(cache=True)
def comb(n,seed,on,sb,U,V,long,wide,col,Z,cn):
    np.random.seed(seed); H=np.full((Z,Z),-1.0,np.float32); O=np.zeros((Z,Z,3),np.float32); I=np.zeros((Z,Z),np.float32)
    for s in range(n):
        i=int(np.random.random()*Z); j=int(np.random.random()*Z)
        if not on[j,i]: continue
        L=long[j,i]*(.65+.7*np.random.random()); X=i+.5;Y=j+.5; pc=sb[j,i]; sp=math.hypot(U[j,i],V[j,i]); steps=min(150,int(L*sp)+2); w=min(4.5,max(.75,wide[j,i]*sp*.5*(.7+.6*np.random.random()))); base=np.random.random(); li=(.66+.62*np.random.random()**1.2)*(.80+.40*cn[j,i]); hu=(np.random.random()-.5)*.10; bend=(np.random.random()-.5)*.5+(cn[j,i]-.5)*1.5; c0=col[j,i,0]*li*(1+hu);c1=col[j,i,1]*li;c2=col[j,i,2]*li*(1-hu)
        for k in range(steps):
            t=k/steps; ii=int(X);jj=int(Y)
            if ii<0 or jj<0 or ii>=Z or jj>=Z or sb[jj,ii]!=pc: break
            u=U[jj,ii];v=V[jj,ii]; l=math.hypot(u,v)+1e-9; u/=l;v/=l; an=bend*t; ca=math.cos(an);sa=math.sin(an); u,v=u*ca-v*sa,u*sa+v*ca; ww=w*(1-t*t*.8)*min(1.,.4+t*4); h=base*.55+t*.9; sh=(.60+.55*t) if t<.78 else 1.03-(t-.78)*1.6; r=int(ww+1.5)
            for dj in range(-r,r+1):
                for di in range(-r,r+1):
                    a=ii+di;b=jj+dj
                    if a<0 or b<0 or a>=Z or b>=Z: continue
                    dx=a+.5-X;dy=b+.5-Y; across=abs(dx*-v+dy*u); along=abs(dx*u+dy*v)
                    if across>ww or along>.9: continue
                    hh=h+.28*math.sqrt(max(0.,1-(across/ww)**2))
                    if hh>H[b,a]: H[b,a]=hh; O[b,a,0]=c0*sh;O[b,a,1]=c1*sh;O[b,a,2]=c2*sh
            X+=u;Y+=v
    return H,O
cn=noise(46,7); H,O=comb(420000,3,on,sb.astype(np.int32),U,V,long,wide,col.astype(np.float64),Z,cn); bare=H<0; O[bare&on]=col[bare&on]*.86; H[bare]=0
# what has no hair: horn, nose, hoof
hard=np.clip(np.maximum(np.maximum(hoof*(leg1|leg2),nose),antler*1.),0,1); O=mix(O,col*(.82+.36*n3)[...,None],hard*np.where(antler,.55,.95)); H=H*(1-hard*np.where(antler,.45,.95)); O=mix(O,C(16,13,12),mm(.0265,.0215,de))
# a little snow lies on the back and on the brow
n4=noise(230,11); sn=mm(.50,.86,n1*.25+n3*.30+n4*.45+.12*mm(.75,1,n[...,1]))*mm(.72,.97,n[...,1])*mm(.9,1.1,y)*(1-tip); O=mix(O,C(214,218,228),sn*mm(.5,1.2,H+.4*antler)*.62)
clump=gaussian_filter(np.where(on,H,.6),5); H2=H+.0*clump; m2=lambda a:a.reshape(Z//2,2,Z//2,2,-1).mean((1,3))
def gutter(a,m): i=distance_transform_edt(~m,return_distances=False,return_indices=True); return a[i[0],i[1]]
O=gutter(O,on); H2=gutter(H2,on); a1=m2(O); h1=m2(H2[...,None])[...,0]; out=(np.clip(a1,0,1)**(1/2.2)*255+.5).astype('uint8'); Image.fromarray(np.dstack([out,np.full(out.shape[:2],255,'uint8')])).save(ROOT+'assets/work/beasts/'+{'stag':'sheet7','hind':'sheet8'}[who]+'_a.png')
h2=gaussian_filter(H2,1.2); gx=(np.roll(h2,-1,1)-np.roll(h2,1,1))/2;gy=(np.roll(h2,-1,0)-np.roll(h2,1,0))/2; k=1.5; nx=-gx*k;ny=gy*k; s=m2(np.dstack([nx,ny,H2])); s=s.reshape(512,2,512,2,3).mean((1,3)); Image.fromarray(np.dstack([np.clip(s[...,0]*.5+.5,0,1)*255,np.clip(s[...,1]*.5+.5,0,1)*255,np.clip(s[...,2]/1.6,0,1)*255]).astype('uint8')).save(ROOT+'assets/work/beasts/'+{'stag':'sheet7','hind':'sheet8'}[who]+'_n.png'); np.save(S+who+'_h.npy',h1); print(who,'mean',a1[m2(on[...,None].astype('f4'))[...,0]>.9].mean(0).round(3),'slope',np.abs(s[...,:2]).mean().round(3))
