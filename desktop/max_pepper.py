"""Read the public official Pepper channel on MAX without an account."""
import hashlib
import html
import json
import re
from html.parser import HTMLParser

import oxygen as core
from fishing import images, public_author_handle

CHANNEL='https://max.ru/rr4pepper'
SOURCE='Перчик · MAX'
POST=re.compile(re.escape(CHANNEL)+r'/[A-Za-z0-9_-]{5,80}')


class Listing(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links=[]

    def handle_starttag(self,tag,attributes):
        if tag!='a':return
        a=dict(attributes)
        url=a.get('href') or ''
        if 'channel-post' in (a.get('class') or '').split() and POST.fullmatch(url) and url not in self.links:
            self.links.append(url)


def urls(page):
    parser=Listing()
    parser.feed(page)
    return parser.links[:10]


def row_id(url):
    return 'x'+str(int(hashlib.sha256(url.encode('ascii')).hexdigest()[:24],16))


def report(page,url):
    if not POST.fullmatch(url):return None
    data=None
    for script in re.findall(r'<script\s+type="application/ld\+json"[^>]*>(.*?)</script>',page,re.S):
        try: d=json.loads(script)
        except ValueError:continue
        if isinstance(d,dict) and d.get('@type')=='SocialMediaPosting' and d.get('url')==url:
            data=d
            break
    if not data:return None
    full=re.search(r'<div class="description\s+description--full[^"]*"[^>]*>(.*?)</div>',page,re.S)
    meta=re.search(r'<meta property="og:description" content="([^"]*)"\s*/?>',page,re.S)
    body=core.plain(full[1] if full else html.unescape(meta[1]) if meta else '').split('✍')[0].strip()
    return row(url,data.get('datePublished'),body,data.get('image'))


def public_inline_reports(page):
    # Some public HTML variants render after load. The same response includes
    # their initial visible post data. Read known literal fields, never JS.
    quoted=r'"(?:[^"\\]|\\.)*"'
    head=re.compile(r'link:("'+POST.pattern+r'"),createdAt:('+quoted+r'),updatedAt:'+quoted+r',text:('+quoted+r'),markup:',re.S)
    matches=list(head.finditer(page))[:10]
    for i,m in enumerate(matches):
        try:url,published,body=(json.loads(part) for part in m.groups())
        except ValueError:continue
        end=matches[i+1].start() if i+1<len(matches) else min(len(page),m.end()+45000)
        data=page[m.end():end].split('isForward:',1)[0].split('</script>',1)[0]
        photos=[{'contentUrl':u} for u in re.findall(r'attachmentType:"PHOTO",url:"(https://i\.oneme\.ru/i\?r=[A-Za-z0-9_-]{10,512})"',data)]
        body=' '.join(body.split()).split('✍')[0].strip()
        item=row(url,published,body,photos)
        if item:yield item


def row(url,published,body,raw_images):
    m=re.match(r'#(\w+)@rr4pepper\s*(.*?)📌\s*(.+)',body,re.S|re.I)
    if not m:return None
    try:t=core.stamp(published)
    except (ValueError,TypeError,KeyError):return None
    tag,title,rest=m.groups()
    loc=re.split('[👤💬💧]',rest,1)[0].strip()
    xy=re.search(r'\b(\d{1,4})\s*:\s*(\d{1,4})\b',loc)
    clip=re.search(r'клипс\w*\s*(\d+(?:[-–]\d+)?)',loc,re.I)
    spot=re.sub(r'(?:Точка\s*)?\d+\s*:\s*\d+|клипс\w*\s*(?:[:—-]\s*)?\d+(?:[-–]\d+)?\s*м?\b',
                '',loc,flags=re.I).strip(', .')
    note=rest.partition('💬')[2].strip()
    farm=bool(re.search(r'\bфарм\w*|💰',body,re.I))
    fish=re.sub(r'[^а-яА-ЯёЁa-zA-Z0-9 ,()-]+',' ',title).strip()
    fish=re.sub(r'\s+[хxХX]\s*\d+.*','',fish).strip()
    if re.search(r'\bфарм\w*|💰',title,re.I):
        note=(fish+' · '+note).strip(' ·')
        fish=''
    photos=images([x.get('contentUrl') for x in raw_images if isinstance(x,dict)
                   and isinstance(x.get('contentUrl'),str)
                   and re.fullmatch(r'https://i\.oneme\.ru/i\?r=[A-Za-z0-9_-]{10,512}',x['contentUrl'])]
                  if isinstance(raw_images,list) else [])
    r=dict(id=row_id(url),src=SOURCE,url=url,t=t,lake=core.lake(tag.lower()),fish=fish[:80],
           xy=':'.join(xy.groups()) if xy else '',spot=spot[:115],clip=clip[1] if clip else '',
           bait='',note=note[:480],body=body[:8000],farm=farm,exact=bool(xy),photos=photos,
           rare=bool(re.search('синяк|редкий трофей',title,re.I)))
    author=public_author_handle(body,'rr4pepper')
    if author:r['authorHandle']=author
    return r


def remove_crossposts(rows):
    # Only collapse the two copies of a matching complete Pepper caption.
    # Do not deduplicate on just a species, time, or location.
    def key(r):
        body=re.sub(r'[\s\ufe0e\ufe0f]+','',r.get('body','')).casefold()
        return (r.get('lake'),r.get('xy'),body) if len(body)>=30 and '📌' in body else None
    tg={}
    for r in rows:
        if r['src']=='Перчик' and (k:=key(r)):tg.setdefault(k,[]).append(r)
    overlays={}
    result=[]
    for r in rows:
        twin=next((p for p in tg.get(key(r),[]) if abs(r['t']-p['t'])<=3*3600),None) if r['src']==SOURCE else None
        if twin is None:
            result.append(r)
        elif not twin.get('photos') and r.get('photos'):
            # A confirmed mirror may supply its photos, but never lift a
            # price or let two copies count as two separate catches.
            overlays.setdefault(twin['id'],r['photos'])
    return [dict(r,photos=overlays[r['id']]) if r['id'] in overlays else r for r in result]
