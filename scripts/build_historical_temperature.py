"""Build sparse historical city temperature snapshots from NASA GIBS MODIS CMG."""
from pathlib import Path
import json, subprocess, tempfile
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(tempfile.gettempdir()) / 'urban-heat-inputs'
YEARS = [2000, 2005, 2010, 2015, 2020]
BOX = (73, 17, 136, 54)
W, H = 1260, 740

def download(year, part, month):
    dest = CACHE / f'historical-{year}-{part}-{month}.png'
    if dest.exists() and dest.stat().st_size > 1000:
        try:
            with Image.open(dest) as im: im.verify()
            return dest
        except Exception: dest.unlink(missing_ok=True)
    url = ('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1'
           f'&REQUEST=GetMap&LAYERS=MODIS_Terra_L3_Land_Surface_Temp_Monthly_{part}'
           f'&TIME={year}-{month:02}-01&SRS=EPSG:4326&BBOX={BOX[0]},{BOX[1]},{BOX[2]},{BOX[3]}'
           f'&WIDTH={W}&HEIGHT={H}&FORMAT=image/png&TRANSPARENT=TRUE')
    tmp=dest.with_suffix('.part');subprocess.run(['curl.exe','-fLsS','--retry','3','--max-time','180',url,'-o',str(tmp)],check=True)
    with Image.open(tmp) as im: im.verify()
    tmp.replace(dest)
    return dest

def colour_lookup():
    import xml.etree.ElementTree as ET
    lookup = np.full(1 << 24, np.nan, dtype=np.float32)
    for e in ET.parse(ROOT/'data/MODIS_Land_Surface_Temp.xml').iter('ColorMapEntry'):
        if 'value' not in e.attrib: continue
        a,b=map(float,e.get('value')[1:-1].split(','))
        if b-a>1: continue
        r,g,bl=map(int,e.get('rgb').split(','))
        lookup[(r<<16)+(g<<8)+bl]=(a+b)/2-273.15
    return lookup

def main():
    centres = json.loads((ROOT/'data/centres-before-names.json').read_text(encoding='utf8'))
    lookup = colour_lookup(); result = {}
    for year in YEARS:
        for tod, part in [('D','Day'),('N','Night')]:
            rasters=[]
            for month in (6,7,8):
                im=np.asarray(Image.open(download(year,part,month)).convert('RGBA')).astype('int32')
                rgb=(im[:,:,0]<<16)+(im[:,:,1]<<8)+im[:,:,2]
                a=lookup[rgb]; a[im[:,:,3]==0]=np.nan; rasters.append(a)
            raster=np.nanmean(rasters,axis=0); values={}
            for c in centres:
                x=int((c['lon']-BOX[0])/(BOX[2]-BOX[0])*W); y=int((BOX[3]-c['lat'])/(BOX[3]-BOX[1])*H)
                values[str(c['id'])]=None if not (0<=x<W and 0<=y<H) or not np.isfinite(raster[y,x]) else round(float(raster[y,x]),2)
            result[f'{year}{tod}']=values
    (ROOT/'data/historical-temperature.js').write_text('const HISTORICAL_TEMPERATURE='+json.dumps(result,separators=(',',':'))+';\n',encoding='utf8')
    print('wrote',ROOT/'data/historical-temperature.js')
if __name__=='__main__': main()
