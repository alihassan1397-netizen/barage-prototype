import cv2,numpy as np
def mask30(H=427,W=449):
    m=np.zeros((H,W),np.uint8)
    P=[[(218,285),(240,270),(275,272),(300,282),(320,300),(345,345),(348,400),(335,410),(270,412),(240,395),(215,350)],
       [(180,240),(195,222),(245,222),(258,235),(255,262),(230,272),(195,272)]]
    for p in P:cv2.fillPoly(m,[np.array(p,np.int32)],255)
    cv2.circle(m,(212,358),15,255,-1);cv2.circle(m,(322,307),16,255,-1)
    return m
if __name__=='__main__':
    im=cv2.imread('rf/rider-lean-30.png',cv2.IMREAD_UNCHANGED);a=im[...,3:4]/255.;c=(im[...,:3]*a+110*(1-a)).astype(np.uint8)
    m=mask30();ov=c.copy();ov[m>0]=(ov[m>0]*.5+np.array([255,0,255])*.5).astype(np.uint8)
    cv2.imwrite('m30.png',cv2.resize(ov,None,fx=2,fy=2))
