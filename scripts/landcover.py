"""Read just the ESA WorldCover pixels intersecting each MODIS sample."""
from download import CACHE,SITES
from concurrent.futures import ThreadPoolExecutor
import math,json
import numpy as np,rasterio
from rasterio.merge import merge
from rasterio.warp import transform_bounds,reproject,Resampling
from rasterio.transform import from_origin
from rasterio.windows import from_bounds,Window
SINU='+proj=sinu +R=6371007.181 +units=m +no_defs'
def grid(name):
    d=json.loads((CACHE/f'{name}-2024-0.json').read_bytes())
    n,m=d['nrows'],d['ncols']
    s=d['cellsize'];x=float(d['xllcorner']);y=float(d['yllcorner'])
    return (n,m),from_origin(x,y+n*s,s,s)
def cover(name):
    dest=CACHE/f'cover-{name}.npz'
    if dest.exists(): return
    shape,t=grid(name)
    bounds=transform_bounds(SINU,'EPSG:4326',*rasterio.transform.array_bounds(*shape,t))
    w,s,e,n=bounds
    datasets=[]
    try:
        for lat in range(math.floor(s/3)*3, math.floor(n/3)*3+1,3):
            for lon in range(math.floor(w/3)*3,math.floor(e/3)*3+1,3):
                tile=f'N{lat:02}E{lon:03}'
                u=f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif'
                datasets.append(rasterio.open('/vsicurl/'+u))
        arr,src=merge(datasets,bounds=bounds)
        result={}
        for key,ids in [('green',[10,20,30]),('water',[80]),('built',[50])]:
            mask=np.where(arr[0]==0,-9999,np.isin(arr[0],ids).astype('float32'))
            out=np.full(shape,np.nan,dtype='float32')
            reproject(mask,out,src_transform=src,src_crs='EPSG:4326',src_nodata=-9999,dst_transform=t,dst_crs=SINU,dst_nodata=np.nan,resampling=Resampling.average)
            result[key]=out
        np.savez(dest,**result)
    finally:
        for ds in datasets: ds.close()
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures={k:pool.submit(cover,k) for k in SITES}
        for k,f in futures.items():
            try: f.result();print(k,'ok',flush=True)
            except Exception as e: print(k,type(e).__name__,str(e)[:150],flush=True)

