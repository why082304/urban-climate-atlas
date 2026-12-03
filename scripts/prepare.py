"""Prepare national urban statistics and fine-scale sample windows. Run from project root."""
import datetime, json, os, sqlite3, struct, tempfile, zipfile, re, unicodedata, warnings, math
from pathlib import Path
from collections import defaultdict
import numpy as np, rasterio, shapely
from shapely.ops import transform
from shapely.geometry import Point
from pyproj import Transformer
from rasterio.warp import reproject, Resampling
from rasterio.features import geometry_mask
from rasterio.windows import from_bounds,Window
from scipy.spatial import cKDTree
from download import CACHE,SITES,YEARS
from mapping import xy,overlays
from landcover import SINU,grid
warnings.filterwarnings('ignore',message='Mean of empty slice')
TMP=Path(tempfile.gettempdir())
db=sqlite3.connect(TMP/'GHS_UCDB_GLOBE_R2024A.gpkg'); db.row_factory=sqlite3.Row
toLL=Transformer.from_crs('ESRI:54009','EPSG:4326',always_xy=True)
toSin=Transformer.from_crs('EPSG:4326',SINU,always_xy=True)
pop=rasterio.open(TMP/'chn-pop.tif')
bg={(yr,tod):np.load(CACHE/f'summer-{yr}-{tod}.npy') for yr in YEARS for tod in ['Day','Night']}
labels=dict(zip("Guangzhou Shanghai Beijing Suzhou Shantou Chongqing Wuhan Nanjing Tianjin Hangzhou Shenyang Hefei Chengdu Xi'an Zhengzhou Harbin Taiyuan Changsha Jinan Qingdao Luoyang Nanchang Xiamen Fuzhou Kunming Lanzhou Urumqi Lhasa Shenzhen Ningbo".split(),"广深连绵区 上海 北京 苏锡连绵区 汕头 重庆 武汉 南京 天津 杭州 沈阳 合肥 成都 西安 郑州 哈尔滨 太原 长沙 济南 青岛 洛阳 南昌 厦门 福州 昆明 兰州 乌鲁木齐 拉萨 深圳 宁波".split()))
labels.update({'Hong Kong':'香港','Macau':'澳门','Macao':'澳门','Taipei':'台北'})
provs={'01':'安徽','02':'浙江','03':'江西','04':'江苏','05':'吉林','06':'青海','07':'福建','08':'黑龙江','09':'河南','10':'河北','11':'湖南','12':'湖北','13':'新疆','14':'西藏','15':'甘肃','16':'广西','18':'贵州','19':'辽宁','20':'内蒙古','21':'宁夏','22':'北京','23':'上海','24':'山西','25':'山东','26':'陕西','28':'天津','29':'云南','30':'广东','31':'海南','32':'四川','33':'重庆'}
def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',s).lower() if c.isascii() and c.isalnum())
def safe(x,d=2):
    return round(float(x),d) if np.isfinite(x) else None
def clean(x):
    return np.nan if x is None or x<0 else x
def wkb(blob):
    flag=blob[3]; size=[0,32,48,48,64][(flag>>1)&7]
    return shapely.from_wkb(blob[8+size:])
names=defaultdict(list)
for cc,pr in [('CN',None),('TW','台湾'),('HK','香港'),('MO','澳门')]:
    with zipfile.ZipFile(CACHE/f'{cc}.zip') as z:
        for raw in z.open(cc+'.txt'):
            f=raw.decode('utf8').rstrip().split('\t')
            if f[6]!='P':continue
            lat,lon=map(float,f[4:6])
            alts=f[3].split(','); cn=next((s for s in alts if re.fullmatch(r'[\u4e00-\u9fff]{2,12}',s)),None)
            entry=(lon,lat,pr or provs.get(f[10]),cn)
            for key in {norm(f[1]),norm(f[2])}: names[key].append(entry)
def identify(name,lon,lat):
    near=[(math.hypot((x-lon)*math.cos(math.radians(lat)),y-lat),pr,cn) for x,y,pr,cn in names[norm(name)]]
    if not near:return None,None
    d,pr,cn=min(near,key=lambda t:t[0])
    return (pr,cn) if d<.36 else (None,None)
def tab(t):return 'GHSL_UCDB_THEME_'+t+'_GLOBE_R2024A'
landcodes=[20,30,*range(111,117),*range(121,127)]
cols=','.join(f'l.LU_HEC_{k:03}_2019' for k in landcodes)
rows=db.execute(f"""select g.ID_UC_G0 id,g.GC_UCN_MAI_2025 name,g.geom,g.GC_UCA_KM2_2025 area,g.GC_CNT_GAD_2025 src,h.GH_POP_TOT_2020 pop,r.GR_AVG_GRN_2020 ndvi,{cols} from {tab('GENERAL_CHARACTERISTICS')} g join {tab('GHSL')} h using(ID_UC_G0) join {tab('GREENNESS')} r using(ID_UC_G0) join {tab('LULC')} l using(ID_UC_G0) where g.GC_CNT_GAD_2025 in ('China','Taiwan') order by g.GC_POP_TOT_2025 desc""")
cities=[];shapes={};focusids={}
for rec in rows:
    poly=transform(toLL.transform,wkb(rec['geom']))
    pt=poly.representative_point();lon,lat=pt.x,pt.y
    name=rec['name'];pr,cn=identify(name,lon,lat)
    if rec['src']=='Taiwan':pr='台湾'
    if name=='Guangzhou':pr='广东'
    if name=='Hong Kong':pr='香港'
    key=rec['id'];shapes[key]=poly
    for site,(sx,sy,grp) in SITES.items():
        if poly.covers(Point(sx,sy)):focusids[site]=key
    greens=np.array([clean(rec[f'LU_HEC_{k:03}_2019']) for k in landcodes])
    land=greens.sum()*10000;ghpop=clean(rec['pop']);area=rec['area']
    city=dict(id=key,name=labels.get(name) or cn or name,en=name,prov=pr,xy=xy(lon,lat),lon=safe(lon,4),lat=safe(lat,4),area=area,pop=safe(ghpop,0),per=safe(land/ghpop) if ghpop else None,green=safe(land/(area*1e6)*100),ndvi=safe(rec['ndvi'],3) if rec['ndvi'] is not None and -1<=rec['ndvi']<=1 else None,series={})
    # WorldPop cells are the integration support; centroids define polygon membership.
    win=from_bounds(*poly.bounds,pop.transform)
    win=Window(math.floor(win.col_off),math.floor(win.row_off),math.ceil(win.width)+2,math.ceil(win.height)+2)
    t=pop.window_transform(win); vals=pop.read(1,window=win,boundless=True,fill_value=pop.nodata)
    mask=geometry_mask([poly],vals.shape,t,invert=True)
    rr,cc=np.where(mask)
    if len(rr):
        xx=t.c+(cc+.5)*t.a;yy=t.f+(rr+.5)*t.e
        weights=np.cos(np.radians(yy)); ppl=vals[rr,cc].astype(float);goodp=(ppl>=0)
        br=((54-yy)*20).astype(int);bc=((xx-73)*20).astype(int)
        for (yr,tod),raw in bg.items():
            tv=raw[br.clip(0,739),bc.clip(0,1259)];valid=np.isfinite(tv);v=valid&goodp
            p=ppl[v].sum();hot=tv[v]>=(35 if tod=='Day' else 25);hp=ppl[v][hot].sum()
            cover=weights[valid].sum()/weights.sum()
            loc=tv[valid]; span=np.nan
            if cover>=.7 and len(np.unique(br[valid]*1260+bc[valid]))>=4:
                span=np.quantile(loc,.9)-np.median(loc)
            enough=cover>=.7 and v.sum()>=.7*len(rr) and p>0
            city['series'][str(yr)+tod[0]]=[safe(np.average(loc,weights=weights[valid])) if cover>=.7 else None,safe(span),safe(np.average(tv[v],weights=ppl[v])) if enough else None,safe(hp,0) if enough else None,safe(100*hp/p) if enough else None,safe(cover*100,0)]
    cities.append(city)
byid={c['id']:c for c in cities}
for site,(x,y,g) in SITES.items():
    if site not in focusids:
        nearest=min(shapes,key=lambda k:shapes[k].distance(Point(x,y)))
        if shapes[nearest].distance(Point(x,y))<.06:focusids[site]=nearest
    assert site in focusids,site
    c=byid[focusids[site]];c.setdefault('sites',[]).append(site);c['group']=g
def array(a,d=1):return [safe(v,d) for v in a.flatten()]
def build_site(site):
    lon,lat,group=SITES[site];key=focusids[site]
    shape,t=grid(site);n,m=shape
    cover=np.load(CACHE/f'cover-{site}.npz')
    ys,xs=np.indices(shape);gx=t.c+(xs+.5)*t.a;gy=t.f+(ys+.5)*t.e
    inv=Transformer.from_crs(SINU,'EPSG:4326',always_xy=True)
    lng,latitude=inv.transform(gx,gy)
    coords=[xy(x,y) for x,y in zip(lng.flat,latitude.flat)]
    urban=geometry_mask([transform(toSin.transform,shapes[key])],shape,t,invert=True)
    ppl=np.full(shape,np.nan,dtype='float32')
    reproject(rasterio.band(pop,1),ppl,src_transform=pop.transform,src_crs=pop.crs,src_nodata=pop.nodata,dst_transform=t,dst_crs=SINU,dst_nodata=np.nan,resampling=Resampling.sum)
    result=dict(name=site,group=group,id=key,n=n,m=m,xy=coords,urban=urban.astype(int).flatten().tolist(),pop=array(ppl,0),green=array(cover['green']*100),water=array(cover['water']*100),series={})
    for yr in YEARS:
        items={}
        for h in (0,1):
            for o in json.loads((CACHE/f'{site}-{yr}-{h}.json').read_bytes())['subset']:
                items[o['modis_date'],o['band']]=np.array(o['data']).reshape(shape)
        for tod in ['Day','Night']:
            cube=[]
            for date in sorted({a for a,b in items}):
                raw=items[date,f'LST_{tod}_1km'];qc=items[date,'QC_'+tod]
                keep=(raw>=7500)&((qc&3)<=1)&(((qc>>2)&3)==0)&((qc>>6)<=1)
                cube.append(np.where(keep,raw*.02-273.15,np.nan))
            a=np.array(cube);count=np.isfinite(a).sum(axis=0)
            out=np.where(count>=3,np.nanmean(a,axis=0),np.nan)
            result['series'][str(yr)+tod[0]]=array(out)
    return result
focus={k:build_site(k) for k in SITES}
def save(filename,var,data):
    Path('data/'+filename).write_text('const '+var+'='+json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
save('centres.js','CENTRES',cities);save('windows.js','WINDOWS',focus)
overlays()
print(len(cities),'centres;',len(focus),'windows;')



