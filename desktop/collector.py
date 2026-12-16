"""Downloads ordinary public pages for the local desktop cache."""
import sys,os,time,json,re,html
from hashlib import sha256
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import oxygen as core
import max_pepper
from urllib.parse import quote
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from threading import Lock
from fishing import images,fill_album,photo_versions,restore_album,posts,public_author_handle,enrich,apply_verified
base=Path(__file__).resolve().parent
cache=base.parent/'.probe'
initial='--initial' in sys.argv
deep=initial or '--deep' in sys.argv
quick=not deep and '--quick' in sys.argv
blocked_hosts=set()
transport_failures={}
TRANSPORT_FAILURE_LIMIT=2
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
    try:
        result=core.get(url)
    except HTTPError as exc:
        # Do not keep probing other paths when a host rejects public access.
        if exc.code in (401,403,429):
            with request_lock:blocked_hosts.add(host)
        raise
    except (URLError,OSError):
        # A dead host should not consume one connection timeout per feed.
        with request_lock:
            transport_failures[host]=transport_failures.get(host,0)+1
            if transport_failures[host]>=TRANSPORT_FAILURE_LIMIT:
                blocked_hosts.add(host)
        raise
    else:
        with request_lock:transport_failures.pop(host,None)
        return result

class FeedRows(list):
    incomplete=False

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
    result=FeedRows()
    def add(s):
        parts=dict(re.findall(r'data-post="rr4pepper/(\d+)"(.*?)(?=data-post="|$)',s,re.S))
        for row in core.pepper(s):
            raw=parts[row['id'][1:]]
            body=core.plain(re.search('tgme_widget_message_text[^>]*>(.*?)</div>',raw,re.S)[1]).split('✍')[0]
            author=public_author_handle(body,'rr4pepper')
            if author:row['authorHandle']=author
            temp=re.search(r'💧\s*([^👤💬📌]{1,60})',body)
            comment=body.partition('💬')[2].strip()
            if comment and row['note']:
                row['note']=(row['note'].partition(' · ')[0]+' · '+comment if row['farm'] and ' · ' in row['note'] else comment)[:480]
            if temp:row['note']=temp[1].strip()+' · '+row['note']
            row['fish']=re.sub(' {2,}',' / ',row['fish'])
            row['body']=body[:8000]
            fill_album(row,raw)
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
        try:
            crawl('',2 if quick else 8,True)
            ids=[int(k[1:]) for k in old if re.fullmatch(r'p[0-9]+',k)]
            if deep and ids:crawl(str(min(ids)),12,False)
        except Exception as exc:
            if not result:raise
            result.incomplete=True
            report_status('Перчик: не все страницы',type(exc).__name__)
    if not result:raise ValueError()
    return result

def max_channel(old):
    result=FeedRows()
    page=get(max_pepper.CHANNEL,'pepper-max')
    inline=list(max_pepper.public_inline_reports(page))
    if inline:return inline
    candidates=max_pepper.urls(page)
    if not candidates:raise ValueError('no public MAX posts')
    for url in candidates:
        cached=old.get(max_pepper.row_id(url))
        if cached and cached.get('src')==max_pepper.SOURCE:
            result.append(cached)
            continue
        try:
            row=max_pepper.report(get(url,''),url)
            if row:result.append(row)
        except Exception as exc:
            result.incomplete=True
            report_status(max_pepper.SOURCE,type(exc).__name__)
            if 'max.ru' in blocked_hosts:break
    if not result:raise ValueError('no readable MAX reports')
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
                    fill_album(r,raw)
                    msg=re.search('tgme_widget_message_text[^>]*>(.*?)</div>',raw,re.S)
                    if msg:r['body']=core.plain(msg[1]).split('✍')[0].strip()[:8000]
                    r['farm']=True
            else:part=list(posts(page,channel))
            if not part:raise ValueError('no posts')
            yield name,part
        except Exception:
            yield name,None

def points():
    result=FeedRows()
    for i in range(1,8 if deep else 3 if quick else 4):
        try:
            page=get(core.MAP+'points'+('' if i==1 else '?page='+str(i)), 'mp' if i==1 else 'm'+str(i))
            part=list(core.points(page))
            raw={str(p['id']):p for c in core.values(core.stream(page),'cluster') for p in c.get('recentPosts',[])}
            for r in part:
                r['photos']=images([raw.get(r['id'][1:],{}).get('image')])
                r['exact']=False
        except Exception as exc:
            if not result:raise
            result.incomplete=True
            report_status('RF4MAP: не все страницы',type(exc).__name__)
            break
        if not part:break
        result.extend(part)
    if not result:raise ValueError('no posts')
    return result

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

PHOTO_LIMIT=5_000_000
ALBUM_BUDGET=72_000_000
JPEG_SOF={0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf}

def jpeg_size(data):
    """Read coded JPEG dimensions without decoding or resizing the file."""
    if not data.startswith(b'\xff\xd8'):return
    i=2
    while i+9<len(data) and data[i]==255:
        while i<len(data) and data[i]==255:i+=1
        if i+2>=len(data):return
        marker=data[i]
        i+=1
        length=int.from_bytes(data[i:i+2],'big')
        if length<2 or i+length>len(data) or marker in (0xDA,0xD9):return
        if marker in JPEG_SOF and length>=8:
            h=int.from_bytes(data[i+3:i+5],'big')
            w=int.from_bytes(data[i+5:i+7],'big')
            if 1<=w<=16384 and 1<=h<=16384 and w*h<=40_000_000:return w,h
            return
        i+=length

def cached_photo(path):
    try:
        size=path.stat().st_size
        if not 16<=size<=PHOTO_LIMIT:return
        with path.open('rb') as f:
            header=f.read(256_000)
            f.seek(-2,2)
            if f.read()!=b'\xff\xd9':return
        dims=jpeg_size(header)
        if dims:return (*dims,size)
    except OSError:pass

def cache_photos(d):
    # Preserve the source's JPEG bytes. The exact URL fingerprint prevents a
    # changed attachment at an old index from inheriting another image.
    folder=Path(os.environ['LOCALAPPDATA'])/'Oxygen Desktop'/'Albums'
    folder.mkdir(parents=True,exist_ok=True)
    wanted={}
    for r in sorted(d['rows'],key=lambda x:(not x.get('earn'),-x['t'])):
        if not r['farm'] or r['t']<time.time()-14*86400 or not re.fullmatch('[mpgvx][0-9]+',r['id']):continue
        for i,_ in enumerate((r.get('photos') or [])[:10]):
            key=r['id']+'-'+str(i)
            for url in photo_versions(r,i)[:2]:
                if len(wanted)>=150:break
                digest=sha256(url.encode()).hexdigest()[:16]
                wanted[key+'-'+digest+'.jpg']=(key,url)
    total=0
    kept={}
    present=set()
    for name in wanted:
        item=cached_photo(folder/name)
        if item:
            present.add(name)
            if total+item[2]<=ALBUM_BUDGET:
                total+=item[2]
                kept[name]=item
    budget_lock=Lock()
    def grab(name):
        nonlocal total
        _,url=wanted[name]
        host=urlsplit(url).hostname
        with request_lock:
            if host in blocked_hosts:return
        try:
            time.sleep(.45)
            with request_lock:
                if host in blocked_hosts:return
            with build_opener(NoRedirect()).open(Request(url,headers={'User-Agent':'OxygenRF4/1.0 (personal public report reader)'}),timeout=5) as conn:
                data=conn.read(PHOTO_LIMIT+1)
            if len(data)>PHOTO_LIMIT or not data.endswith(b'\xff\xd9'):return
            dims=jpeg_size(data)
            if not dims:return
            with budget_lock:
                if total+len(data)>ALBUM_BUDGET:return
                tmp=folder/(name+'.part')
                tmp.write_bytes(data)
                tmp.replace(folder/name)
                total+=len(data)
                kept[name]=(*dims,len(data))
        except HTTPError as exc:
            if exc.code in (401,403,429):
                with request_lock:blocked_hosts.add(host)
        except OSError:pass
    todo=[name for name in wanted if name not in present]
    with ThreadPoolExecutor(3) as pool:list(pool.map(grab,todo[:(24 if deep else 12)]))
    d['albums']=sorted(kept)
    d['photoCache']={}
    for name,(key,url) in wanted.items():
        if name in kept:
            w,h,_=kept[name]
            d['photoCache'].setdefault(key,[]).append({'file':name,'url':url,'width':w,'height':h})
    for path in folder.glob('*.jpg'):
        if re.fullmatch(r'[mpgvx]\d+-\d(?:-[a-f0-9]{16})?\.jpg',path.name) and path.name not in kept and path.stat().st_mtime<time.time()-86400:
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

SKIP_QUICK={'Рекорды','Море','ФармТроф','Наживки','Точки'}

def collect(d):
    now=int(time.time())
    with request_lock:
        blocked_hosts.clear()
        transport_failures.clear()
    status=d.setdefault('sources',{})
    old={r['id']:r for r in d['rows']}
    errors=[k for k in d.get('errors',[]) if quick and k in SKIP_QUICK]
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
                        if prev.get('photos'):restore_album(r,prev)
                    if r['src']=='Перчик' and len(prev['note'])>len(r['note']):r['note']=prev['note']
                    if not r.get('photos') and prev.get('photos'):restore_album(r,prev)
                    if len(r.get('body',''))<len(prev.get('body','')):r['body']=prev['body']
                    if not r.get('authorHandle') and prev.get('authorHandle'):r['authorHandle']=prev['authorHandle']
                old[r['id']]=r
    def due(k,s):return initial or now-status.get(k,0)>=(300 if deep else s) or k in d.get('errors',[])
    def read_feeds():
        try:primary=telegram(known)
        except Exception:primary=None
        return [*channels(),('Перчик',primary)]
    known=set(old)
    with ThreadPoolExecutor(3) as pool:
        future=pool.submit(read_feeds)
        max_future=None if initial else pool.submit(max_channel,dict(old))
        tasks=[('RF4MAP',points,0),('Рекорды',stats,1500),('Море',sea,86400),
               ('ФармТроф',weights,86400),('Наживки',book,86400)]
        for key,fn,secs in tasks:
            if quick and key in SKIP_QUICK:continue
            if secs and not due(key,secs):continue
            try:
                result=fn()
                if isinstance(result,dict):d.update(result)
                else:
                    merge(result)
                    farm_feeds_ok.add(key)
                    if getattr(result,'incomplete',False):errors.append(key+' · не все страницы')
                status[key]=now
            except Exception as exc:
                errors.append(key)
                report_status(key,str(exc)[:100])
        feeds=future.result()
        if max_future is not None:
            try:feeds.append((max_pepper.SOURCE,max_future.result()))
            except Exception:feeds.append((max_pepper.SOURCE,None))
        for key,part in feeds:
            if part:
                merge(part)
                status[key]=now
                farm_feeds_ok.add(key)
                if getattr(part,'incomplete',False):errors.append(key+' · не все страницы')
            else:errors.append(key)
    if not quick and 'RF4MAP' in farm_feeds_ok:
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
    active_rows=[r for r in old.values() if r['src'] in errors or r['t']>now-32*86400]
    d['rows']=sorted(max_pepper.remove_crossposts(active_rows),key=lambda r:-r['t'])
    for r in d['rows']:
        apply_verified(enrich(r))
    # A refreshed reference catalog does not make old farm posts fresh.
    if farm_feeds_ok:
        d['asof']=max(d.get('asof',0),max(status[name] for name in farm_feeds_ok))
    d['refresh']={'attemptedAt':now,'farmSources':sorted(farm_feeds_ok)}
    d['version']=2
    if not initial and not quick and farm_feeds_ok:cache_photos(d)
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
