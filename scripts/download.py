"""Cache NASA ORNL subsets and WorldPop in a local processing directory."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import json, os, subprocess, sys, tempfile

CACHE = Path(tempfile.gettempdir()) / 'urban-heat-inputs'
CACHE.mkdir(exist_ok=True)
SITES = {
 '北京':(116.40,39.90,'京津冀'), '天津':(117.20,39.13,'京津冀'),
 '上海':(121.47,31.23,'长三角'), '南京':(118.79,32.06,'长三角'),
 '广州':(113.26,23.13,'粤港澳'), '深圳':(114.06,22.54,'粤港澳'),
 '成都':(104.07,30.67,'成渝'), '重庆':(106.55,29.56,'成渝'),
 '武汉':(114.30,30.59,'长江中游'), '长沙':(112.94,28.23,'长江中游'),
 '郑州':(113.63,34.75,'中原'), '洛阳':(112.45,34.62,'中原'),
 '济南':(117.00,36.66,'山东半岛'), '青岛':(120.38,36.07,'山东半岛'),
 '西安':(108.94,34.26,'其他')}
YEARS = [2021,2022,2023,2024,2025]
def fetch(job):
    name,year,half=job
    dest=CACHE/f'{name}-{year}-{half}.json'
    if dest.exists(): return
    lon,lat,_=SITES[name]
    first=dt.date(year,6,1).timetuple().tm_yday
    last=dt.date(year,8,31).timetuple().tm_yday
    dates=[d for d in range(1,366,8) if first <= d <= last]
    dates=dates[:6] if half==0 else dates[6:]
    url=(f'https://modis.ornl.gov/rst/api/v1/MOD11A2/subset?latitude={lat:.2f}&longitude={lon:.2f}'
         f'&startDate=A{year}{dates[0]:03}&endDate=A{year}{dates[-1]:03}&kmAboveBelow=8&kmLeftRight=8')
    tmp=dest.with_suffix('.part')
    r=subprocess.run(['curl.exe','-fLsS','--retry','2','--max-time','90',url,'-o',str(tmp)])
    if r.returncode==0:
        try:
            data=json.loads(tmp.read_bytes())
            assert len({i['modis_date'] for i in data['subset']})==len(dates)
            tmp.replace(dest)
            return
        except (AssertionError,KeyError,TypeError,ValueError): pass
    print('Missing',name,year,half,flush=True)
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(fetch,[(n,y,h) for y in YEARS for n in SITES for h in (0,1)]))


