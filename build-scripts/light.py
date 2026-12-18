import cv2,numpy as np
def light(im):
    b,g,r,a=[im[...,i].astype(np.float32) for i in range(4)]
    m=(r>150)&(g<90)&(b<110)&(a>128);n,lab,st,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((7,7),np.uint8)));big=1+np.argmax(st[1:,4]);ys,xs=np.nonzero((lab==big)&m);P=np.stack([xs,ys],1).astype(np.float64)
    c=P.mean(0);U,s,Vt=np.linalg.svd(P-c,full_matrices=False);v=Vt[0]
    if v[0]<0:v=-v
    ang=np.degrees(np.arctan2(v[1],v[0]));L=4*s[0]/np.sqrt(len(P))
    return c,ang,L,len(P)
if __name__=='__main__':
    for i in range(0,61,3):
        im=cv2.imread(f'rf/rider-lean-{i:02d}.png',cv2.IMREAD_UNCHANGED);c,a,L,n=light(im);print(i,c.round(1),round(a,1),round(L,1),n)
