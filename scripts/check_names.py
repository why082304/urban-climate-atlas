"""Check that the name update does not alter measurements or geometry."""
import json,re,csv
from pathlib import Path
original=json.loads(Path('data/centres-before-names.json').read_text('utf8'))
current=json.loads(Path('data/centres.js').read_text('utf8').split('=',1)[1].strip().rstrip(';'))
assert len(original)==len(current)==1995
for old,new in zip(original,current):
    assert old['id']==new['id']
    for field in ['series','lon','lat','xy','area','pop','per','green','ndvi']:
        assert old.get(field)==new.get(field),(old['id'],field)
    assert re.fullmatch(r'[\u3400-\u9fff·（）()—\-]+',new['name']),new['name']
assert next(c for c in current if c['en']=='Binhai New Area')['name']=='滨海新区（天津市）'
print('PASS: 1,995 Chinese labels; original measurements and coordinates preserved.')
