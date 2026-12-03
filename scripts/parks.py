"""Query OSM park polygons, compute nearest polygon distances in metres, and export."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
import subprocess,json,math,gzip
import numpy as np,shapely
from shapely.geometry import shape,box
from pyproj import Transformer
from landcover import grid,SINU
from download import SITES,CACHE
from mapping import project,PARAM
URL='https://services-ap1.arcgis.com/iA7fZQOnjY9D67Zx/arcgis/rest/services/OSM_AS_Leisure/FeatureServer/0/query'
def parkset(name):
    shape0,t=grid(name);n,m=shape0
    rr,cc=np.indices(shape0)
    inv=Transformer.from_crs(SINU,'EPSG:4326',always_xy=True)
    lon,lat=inv.transform(t.c+(cc+.5)*t.a,t.f+(rr+.5)*t.e)
    # Search beyond the window edge. Include polygons intersecting the envelope.
    bounds=[lon.min()-.12,lat.min()-.10,lon.max()+.12,lat.max()+.10]
    cursor=0;items=[]
    while True:
        dest=CACHE/f'osm-{name}-{cursor}.geojson'
        if not dest.exists():
            q=dict(f='geojson',where="leisure = 'park' AND (access IS NULL OR access NOT IN ('private','no'))",geometry=','.join(map(str,bounds)),geometryType='esriGeometryEnvelope',inSR=4326,outSR=4326,outFields='objectid,osm_id2,name,access',returnGeometry='true',orderByFields='objectid ASC',resultOffset=cursor,resultRecordCount=300)
            subprocess.run(['curl.exe','-fLsS','--max-time','90','--retry','2',URL+'?'+urlencode(q),'-o',str(dest)],check=True)
        page=json.loads(dest.read_bytes());batch=page['features'];items+=batch
        if len(batch)<300:break
        cursor+=len(batch)
    lng,lt,_=SITES[name];local=Transformer.from_crs('EPSG:4326',f'+proj=aeqd +lat_0={lt} +lon_0={lng} +datum=WGS84',always_xy=True)
    equal=Transformer.from_crs('EPSG:4326',f'+proj=laea +lat_0={lt} +lon_0={lng} +datum=WGS84',always_xy=True)
    geometries=[];records=[];outline=box(lon.min()-.04,lat.min()-.04,lon.max()+.04,lat.max()+.04)
    for item in items:
        if not item.get('geometry'):continue
        poly=shapely.make_valid(shape(item['geometry']))
        if poly.is_empty:continue
        g=shapely.transform(poly,local.transform,interleaved=False)
        geometries.append(g)
        area=shapely.transform(poly,equal.transform,interleaved=False).area/10000
        p=item['properties'];paths=[]
        if poly.intersects(outline):
            simple=poly.simplify(.00015).intersection(outline)
            for part in shapely.get_parts(simple):
                if part.geom_type!='Polygon':continue
                for ring in [part.exterior,*part.interiors]:
                    coords=np.asarray(ring.coords);x,y=project(coords[:,0],coords[:,1],PARAM)
                    paths.append('M'+'L'.join(f'{a:.3f},{b:.3f}' for a,b in zip(x,y))+'Z')
        records.append([p.get('name') or '未命名公园',str(p['osm_id2']),round(area,2),''.join(paths)])
    tree=shapely.STRtree(geometries);points=shapely.points(*local.transform(lon.flatten(),lat.flatten()))
    idx=tree.nearest(points)
    distances=shapely.distance(points,np.array(geometries,dtype=object)[idx])/1000
    return dict(parks=records,distance=distances.round(2).tolist(),nearest=idx.tolist()),items
if __name__=='__main__':
    result={};unique={}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for name,(r,items) in zip(SITES,pool.map(parkset,SITES)):
            result[name]=r
            for f in items:unique[f['properties']['objectid']]=f
            print(name,len(items),flush=True)
    Path('data/parks.js').write_text('const PARKS='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';',encoding='utf8')
    with gzip.open('data/osm-parks.geojson.gz','wt',encoding='utf8') as f:json.dump({'type':'FeatureCollection','features':list(unique.values())},f,ensure_ascii=False,separators=(',',':'))

