"""Cross-check original names against Chinese administrative names and nearby coordinates."""
import json, csv, os, re, math
from pathlib import Path
from collections import defaultdict,Counter
from pypinyin import lazy_pinyin

source='https://github.com/Sanotsu/regional-coordinates-of-China/blob/master/pcas-data/pcas-code-with-coordinates.json'
rows=json.loads((Path(os.environ['TEMP'])/'chinese-coords.json').read_text('utf8'))
lookup=defaultdict(list)
parents={str(r['code']):r for r in rows if r.get('level') in [1,2,3]}
for r in rows:
    if not r.get('lng') or not r.get('lat'):continue
    if r.get('level')==4:
        parent=parents.get(str(r['code'])[:6])
        if parent and parent.get('lng') and math.hypot((float(r['lng'])-float(parent['lng']))*math.cos(math.radians(float(r['lat']))),float(r['lat'])-float(parent['lat']))*111.2>100:
            continue
    name=r['name']
    variants={name,re.sub(r'(街道办事处|街道|新区|自治县|县|市|区|镇|乡)$','',name)}
    if '自治' in name:
        variants.add(re.split(r'(?:土家族|苗族|彝族|哈尼族|回族|土族|壮族|瑶族|黎族|傣族|布依族|蒙古族|侗族|满族)',name)[0])
    for v in variants:
        lookup[''.join(lazy_pinyin(v))].append(r)
path=Path('data/centres.js')
data=json.loads(path.read_text('utf8').split('=',1)[1].strip().rstrip(';'))
audit=list(csv.DictReader(open('data/地名核对记录.csv',encoding='utf-8-sig')))
byid={int(a['id']):a for a in audit}
for c in data:
    if c['id'] not in byid:continue
    a=byid[c['id']]
    original=re.sub(r'\b(city|district|county|new area|township|town|subdistrict)\b','',c['en'].lower())
    original=re.sub('[^a-z]','',original)
    candidates=lookup.get(original,[])
    if c.get('prov'):
        expected=c['prov'].replace('省','').replace('市','')
        matching=[r for r in candidates if expected in r['mergeName'].split(',')[0]]
        if matching:candidates=matching
    near=sorted(((math.hypot((float(r['lng'])-c['lon'])*math.cos(math.radians(c['lat'])),float(r['lat'])-c['lat'])*111.2,r) for r in candidates),key=lambda x:x[0])
    if not near or near[0][0]>12:continue
    dist,r=near[0]
    parts=list(dict.fromkeys(x for x in r['mergeName'].split(',') if x not in ['市辖区','县'] and x!=r['name']))
    label=r['name']+'（'+'·'.join(parts)+'）'
    method='中文行政地名与原名、邻近坐标交叉匹配'
    c.update(name=label,nameMatch=method,nameSource=source)
    a.update(name=label,method=method,reference_name=r['name'],distance_km=round(dist,2),source=source)
path.write_text('const CENTRES='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
with open('data/地名核对记录.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=audit[0].keys());w.writeheader();w.writerows(audit)
print(Counter(a['method'] for a in audit))

