"""Fetch MOD11C3 cartographic product and decode the published interval colours."""
from download import CACHE,YEARS
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess,xml.etree.ElementTree as ET
import numpy as np
from PIL import Image
BOX=(73,17,136,54)
W,H=1260,740
def get(job):
    year,part,month=job
    dest=CACHE/f'gibs-{year}-{part}-{month}.png'
    for attempt in range(4):
        if dest.exists() and dest.read_bytes()[:4]==b'\x89PNG': break
        url=('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap'
             f'&LAYERS=MODIS_Terra_L3_Land_Surface_Temp_Monthly_{part}&TIME={year}-{month:02}-01'
             f'&SRS=EPSG:4326&BBOX=73,17,136,54&WIDTH={W}&HEIGHT={H}&FORMAT=image/png&TRANSPARENT=TRUE&attempt={attempt}')
        subprocess.run(['curl.exe','-fLsS','--retry','2','--max-time','60',url,'-o',str(dest)],check=True)
    im=Image.open(dest).convert('RGBA')
    assert im.size==(W,H)
    a=np.asarray(im).astype('int32')
    rgb=(a[:,:,0]<<16)+(a[:,:,1]<<8)+a[:,:,2]
    out=lookup[rgb]
    out[a[:,:,3]==0]=np.nan
    return out
lookup=np.full(1<<24,np.nan,dtype=np.float32)
for e in ET.parse('data/MODIS_Land_Surface_Temp.xml').iter('ColorMapEntry'):
    if 'value' not in e.attrib: continue
    a,b=map(float,e.get('value')[1:-1].split(','))
    if b-a>1: continue
    r,g,bl=map(int,e.get('rgb').split(','))
    lookup[(r<<16)+(g<<8)+bl]=(a+b)/2-273.15
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=4) as pool:
        for year in YEARS:
            for part in ['Day','Night']:
                a=np.mean(list(pool.map(get,[(year,part,m) for m in (6,7,8)])),axis=0)
                np.save(CACHE/f'summer-{year}-{part}.npy',a)
                print(year,part,np.isfinite(a).sum(),flush=True)


