"""Package the same offline app as a single HTML and as an editable course submission."""
from pathlib import Path
import base64,html,json,re,zipfile
def read(p):return Path(p).read_text('utf-8-sig')
def uri(path):
    p=Path(path);mime={'.webp':'image/webp','.png':'image/png'}[p.suffix]
    return 'data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode()
def standalone():
    s=read('index.html').replace('<link rel="stylesheet" href="atlas.css">','<style>'+read('atlas.css')+'</style>')
    s=s.replace('href="data/base.webp"','href="'+uri('data/base.webp')+'"')
    assets={p.as_posix():uri(p) for p in Path('data').glob('*.png')}
    for p in Path('data').glob('local-*.webp'):assets[p.as_posix()]=uri(p)
    def inline(m):
        file=m[1];js=read(file)
        if file=='atlas.js':
            js=js.replace("setAttribute('href',k==='density'?", "setAttribute('href',EMBEDDED[k==='density'?").replace("+'-'+(state.tod==='D'?'Day':'Night')+'.png');","+'-'+(state.tod==='D'?'Day':'Night')+'.png']);")
            js=js.replace('ctx.setAttribute(attr,info[i])',"ctx.setAttribute(attr,i===0?EMBEDDED[info[i]]:info[i])")
            js=js.replace('href="DATA.md"',"""href="'+sourceDoc+'" """).replace('href="data/china.jpg"','href="https://www.mfa.gov.cn/ziliao_674904/zgdt/202607/P020260722590998526390.JPG"')
            doc='<!doctype html><meta charset="utf-8"><title>数据说明</title><pre style="white-space:pre-wrap;font:16px/1.8 sans-serif;max-width:95ch;margin:3em auto">'+html.escape(read('DATA.md'))+'</pre>'
            js='const EMBEDDED='+json.dumps(assets)+';const sourceDoc=URL.createObjectURL(new Blob(['+json.dumps(doc,ensure_ascii=False)+'],{type:"text/html;charset=UTF-8"}));\n'+js
        return '<script>'+js.replace('</script','<\\/script')+'</script>'
    s=re.sub(r'<script src="([^"]+)"></script>',inline,s)
    Path('中国城市热环境地图.html').write_text(s,encoding='utf8')
def archive():
    paths=[Path(n) for n in ['index.html','atlas.css','atlas.js','DATA.md','README.md','开发记录.md']]
    paths+=sorted(Path('data').glob('*'))+sorted(Path('scripts').glob('*.py'))
    with zipfile.ZipFile('现代地图学作业.zip','w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for p in paths:z.write(p,p.as_posix())
if __name__=='__main__':standalone();archive()

