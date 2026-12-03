"""Fit a conic image registration to graticule and city control points on the MFA sheet.
Coordinates below refer to the full sheet resized to 2000 x 1404, including margins.
"""
import numpy as np
from scipy.optimize import least_squares
from PIL import Image
from download import CACHE,YEARS
P=np.array([(110,50,1099,228),(110,45,1100,398),(110,40,1100,570),(110,35,1101,741),(110,30,1101,914),(110,25,1102,1087),(110,20,1103,1258),
(116.40,39.90,1266,567),(91.13,29.65,558,881),(87.62,43.83,559,381),(121.47,31.23,1445,857),(113.26,23.13,1204,1144),(126.64,45.76,1478,336),(104.07,30.67,937,868),(102.83,24.88,879,1089)])
def project(lon,lat,params):
    x0,y0,a,b,k,n,tilt=params
    u=lat-35
    rho=a+b*u+k*u*u
    theta=np.radians(lon-110)*n+tilt
    return x0+rho*np.sin(theta),y0+rho*np.cos(theta)
def error(p):
    x,y=project(P[:,0],P[:,1],p)
    x0,y0,_,_,_,cone,tilt=p
    longs=np.array([85,90,95,100,105,110,115,120,125,130,135,140])
    top=x0+(79-y0)*np.tan(np.radians(longs-110)*cone+tilt)
    bottom=x0+(1334-y0)*np.tan(np.radians(np.array([90,95,100,105,110,115,120])-110)*cone+tilt)
    return np.r_[x[:7]-P[:7,2],y[:7]-P[:7,3], top-[569,679,785,890,994,1099,1203,1307,1413,1520,1629,1742],bottom-[420,595,767,935,1103,1271,1441]]
PARAM=least_squares(error,[1100,-1900,2641,-34,.01,.60,0],loss='soft_l1').x
def xy(lon,lat):
    x,y=project(lon,lat,PARAM)
    return [round(float(x),2),round(float(y),2)]
PALETTE=['#6187a4','#83b5ad','#f2dd9e','#e9ae67','#d67a48','#b84d36','#782c38']
def pixels():
    from PIL import ImageColor
    from pathlib import Path
    x0,y0,a,b,k,n,tilt=PARAM
    y,x=np.mgrid[0:702,0:1000]*2
    rho=np.hypot(x-x0,y-y0)
    lat=35+2*(rho-a)/(b-np.sqrt(b*b+4*k*(rho-a)))
    lon=110+np.degrees((np.arctan2(x-x0,y-y0)-tilt)/n)
    row=((54-lat)*20).astype(int);col=((lon-73)*20).astype(int)
    # Keep the sheet frame, legend and South China Sea inset visible in full.
    inside=(row>=0)&(row<740)&(col>=0)&(col<1260)&(x>=84)&(x<1911)&(y>=80)&(y<1334)&~((x>=1647)&(y>=935))&~((x<230)&(y>1146))
    return lon,lat,inside
def overlays():
    from PIL import ImageColor
    lon,lat,inside=pixels()
    row=((54-lat)*20).astype(int);col=((lon-73)*20).astype(int)
    colors=np.array([ImageColor.getrgb(c) for c in PALETTE])
    for yr in YEARS:
        for tod in ['Day','Night']:
            raw=np.load(CACHE/f'summer-{yr}-{tod}.npy')
            v=raw[row.clip(0,739),col.clip(0,1259)]
            bins=[10,20,25,30,35,40] if tod=='Day' else [0,10,15,20,25,30]
            rgba=np.zeros((*v.shape,4),dtype='uint8')
            rgba[:,:,:3]=colors[np.digitize(v,bins)]
            rgba[:,:,3]=np.where(inside&np.isfinite(v),255,0)
            Image.fromarray(rgba).save(f'data/land-{yr}-{tod}.png',optimize=True)
if __name__=='__main__':
    print('pixel residual',np.round(error(PARAM),1))
    overlays()



