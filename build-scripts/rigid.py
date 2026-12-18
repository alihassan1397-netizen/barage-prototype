import cv2,numpy as np,sys,os,json
sys.path.insert(0,os.path.dirname(__file__));from mask import mask30
from light import light
src,dst,REF,SIG=sys.argv[1],sys.argv[2],int(sys.argv[3]),float(sys.argv[4]);os.makedirs(dst,exist_ok=True)
N=61;F=[cv2.imread(f'{src}/rider-lean-{i:02d}.png',cv2.IMREAD_UNCHANGED) for i in range(N)]
def gray(im):
    a=im[...,3:4].astype(np.float32)/255;c=im[...,:3].astype(np.float32)*a+110*(1-a)
    return cv2.cvtColor(c.astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)
G=[gray(f) for f in F];M=mask30();crit=(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,300,1e-6)
LI=[light(f) for f in F];cr,ar=LI[REF][0],LI[REF][1]
def sim(k):
    c,a=LI[k][0],LI[k][1];d=np.radians(a-ar);R=np.array([[np.cos(d),-np.sin(d)],[np.sin(d),np.cos(d)]])
    return np.vstack([np.hstack([R,(c-R@cr)[:,None]]),[0,0,1]])
t=np.arange(N)
def gsm(Y,sig,deg=1,ok=None):
    ok=np.ones(N,bool) if ok is None else ok;O=np.zeros((N,Y.shape[1]))
    for k in range(N):
        w=np.exp(-.5*((t-k)/sig)**2)*ok;X=np.stack([(t-k)**p for p in range(deg+1)],1).astype(float);WX=X*w[:,None]
        O[k]=np.linalg.lstsq(WX.T@X,WX.T@Y,rcond=None)[0][0]
    return O
# smoothed tail-light pose (centre, angle)
P=np.array([[LI[k][0][0],LI[k][0][1],LI[k][1]] for k in range(N)]);Ps=gsm(P,SIG)
def simP(p):
    d=np.radians(p[2]-ar);R=np.array([[np.cos(d),-np.sin(d)],[np.sin(d),np.cos(d)]]);c=p[:2]
    return np.vstack([np.hstack([R,(c-R@cr)[:,None]]),[0,0,1]])
# ECC chain from REF outward
Wm=[None]*N;Wm[REF]=np.eye(2,3,dtype=np.float32);cc=[1.0]*N
for order in (range(REF+1,N),range(REF-1,-1,-1)):
    for k in order:
        w=(Wm[k-1] if k>REF else Wm[k+1]).copy()
        try:c,w=cv2.findTransformECC(G[REF],G[k],w,cv2.MOTION_AFFINE,crit,M,5)
        except cv2.error:c=-1
        Wm[k]=w;cc[k]=c
ok=np.array([c>=.75 for c in cc])
# residual (shape) part relative to the raw tail-light similarity, smoothed and extrapolated linearly
Rs=np.array([(np.linalg.inv(sim(k))@np.vstack([Wm[k],[0,0,1]]))[:2].reshape(-1) for k in range(N)])
Rf=gsm(Rs,6,1,ok)
K0=int(np.argmax(ok))+2
for k in range(K0):Rf[k]=Rf[K0]
S=np.array([(simP(Ps[k])@np.vstack([Rf[k].reshape(2,3),[0,0,1]]))[:2].reshape(-1) for k in range(N)])
A=np.array([w.reshape(-1) for w in Wm])
json.dump({'cc':[float(c) for c in cc],'raw':A.tolist(),'smooth':S.tolist()},open(dst+'/params.json','w'))
# canonical bike layer (premultiplied) with feathered mask
ref=F[REF].astype(np.float32);fm=cv2.GaussianBlur(M.astype(np.float32)/255,(0,0),1.5)
a=ref[...,3]/255*fm;bike=np.dstack([ref[...,:3]*a[...,None],a*255])
H,W=M.shape
for k in range(N):
    m=S[k].reshape(2,3).astype(np.float32)
    b=cv2.warpAffine(bike,m,(W,H),flags=cv2.INTER_CUBIC,borderValue=0);ba=np.clip(b[...,3:4]/255,0,1)
    im=F[k].astype(np.float32);ia=im[...,3:4]/255
    # erase leftover original bike pixels (dark) in a band around the new bike
    wm=cv2.warpAffine(M,m,(W,H),flags=cv2.INTER_NEAREST);band=cv2.dilate(wm,np.ones((13,13),np.uint8))>0
    lum=im[...,:3].mean(2);red=(im[...,2]>140)&(im[...,1]<100);band2=cv2.dilate(wm,np.ones((31,31),np.uint8))>0;kill=((band&(wm==0)&(lum<75))|(band2&(wm==0)&red)).astype(np.float32);kill=cv2.GaussianBlur(kill,(0,0),1)[...,None]
    ia=ia*(1-kill)
    pre=im[...,:3]*ia;oa=ba+ia*(1-ba);orgb=b[...,:3]+pre*(1-ba)
    rgb=np.where(oa>1e-3,orgb/np.maximum(oa,1e-3),0)
    cv2.imwrite(f'{dst}/rider-lean-{k:02d}.png',np.dstack([np.clip(rgb,0,255),np.clip(oa*255,0,255)]).astype(np.uint8))
print(' '.join(f'{c:.2f}' for c in cc))
