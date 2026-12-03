"""Resolve Chinese labels using GeoNames aliases and geographic proximity.

Nearby-place descriptions are explicitly distinguished from matched names.
Run from the project root with numpy, scipy and opencc installed.
"""
import json, os, re, zipfile, unicodedata, csv
from pathlib import Path
from collections import defaultdict, Counter
import numpy as np
from scipy.spatial import cKDTree
from opencc import OpenCC

cc = OpenCC('t2s')
def norm(s):
    s = re.sub(r'\b(city|district|county|new area)\b', '', s.lower())
    return ''.join(c for c in unicodedata.normalize('NFKD', s) if c.isascii() and c.isalnum())
def chinese(s):
    options = [cc.convert(x) for x in s.split(',') if re.fullmatch(r'[\u4e00-\u9fff·]{2,30}', x)]
    return options[0] if options else None
def xyz(lon, lat):
    lon, lat = np.radians(lon), np.radians(lat)
    return [np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)]

path = Path('data/centres.js')
original = path.read_text('utf-8-sig')
backup = Path('data/centres-before-names.json')
if not backup.exists():
    backup.write_text(original.split('=', 1)[1].strip().rstrip(';'), encoding='utf8')
centres = json.loads(backup.read_text('utf8'))
records = []
byname = defaultdict(list)
admins = {}
for country in ['CN', 'TW', 'HK', 'MO']:
    archive = Path(os.environ['TEMP'])/'urban-heat-inputs'/f'{country}.zip'
    with zipfile.ZipFile(archive) as z:
        for raw in z.open(country+'.txt'):
            f = raw.decode('utf8').rstrip().split('\t')
            cn = chinese(f[3]) or chinese(f[1])
            if not cn:
                continue
            if f[7] in ['ADM1','ADM2','ADM3']:
                admins[(country, f[10], f[11], f[12], f[7])] = cn
            if f[6] not in ['P', 'A']:
                continue
            rec = dict(name=cn, lon=float(f[5]), lat=float(f[4]), source=f'https://www.geonames.org/{f[0]}/', country=country, a1=f[10], a2=f[11], a3=f[12])
            idx = len(records)
            records.append(rec)
            for n in {norm(f[1]), norm(f[2])}:
                byname[n].append(idx)
points = np.array([xyz(r['lon'], r['lat']) for r in records])
tree = cKDTree(points)
audit = []
for c in centres:
    if re.fullmatch(r'[\u4e00-\u9fff·（）()—\-]+', c['name']):
        continue
    p = np.array(xyz(c['lon'], c['lat']))
    ids = byname.get(norm(c['en']), [])
    ranked = sorted((float(np.linalg.norm(points[i]-p)*6371), i) for i in ids)
    if ranked and ranked[0][0] <= 15:
        distance, idx = ranked[0]
        method = '原名与附近中文别名匹配'
        label = records[idx]['name']
    else:
        chord, idx = tree.query(p)
        distance = float(chord*6371)
        method = '附近地名描述，原名待核实'
        label = records[idx]['name']+'附近城市中心'
    r = records[idx]
    province = admins.get((r['country'],r['a1'],'','','ADM1'))
    if r['country'] in ['TW','HK','MO']:
        province = {'TW':'台湾省','HK':'香港特别行政区','MO':'澳门特别行政区'}[r['country']]
    county = admins.get((r['country'],r['a1'],r['a2'],r['a3'],'ADM3'))
    parent = county or admins.get((r['country'],r['a1'],r['a2'],'','ADM2'))
    context = '·'.join(dict.fromkeys(v for v in [province,parent] if v))
    if context:
        label += '（'+context+'）'
    audit.append(dict(id=c['id'], original=c['name'], name=label, longitude=c['lon'],latitude=c['lat'], method=method, reference_name=r['name'], distance_km=round(distance,2), source=r['source']))
    c['name'] = label
    c['nameMatch'] = method
    c['nameSource'] = r['source']
    if not c.get('prov') and province:
        c['prov'] = province
path.write_text('const CENTRES='+json.dumps(centres,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
with open('data/地名核对记录.csv','w',encoding='utf-8-sig',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(audit[0]))
    writer.writeheader(); writer.writerows(audit)
print(Counter(a['method'] for a in audit))
print('Farthest references', sorted([(a['distance_km'],a['name']) for a in audit],reverse=True)[:8])

