"""Create a static gh-pages payload without local tools or intermediate source data."""
from pathlib import Path
import shutil
import html
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'dist'
OUTPUT.mkdir(exist_ok=True)
FILES = ['index.html', 'style.css', 'globe.js', 'site-config.js', 'basemaps.js', '.nojekyll',
         'index-flat.html', 'atlas.css', 'atlas.js', 'DATA.md']
DATA = ['centres.js', 'windows.js', 'localmaps.js', 'parks.js', 'china.jpg',
        'base.webp', 'population.png', '地名核对记录.csv']
sources = [ROOT / name for name in FILES]
sources += [ROOT / 'data' / name for name in DATA]
sources += sorted((ROOT / 'data').glob('land-*.png'))
sources += sorted((ROOT / 'data').glob('local-*.webp'))
for source in sources:
    target = OUTPUT / source.relative_to(ROOT)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)

# GitHub Pages serves Markdown as a file when Jekyll is disabled.
documentation = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>数据来源与指标说明</title><style>body{max-width:1000px;margin:32px auto;padding:0 20px;background:#f5f4ed;color:#213d32}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:15px/1.8 sans-serif}a{color:#24644c}</style><a href="./">返回地图</a><pre>'
documentation += html.escape((ROOT / 'DATA.md').read_text('utf-8-sig')) + '</pre></html>'
(OUTPUT / 'data-notes.html').write_text(documentation, encoding='utf8')
for filename in ['index.html', 'atlas.js']:
    target = OUTPUT / filename
    target.write_text(target.read_text('utf-8-sig').replace('href="DATA.md"', 'href="data-notes.html"'), encoding='utf8')
with zipfile.ZipFile(ROOT / 'gh-pages.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for source in sources:
        relative = source.relative_to(ROOT)
        archive.write(OUTPUT / relative, relative.as_posix())
    archive.write(OUTPUT / 'data-notes.html', 'data-notes.html')
print('Prepared dist/ and gh-pages.zip')
