"""Downloads ordinary public pages for the local desktop cache."""
import sys,os,time,json,re,html
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import oxygen as core
from urllib.parse import quote
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError
from urllib.parse import urlsplit
from threading import Lock
from fishing import images,album,posts,enrich,apply_verified
base=Path(__file__).resolve().parent
cache=base.parent/'.probe'
initial='--initial' in sys.argv
deep=initial or '--deep' in sys.argv
blocked_hosts=set()
request_lock=Lock()

def report_status(*parts):
    # The packaged updater runs hidden and its inherited Windows code page
    # can be unable to represent Russian source names. Logs must not abort it.
    if sys.stdout is None:return
    encoding=getattr(sys.stdout,'encoding',None) or 'utf-8'
    line=' '.join(str(part) for part in parts)
    try:print(line.encode(encoding,'backslashreplace').decode(encoding))
    except (OSError,UnicodeError,ValueError):pass

def get(url,key):
    if initial:return (cache/key).read_text('utf8')
    host=urlsplit(url).hostname
    with request_lock:
        if host in blocked_hosts:raise RuntimeError('Источник ограничил доступ на этом цикле')
    time.sleep(1.05)
    with request_lock:
        if host in blocked_hosts:raise RuntimeError('Источник ограничил доступ на этом цикле')
    try:return core.get(url)
    except HTTPError as exc:
        # Do not keep probing other paths when a host rejects public access.
        if exc.code in (401,403,429):
            with request_lock:blocked_hosts.add(host)
        raise

def detail(s,example):
    raw=core.stream(s)
    key='"points":{"items":'
    for p in json.JSONDecoder().raw_decode(raw,raw.index(key)+len(key))[0]:
        fish=(p.get('fish') or {}).get('name','')
        note=(p.get('notes') or '')[:480]
        if not fish and not note:continue
        x,y=p.get('positionX'),p.get('positionY')
        xy=f'{round(x)}:{round(y)}' if x is not None and y is not None else ''
        yield dict(id='m'+str(p['id']),url=example['url'],src='RF4MAP',lake=example['lake'],
          xy=xy,spot='',clip=p.get('clip') or '',fish=fish,t=core.stamp(p['createdAt']),
          bait=(p.get('bait') or {}).get('name',''),note=note,body=(p.get('notes') or '')[:8000],photos=images(p.get('imageUrls') or []),
          exact=x is not None and y is not None,
          origin=p.get('sourceUrl') if re.fullmatch(r'https://vk\.com/wall-?\d+_\d+',p.get('sourceUrl') or '') else '',
          farm=bool(re.search(r'\bфарм|серебр[аоу]|\bсер[ыа]\b',note,re.I)),
          rare=bool(re.search(r'\bсиняк\b|редкий трофей',note,re.I)))

def weights():
    page=get(core.FT,'w')
    w=list(core.weights(page))
    ranges={}
    for part in html.unescape(page).split('<h3 class="fw4-name">')[1:]:
        part=part.split('</article>')[0]
        name=core.plain(part.split('</h3>')[0])
        grades={}
        for label,n in re.findall(r'<dt>([^<]+)</dt><dd>([\d, .]+) -',part):
            grades.setdefault(label,float(n.replace(' ','').replace(',','.')))
        tier=re.search(r'<p>([^<]*)</p>',part)
        bait=re.search(r'Живец:\s*([\d.,– -]+)\s*кг',core.plain(part))
        if grades:ranges[name]=dict(tier=tier[1] if tier else '',grades=grades,live=bait[1] if bait else '')
    if len(w)<200 or len(ranges)<200:raise ValueError()
    return dict(w=w,ranges=ranges)

def telegram(old):
    result=[]
    def add(s):
        parts=dict(re.findall(r'data-post="rr4pepper/(\d+)"(.*?)(?=data-post="|$)',s,re.S))
        for row in core.pepper(s):
            raw=parts[row['id'][1:]]
            body=core.plain(re.search('tgme_widget_message_text[^>]*>(.*?)</div>',raw,re.S)[1]).split('✍')[0]
            temp=re.search(r'💧\s*([^👤💬📌]{1,60})',body)
            comment=body.partition('💬')[2].strip()
            if comment and row['note']:
                row['note']=(row['note'].partition(' · ')[0]+' · '+comment if row['farm'] and ' · ' in row['note'] else comment)[:480]
            if temp:row['note']=temp[1].strip()+' · '+row['note']
            row['fish']=re.sub(' {2,}',' / ',row['fish'])
            row['body']=body[:8000]
            row['photos']=album(raw)
            row['farm'] |= bool(re.search(r'\bфарм\w*',body,re.I))
            result.append(row)
    if initial:
        for p in cache.iterdir():
            if re.fullmatch(r'(?:t|moretg)\d+',p.name):add(p.read_text('utf8'))
    else:
        def crawl(cursor,n,recent):
            for _ in range(n):
                s=get(core.TG+('?before='+cursor if cursor else ''),'')
                ids=re.findall('data-post="rr4pepper/([0-9]+)',s)
                if not ids:raise ValueError()
                add(s)
                if cursor==ids[0] or (recent and any('p'+x in old for x in ids)):break
                cursor=ids[0]
        crawl('',8,True)
        ids=[int(k[1:]) for k in old if k.startswith('p')]
        if deep and ids:crawl(str(min(ids)),12,False)
    if not result:raise ValueError()
    return result

def channels():
    feeds=[('rr4pepper','фарм','Перчик · фарм'),('RussianFishRR4','фарм','Все точки'),
        ('rf4map','фарм','RF4MAP · TG'),('rf4map','час','RF4MAP · час'),
        ('rf4map','серы','RF4MAP · суммы'),('rf4map','серебра','RF4MAP · серебро')]
    for channel,term,name in feeds:
        try:
            page=get('https://t.me/s/'+channel+'?q='+quote(term),channel+('' if term=='фарм' else term))
            if channel=='rr4pepper':
                parts=dict(re.findall(r'data-post="rr4pepper/(\d+)"(.*?)(?=data-post="|$)',page,re.S))
                part=list(core.pepper(page))
                for r in part:
                    raw=parts[r['id'][1:]]
                    r['photos']=album(raw)
                    msg=re.search('tgme_widget_message_text[^>]*>(.*?)</div>',raw,re.S)
                    if msg:r['body']=core.plain(msg[1]).split('✍')[0].strip()[:8000]
                    r['farm']=True
            else:part=list(posts(page,channel))
            if not part:raise ValueError('no posts')
            yield name,part
        except Exception:
            yield name,None

def points():
    result=[]
    for i in range(1,8 if deep else 4):
        page=get(core.MAP+'points'+('' if i==1 else '?page='+str(i)), 'mp' if i==1 else 'm'+str(i))
        part=list(core.points(page))
        raw={str(p['id']):p for c in core.values(core.stream(page),'cluster') for p in c.get('recentPosts',[])}
        for r in part:
            r['photos']=images([raw[r['id'][1:]].get('image')])
            r['exact']=False
        if not part:break
        result.extend(part)
    if not result:raise ValueError()
    return result

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def cache_photos(d):
    # Only public Telegram preview JPEGs. No cookie store, credentials or redirects.
    folder=Path(os.environ['LOCALAPPDATA'])/'Oxygen Desktop'/'Albums'
    folder.mkdir(parents=True,exist_ok=True)
    keep=set()
    todo=[]
    for r in sorted(d['rows'],key=lambda x:(not x.get('earn'),-x['t'])):
        if not r['farm'] or r['t']<time.time()-14*86400 or not re.fullmatch('[pgv][0-9]+',r['id']):continue
        for i,url in enumerate(images(r.get('photos',[]))):
            if not url.startswith('https://cdn') or len(keep)>=150:continue
            name=r['id']+'-'+str(i)+'.jpg'
            keep.add(name)
            if not (folder/name).exists():todo.append((name,url))
    def grab(pair):
        name,url=pair
        try:
            time.sleep(.45)
            with build_opener(NoRedirect()).open(Request(url,headers={'User-Agent':'OxygenRF4/1.0 (personal public report reader)'}),timeout=5) as conn:
                data=conn.read(800001)
            if len(data)>800000 or not data.startswith(b'\xff\xd8') or not data.endswith(b'\xff\xd9'):return
            tmp=folder/(name+'.part')
            tmp.write_bytes(data)
            tmp.replace(folder/name)
        except OSError:pass
    with ThreadPoolExecutor(3) as pool:list(pool.map(grab,todo[:(60 if deep else 15)]))
    d['albums']=[name for name in sorted(keep) if (folder/name).exists()]
    for path in folder.glob('*.jpg'):
        if re.fullmatch('[pgv][0-9]+-[0-9].jpg',path.name) and path.name not in keep and path.stat().st_mtime<time.time()-86400:
            try:path.unlink()
            except OSError:pass

def stats():
    results={}
    for i in range(1,9):
        page=get(core.MAP+'statistics'+('' if i==1 else '?page='+str(i)), 'stats' if i==1 else 'morestat'+str(i))
        part=list(core.stats(page))
        if not part:raise ValueError()
        before=len(results)
        for x in part:results.setdefault(tuple(x[:2]),x)
        if len(part)<100 or len(results)==before:break
    return {'stats':list(results.values())}

def book():
    fishes=next(core.values(core.stream(get(core.MAP+'fishes','allfish')),'fishes'))
    if len(fishes)<200:raise ValueError()
    return {'book':{f['name']:{'waters':[core.lake(x['name']) for x in f['topLocations']],
       'baits':[x['name'] for x in f['topBaits']]} for f in fishes}}

def sea():
    page=get(core.MAP+'location/17','sea')
    data=core.stream(page)
    a,b=[],[]
    for key in ('zones','fishByLocation','ff.unnamed.$data','items'):
        for arr in core.values(data,re.escape(key)):
            if not isinstance(arr,list) or not arr or not isinstance(arr[0],dict):continue
            if 'centerX' in arr[0] and 'label' in arr[0]:
                a=[[z['label'],round(z['centerX']),round(z['centerY']),z['kind']] for z in arr
                   if z.get('kind') in ('BANK','PIT') and z.get('locationId')==17]
            if len(arr)>len(b) and 'baits' in arr[0] and 'name' in arr[0] and 'pointsCount' in arr[0]:
                b=[[f['name'],[bait['name'] for bait in f.get('baits',[]) if isinstance(bait,dict)]]
                   for f in arr if isinstance(f,dict)]
    if len(a)<10 or len(b)<30:raise ValueError('Incomplete marine data')
    return {'zones':a,'sea':b}

def collect(d):
    now=int(time.time())
    blocked_hosts.clear()
    status=d.setdefault('sources',{})
    old={r['id']:r for r in d['rows']}
    errors=[]
    farm_feeds_ok=set()
    def merge(rows):
        for r in rows:
            if now-32*86400<r['t']<=now+120:
                if r['id'] in old:
                    prev=old[r['id']]
                    if prev.get('exact') and not r.get('exact'):continue
                    if prev.get('verified'):
                        r['verified']=prev['verified']
                        # Photo numbers in the annotation refer to the checked
                        # album, not to the current source's ordering.
                        if prev.get('photos'):r['photos']=prev['photos']
                    if r['src']=='Перчик' and len(prev['note'])>len(r['note']):r['note']=prev['note']
                    if not r.get('photos') and prev.get('photos'):r['photos']=prev['photos']
                    if len(r.get('body',''))<len(prev.get('body','')):r['body']=prev['body']
                old[r['id']]=r
    def due(k,s):return initial or now-status.get(k,0)>=(300 if deep else s) or k in d.get('errors',[])
    def read_feeds():
        found=list(channels())
        try:found.append(('Перчик',telegram(known)))
        except Exception:found.append(('Перчик',None))
        return found
    known=set(old)
    with ThreadPoolExecutor(2) as pool:
        future=pool.submit(read_feeds)
        tasks=[('RF4MAP',points,0),('Рекорды',stats,1500),('Море',sea,86400),
               ('ФармТроф',weights,86400),('Наживки',book,86400)]
        for key,fn,secs in tasks:
            if secs and not due(key,secs):continue
            try:
                result=fn()
                if isinstance(result,dict):d.update(result)
                else:
                    merge(result)
                    farm_feeds_ok.add(key)
                status[key]=now
            except Exception as exc:
                errors.append(key)
                report_status(key,str(exc)[:100])
        for key,part in future.result():
            if part:merge(part);status[key]=now;farm_feeds_ok.add(key)
            else:errors.append(key)
    if 'RF4MAP' in farm_feeds_ok:
        seen=set()
        count=0
        for r in sorted(old.values(),key=lambda x:(bool(x.get('exact')),-x['t'])):
            if r['src']!='RF4MAP' or r['url'] in seen or r['t']<now-14*86400:continue
            if not (r['farm'] or re.search(r'фарм|монет|за час',r['note'],re.I)):continue
            if not re.fullmatch(r'https://rf4map\.ru/points/\d+',r['url']):continue
            key='detail'+r['url'].split('/')[-1]
            if initial and not (cache/key).exists():continue
            seen.add(r['url'])
            try:
                part=list(detail(get(r['url'],key),r))
                if part:merge(part);count+=1
            except Exception:
                if 'Точки' not in errors:errors.append('Точки')
                if len(seen)-count>=3:break
            if len(seen)>=(25 if deep else 5):break
        if count:
            status['Точки']=now
            farm_feeds_ok.add('Точки')
    d['rows']=sorted([r for r in old.values() if r['src'] in errors or r['t']>now-32*86400],key=lambda r:-r['t'])
    for r in d['rows']:
        apply_verified(enrich(r))
    # A refreshed reference catalog does not make old farm posts fresh.
    if farm_feeds_ok:
        d['asof']=max(d.get('asof',0),max(status[name] for name in farm_feeds_ok))
    d['refresh']={'attemptedAt':now,'farmSources':sorted(farm_feeds_ok)}
    d['version']=2
    if not initial and farm_feeds_ok:cache_photos(d)
    d['errors']=errors
    return d

def main():
    dest=base/'snapshot.json' if initial else Path(os.environ['LOCALAPPDATA'])/'Oxygen Desktop'/'reports.json'
    if initial:source=core.DATA
    else:source=dest if dest.exists() else Path(sys.executable).parent.parent/'app'/'snapshot.json'
    d=json.loads(source.read_text('utf8'))
    if not initial and not d.get('version'):
        seed=json.loads((Path(sys.executable).parent.parent/'app'/'snapshot.json').read_text('utf8'))
        previous={r['id']:r for r in d['rows']}
        previous.update({r['id']:r for r in seed['rows']})
        d['rows']=list(previous.values())
        for k,t in seed['sources'].items():d['sources'][k]=max(t,d['sources'].get(k,0))
    d=collect(d)
    if not d['rows']:raise ValueError('no data')
    dest.parent.mkdir(parents=True,exist_ok=True)
    core.save(dest,json.dumps(d,ensure_ascii=False,separators=(',',':')))
    report_status(len(d['rows']),len(d['stats']),len(d['ranges']),len(d['book']),d['errors'])

if __name__=='__main__':main()
