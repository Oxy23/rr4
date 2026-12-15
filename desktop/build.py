import html,os,subprocess,shutil,sys,json
from pathlib import Path
from PIL import Image,ImageDraw
base=Path(__file__).resolve().parent
root=base.parent
out=root/'Oxygen Desktop'
app=out/'app'
app.mkdir(parents=True,exist_ok=True)
wv=root/'.probe/wv2'
for src in [wv/'lib/net462/Microsoft.Web.WebView2.WinForms.dll',wv/'lib/net462/Microsoft.Web.WebView2.Core.dll',wv/'runtimes/win-x64/native/WebView2Loader.dll',wv/'LICENSE.txt',wv/'NOTICE.txt']:
    if src.is_file():
        shutil.copyfile(src,out/src.name)
    elif not (out/src.name).is_file():
        raise FileNotFoundError(f'Restore {out/src.name} from Git or unpack Microsoft.Web.WebView2 1.0.2903.40 into {wv}')
shutil.copyfile(base/'snapshot.json',app/'snapshot.json')
shutil.copyfile(base/'guide.txt',out/'Справка.txt')
shutil.copyfile(base/'sources.txt',out/'Источники.txt')
s=(root/'app.html').read_text('utf8')
s=s.replace('OXYGEN','Oxygen').replace('РУССКАЯ РЫБАЛКА 4','Desktop').replace('stroke="#62e6c6"','stroke="currentColor"').replace('Ур. 40　 /　Снасти и данные ↗','Ур. 40 · Мои снасти')
s=s.replace("img-src data:;", "img-src data: https://albums.oxygen.example https://*.telesco.pe https://*.telegram-cdn.org https://*.vkuserphoto.ru https://*.userapi.com;")
s=s.replace('<footer>',"""<footer><button id="guideButton" onclick="help()">Как пользоваться</button><small>Автообновление каждые 30 мин</small><small id="status" aria-live="polite"></small>""")
s=s.replace('<small id="cap"></small><h1 id="title"></h1>','<h1 id="title"></h1><small id="cap"></small>').replace('<button onclick="about()" id="update"></button>','<div class="cmds"><button onclick="about()" id="update"></button><button onclick="sync()" id="sync">Обновить</button></div>')
guide=(base/'guide.txt').read_text('utf8').strip()
details=(base/'sources.txt').read_text('utf8').strip()
(out/'Справка.txt').write_text(guide+'\n\n'+details+'\n','utf8')
parts=[]
for section in guide.split('\n\n')[2:]:
    title,*lines=section.splitlines()
    parts.append('<h3>'+html.escape(title)+'</h3>'+''.join('<p>'+html.escape(line)+'</p>' for line in lines))
s=s.replace('<dialog id="modal">','<template id="guide">'+''.join(parts)+'</template><dialog id="modal">')
s=s.replace('<button onclick="about()"><b>OxyGen1um</b><small>Ур. 40 · Мои снасти</small></button>',
 '<button onclick="nav(6)" aria-label="Открыть профиль"><b id="guide-nick">Мой профиль</b><small id="guide-level">Локальный мини-гайд</small></button>')
s=s.replace('/*STYLE*/','\n'.join(path.read_text('utf8') for path in [root/'style.css',base/'theme.css',base/'mini-guide.css']))
catalog_file=base/'guide-catalog.json'
catalog=json.loads(catalog_file.read_text('utf8')) if catalog_file.is_file() else {}
reel_sizes=json.loads((base/'guide-reel-sizes.json').read_text('utf8'))
reel_prefix='https://rf4map.ru/gear/reels/'
for item in catalog.get('items',[]):
    if item.get('role')=='reel' and item.get('source','').startswith(reel_prefix):
        size=reel_sizes.get(item['source'][len(reel_prefix):])
        if size:
            item['size']=size

catalog_js=json.dumps(catalog,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
s=s.replace('/*SCRIPT*/','const guideCatalogData='+catalog_js+';\n'+'\n'.join((base/name).read_text('utf8') for name in
    ('core.js','mini-guide-model.js','guide-reference.js','mini-guide.js','recent-points.js','shell.js')))
s=s.replace('/*DATA*/',(base/'snapshot.json').read_text('utf8').replace('<',r'\u003c'))
(app/'index.html').write_text(s,'utf8')
im=Image.new('RGBA',(256,256))
d=ImageDraw.Draw(im)
d.rounded_rectangle((4,4,252,252),radius=56,fill='#1a1a18')
d.ellipse((36,36,220,220),outline='#e3c28a',width=14)
import math
for h in (136,167):
 d.line([(x,h+12*math.sin((x-127)/25)) for x in range(50,207)],fill='#e3c28a',width=13)
d.line((130,45,130,86),fill='#e3c28a',width=12)
d.arc((125,65,161,101),0,180,fill='#e3c28a',width=10)
im.save(base/'oxygen.ico',sizes=[(x,x) for x in [16,24,32,48,64,128,256]])
if '--ui' not in sys.argv:
 subprocess.run([r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/out:Oxygen.exe','/win32icon:'+str(base/'oxygen.ico'),'/reference:Microsoft.Web.WebView2.Core.dll','/reference:Microsoft.Web.WebView2.WinForms.dll',str(base/'Oxygen.cs')],cwd=out,check=True)
