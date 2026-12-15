"""Local public report reader. No third-party dependencies, no game integration."""
import sys, json, os, re, time, html, webbrowser
from pathlib import Path
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen, Request

ROOT = Path(__file__).resolve().parent
DATA = ROOT/'reports.json'
OUT = ROOT/'Oxygen.html'
MAP = 'https://rf4map.ru/'
TG = 'https://t.me/s/rr4pepper'
FT = 'https://rr4farmtrof.com/pages/knowledge-base/fish-weight.php'
SEA = 'Норвежское море'
names = dict(норвежское=SEA, море=SEA, острог='Старый Острог', тунгуска='Нижняя Тунгуска',
             архипелаг='Ладожский архипелаг', донец='Северский Донец', лажожское='Ладожское озеро',
             ладожское='Ладожское озеро', медвежье='Медвежье')
def lake(n):
    n = re.sub(r'^(?:оз|р)\.\s*','',n.strip()).replace('Ладожское оз.', 'Ладожское озеро')
    return names.get(n.lower(),n[:1].upper()+n[1:])

def plain(s):
    return ' '.join(html.unescape(re.sub('<[^>]+>', ' ', s)).split())

def stamp(t):
    d=datetime.fromisoformat(t)
    return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp())

def stream(s):
    return ''.join(json.loads(m)[1] for m in re.findall(r'<script>self\.__next_f\.push\((\[1,.*?\])\)</script>',s))

def values(s,key):
    for m in re.finditer('"'+key+'":',s):
        try: yield json.JSONDecoder().raw_decode(s,m.end())[0]
        except ValueError: continue

def points(s):
    for d in values(stream(s),'cluster'):
        zone=d.get('zone') or {}
        title={'PIT':'Яма ','BANK':'Банка '}.get(zone.get('kind'),'')+zone.get('name','')
        xy=f"{round(d['positionX'])}:{round(d['positionY'])}"
        for p in d.get('recentPosts',[]):
            fish=(p.get('fish') or {}).get('name','')
            note=(p.get('notes') or '')[:220]
            if not fish and not note: continue
            yield dict(id='m'+str(p['id']),url=MAP+'points/'+str(d['id']),src='RF4MAP',
              t=stamp(p['createdAt']),lake=lake(d['locationName']),fish=fish,xy=xy,
              spot=title,clip=p.get('clip') or '',bait=(p.get('bait') or {}).get('name',''),
              note=note,farm=bool(re.search('фарм|серебр|серы',note,re.I)),rare=bool(re.search(r'\bсиняк\b|редкий трофей',note,re.I)))

def pepper(s):
    for mid,raw in re.findall(r'data-post="rr4pepper/(\d+)"(.*?)(?=data-post="|$)',s,re.S):
        dt=re.search('datetime="([^"]+)',raw)
        body=re.search('tgme_widget_message_text[^>]*>(.*?)</div>',raw,re.S)
        if not (dt and body):continue
        txt=plain(body[1]).split('✍')[0]
        m=re.search(r'#(\w+)@rr4pepper(.*?)📌(.*)',txt)
        if not m:continue
        tag,title,rest=m.groups()
        location=re.split('[👤💬💧]',rest)[0].strip()
        xy=re.search(r'\b(\d{1,4})\s*:\s*(\d{1,4})\b',location)
        clip=re.search(r'клипс\w*\s*(\d+(?:[-–]\d+)?)',location,re.I)
        note=rest.partition('💬')[2].strip()
        farm='фарм' in title.lower() or '💰' in title
        fish=re.sub(r'[^а-яА-ЯёЁa-zA-Z0-9 ,()-]+',' ',title).strip()
        fish=re.sub(r'\s+[хxХX]\s*\d+.*','',fish).strip()
        if farm:note=fish+' · '+note;fish=''
        spot=re.sub(r'(?:Точка\s*)?\d+\s*:\s*\d+|клипс\w*\s*\d+(?:[-–]\d+)?\s*м?\b','',location,flags=re.I).strip(', .')
        yield dict(id='p'+mid,src='Перчик',url='https://t.me/rr4pepper/'+mid,t=stamp(dt[1]),
          lake=lake(tag),fish=fish[:80],xy=':'.join(xy.groups()) if xy else '',spot=spot[:115],
          clip=clip[1] if clip else '',bait='',note=note[:220].strip(' ·'),farm=farm,
          rare=bool(re.search('синяк|редкий трофей',title,re.I)))

def weights(s):
    for part in html.unescape(s).split('<h3 class="fw4-name">')[1:]:
        part=part.split('</article>')[0]
        val=re.findall(r'<dt>(?:Трофей|Редкий трофей)</dt><dd>([\d, .]+) -',part)
        waters=re.findall('class="fw4-water">([^<]+)',part)
        if len(val)>=2:yield [plain(part.split('</h3>')[0]),*[float(v.replace(' ','').replace(',','.')) for v in (val[0],val[-1])],list(map(lake,waters))]

def stats(s):
    for row in re.findall(r'<tr\b.*?</tr>',s,re.S):
        cols=[plain(c).replace(' кг','') for c in re.findall(r'<td\b.*?>(.*?)</td>',row,re.S)[:5]]
        if len(cols)==5:
            try:yield [cols[0],lake(cols[1]),int(cols[2].replace(' ','')),float(cols[3]),float(cols[4])]
            except ValueError:continue

def zones(s):
    for z in next(values(stream(s),'zones')):
        if z['kind'] in ('BANK','PIT'):
            yield [z['label'],round(z['centerX']),round(z['centerY']),z['kind']]

def species(s):
    for d in next(values(stream(s),'fishByLocation')):
        yield [d['name'],[b['name'] for b in d.get('baits',[])[:6]]]

def get(url):
    with urlopen(Request(url,headers={'User-Agent':'OxygenRF4/1.0 (personal public report reader)'}),timeout=10) as res:
        return res.read(6000000).decode('utf8')

def save(path,s):
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(s,'utf8')
    os.replace(tmp,path)

def build(d):
    data=json.dumps(d,ensure_ascii=False,separators=(',',':'))
    page=(ROOT/'app.html').read_text('utf8').replace('/*STYLE*/',(ROOT/'style.css').read_text('utf8')).replace('/*SCRIPT*/',(ROOT/'app.js').read_text('utf8'))
    assert '/*DATA*/' in page
    save(OUT,page.replace('/*DATA*/',data.replace('<',r'\u003c')))
    save(DATA,data)

def update(d):
    now=int(time.time())
    status=d.setdefault('sources',{})
    old={r['id']:r for r in d.get('rows',[])}
    errors=[]
    def load(key,url):
        return get(url)
    def feed(k):
        rows=[]
        try:
            if k=='Перчик':
                before=''
                for i in range(15):
                    if i:time.sleep(1)
                    s=load('t'+str(i),TG+before)
                    ids=re.findall('data-post="rr4pepper/([0-9]+)',s)
                    if not ids:break
                    found=list(pepper(s));rows.extend(found)
                    if any('p'+x in old for x in ids) or before=='?before='+ids[0]:break
                    before='?before='+ids[0]
            elif k=='RF4MAP':
                for i in range(1,4):
                    if i>1:time.sleep(1)
                    s=load('mp' if i==1 else 'm'+str(i),MAP+'points'+('' if i==1 else '?page='+str(i)))
                    part=list(points(s));rows.extend(part)
                    if not part or min(p['t'] for p in part)>now:break
                    if all(p['id'] in old or p['t']<now-7*86400 for p in part):break
            else:
                if k=='Море':
                    s=load('sea',MAP+'location/17')
                    z=list(zones(s));sp=list(species(s))
                    if not z:raise ValueError()
                    d.update(zones=z,sea=sp)
                else:
                    key,link,parser=('w',FT,weights) if k=='ФармТроф' else ('stats',MAP+'statistics',stats)
                    vals=list(parser(load(key,link)))
                    if len(vals)<10:raise ValueError()
                    d[key]=vals
            if k in ('Перчик','RF4MAP') and not rows:raise ValueError()
            status[k]=now
        except Exception as exc:
            errors.append(k)
            print(k,'— нет полного обновления',type(exc).__name__)
        return rows
    keys=['RF4MAP','Перчик','Рекорды','Море','ФармТроф']
    keys=[k for k in keys if now-status.get(k,0)>(86400 if k in ('Море','ФармТроф') else 300) or k in d.get('errors',[])]
    with ThreadPoolExecutor(4) as pool:
        for batch in pool.map(feed,keys):
            for r in batch:
                if now-32*86400<r['t']<=now+120:old[r['id']]=r
    d['rows']=sorted((r for r in old.values() if r['src'] in errors or r['t']>now-32*86400),key=lambda x:-x['t'])
    d['errors']=errors
    d['asof']=max([status.get(k,0) for k in ['RF4MAP','Перчик']]+[d.get('asof',0)])
    if not d['rows']:raise ValueError('Нет отчётов')
    print(len(d['rows']),'записей',len(d.get('stats',[])),'строк рейтинга',len(d.get('w',[])),'порогов',errors)
    build(d)

if __name__=='__main__':
    d=json.loads(DATA.read_text('utf8')) if DATA.exists() else {}
    if '--build' in sys.argv:build(d)
    else:
        print('Обновляю открытые отчёты. Обычно до 30 секунд…',flush=True)
        try:update(d)
        except Exception as exc:
            if not OUT.exists():raise
            print('Открываю последнюю сводку.',exc)
    if '--open' in sys.argv:webbrowser.open(OUT.as_uri())

