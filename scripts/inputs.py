"""Download fixed inputs before running thematic preprocessing."""
from pathlib import Path
import tempfile,subprocess,zipfile
from download import CACHE
TMP=Path(tempfile.gettempdir())
def copy(url,dest):
    if dest.exists(): return
    dest.parent.mkdir(exist_ok=True,parents=True)
    tmp=dest.with_suffix(dest.suffix+'.part')
    subprocess.run(['curl.exe','-fLsS','--retry','2','--max-time','300',url,'-o',str(tmp)],check=True)
    tmp.replace(dest)
if __name__=='__main__':
    zipname='GHS_UCDB_GLOBE_R2024A_V1_2.zip'
    jrc='https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_UCDB_GLOBE_R2024A/GHS_UCDB_GLOBE_R2024A/V1-2/'
    copy(jrc+zipname,TMP/'uc24.zip')
    with zipfile.ZipFile(TMP/'uc24.zip') as z:
        for f in ['GHS_UCDB_GLOBE_R2024A.gpkg','GHS_UCDB_GLOBE_R2024A.pdf']:
            if not (TMP/f).exists():z.extract(f,TMP)
    copy('https://data.worldpop.org/GIS/Population/Global_2000_2020_1km/2020/CHN/chn_ppp_2020_1km_Aggregated.tif',TMP/'chn-pop.tif')
    for cc in ['CN','HK','MO','TW']:copy(f'https://download.geonames.org/export/dump/{cc}.zip',CACHE/f'{cc}.zip')
    copy('https://www.mfa.gov.cn/ziliao_674904/zgdt/202607/P020260722590998526390.JPG',Path('data/china.jpg'))
    copy('https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_Land_Surface_Temp.xml',Path('data/MODIS_Land_Surface_Temp.xml'))
    from PIL import Image
    im=Image.open('data/china.jpg').convert('RGB');im.thumbnail((3400,3400));im.save('data/base.webp',quality=91,method=5)

