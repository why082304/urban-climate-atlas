"""WorldPop density background at ~0.05 degrees; keep unknown pixels transparent."""
from mapping import pixels
from pathlib import Path
import tempfile
import numpy as np,rasterio
from PIL import Image,ImageColor
with rasterio.open(Path(tempfile.gettempdir())/'chn-pop.tif') as s:
    a=s.read(1);h=(a.shape[0]//6)*6;w=(a.shape[1]//6)*6
    a=a[:h,:w];valid=(a>=0)
    lat=s.transform.f+(np.arange(h)+.5)*s.transform.e
    area=(111.195/120)**2*np.cos(np.radians(lat))
    reshape=lambda a:a.reshape(h//6,6,w//6,6).sum(axis=(1,3))
    tot=reshape(np.where(valid,a,0))
    land=reshape(valid*area[:,None]);density=tot/np.where(land>0,land,np.nan)
    lon,lt,frame=pixels()
    col=np.floor((lon-s.transform.c)/(6*s.transform.a)).astype(int)
    row=np.floor((lt-s.transform.f)/(6*s.transform.e)).astype(int)
    inside=frame&(col>=0)&(row>=0)&(col<w//6)&(row<h//6)
    v=density[row.clip(0,h//6-1),col.clip(0,w//6-1)]
    cs=np.array([ImageColor.getrgb(c) for c in ['#e3efea','#c6dfd6','#a1cec3','#75b4b1','#508f9b','#376a84','#274962']])
    out=np.zeros((*row.shape,4),dtype='uint8');out[:,:,:3]=cs[np.digitize(v,[1000,2500,5000,7500,10000,15000])];out[:,:,3]=np.where(inside&np.isfinite(v),255,0)
    Image.fromarray(out).save('data/population.png')


