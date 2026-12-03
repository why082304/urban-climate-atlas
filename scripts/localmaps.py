"""Build lightweight, georeferenced WorldCover context images for the 15 windows."""
from download import SITES,CACHE
from mapping import PARAM
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import math,json,numpy as np,rasterio
from PIL import Image,ImageColor
from rasterio.warp import transform_bounds
from rasterio.merge import merge
from landcover import grid,SINU
from mapping import project
def make(site):
    shape,t=grid(site)
    bounds=rasterio.transform.array_bounds(*shape,t)
    geo=transform_bounds(SINU,'EPSG:4326',*bounds)
    lon,lat,_=SITES[site]
    x,y=project(lon,lat,PARAM)
    corners=np.array([project(i,j,PARAM) for i in geo[::2] for j in geo[1::2]])
    width=max(np.ptp(corners[:,0])*1.7,np.ptp(corners[:,1])*2)
    height=width*.85
    bx,by=x-width/2,y-height/2
    iy,ix=np.mgrid[0:544,0:640]
    x=bx+width*(ix+.5)/640;y=by+height*(iy+.5)/544
    x0,y0,a,b,k,n,tilt=PARAM
    rho=np.hypot(x-x0,y-y0)
    lat=35+2*(rho-a)/(b-np.sqrt(b*b+4*k*(rho-a)))
    lon=110+np.degrees((np.arctan2(x-x0,y-y0)-tilt)/n)
    out=np.zeros(x.shape,dtype='uint8')
    # Read the COG overviews directly for the display image.
    for south in range(math.floor(lat.min()/3)*3,math.floor(lat.max()/3)*3+1,3):
        for west in range(math.floor(lon.min()/3)*3,math.floor(lon.max()/3)*3+1,3):
            mask=(lat>=south)&(lat<south+3)&(lon>=west)&(lon<west+3)
            if not mask.any():continue
            tile=f'N{south:02}E{west:03}'
            url=f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif'
            with rasterio.open('/vsicurl/'+url) as src:
                bb=[lon[mask].min()-.0002,lat[mask].min()-.0002,lon[mask].max()+.0002,lat[mask].max()+.0002]
                win=rasterio.windows.from_bounds(*bb,src.transform)
                a1=src.read(1,window=win,out_shape=(700,700),boundless=True)
                rr=((bb[3]-lat[mask])*700/(bb[3]-bb[1])).astype(int).clip(0,699)
                cc=((lon[mask]-bb[0])*700/(bb[2]-bb[0])).astype(int).clip(0,699)
                out[mask]=a1[rr,cc]
    palette=np.tile([241,241,230],(256,1)).astype('uint8')
    for code,col in {10:'#aebfab',20:'#c1cdb2',30:'#d1d5bd',40:'#e2dfc2',50:'#d6d6cc',60:'#e4dfce',80:'#92bec6',90:'#bdd1c0',95:'#95b6a8'}.items():palette[code]=ImageColor.getrgb(col)
    idx=list(SITES).index(site)
    file=f'data/local-{idx}.webp'
    Image.fromarray(palette[out]).save(file,quality=84)
    return [file,bx,by,width,height]
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:
        values=list(pool.map(make,SITES))
    Path('data/localmaps.js').write_text('const LOCALMAPS='+json.dumps(dict(zip(SITES,values)),ensure_ascii=False)+';',encoding='utf8')

