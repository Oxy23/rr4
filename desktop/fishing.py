"""Public fishing reports. A figure is always attributed to a single post."""
import re, html
from urllib.parse import urlsplit
import oxygen as core

def images(urls):
    result=[]
    for url in urls:
        if not isinstance(url,str):continue
        url=html.unescape(url)
        try:u=urlsplit(url)
        except ValueError:continue
        if u.scheme=='https' and re.fullmatch(r'(?:cdn\d+\.(?:telesco\.pe|telegram-cdn\.org)|sun\d+-\d+\.(?:vkuserphoto\.ru|userapi\.com))',u.netloc) and url not in result:
            result.append(url)
    return result[:10]

def album(raw):
    return images(re.findall(r"""tgme_widget_message_photo_wrap[^>]*?background-image:\s*url\(['"]([^'"]+)""",raw))

def posts(s,channel):
    for mid,raw in re.findall(r'data-post="'+channel+r'/(\d+)"(.*?)(?=data-post="|$)',s,re.S):
        dt=re.search('datetime="([^"]+)',raw)
        msg=re.search('tgme_widget_message_text[^>]*>(.*?)</div>',raw,re.S)
        if not dt or not msg:continue
        body=re.split('ПРЕДЛОЖИТЬ ПОСТ|🅿|🔰|✍',core.plain(msg[1]),flags=re.I)[0].strip()
        body=re.split(r'\s+-\s+Автор:|rf4-map\.ru',body)[0].strip()
        def field(pattern,n=1):
            m=re.search(pattern,body,re.I)
            return m[n].strip() if m else ''
        if channel=='rf4map':
            tag=field(r'Водо[её]м:\s*#(\w+?)(?:_rf4map|@rf4map)\b')
            loc=field(r'Координаты:\s*(\d+:\d+)')
            def part(label):return field(label+r':\s*(.+?)(?= - |$)')
            fish=part('Рыба')
            bait=part('Наживка') or part('Приманка')
            note=field(r'Комментарий:\s*(.*)')
            clip=part('Клипса')
            spot=' · '.join(k+v for k,v in [('Квадрат ',part('Квадрат')),('Глубина ',part('Глубина')),('Скорость ',part('Скорость')),('Температура ',part('Температура воды'))] if v)
            rig=part('Оснастка')
            src='RF4MAP · TG'
            rid='g'+mid
        else:
            tag=field(r'^#(\w+)')
            fish=field(r'(?:Рыба\s*[:–-]|🐟)\s*(.+?)(?= [📌💰🎣🌡]| Точка кл[её]ва|$)').replace('#','')
            loc=field(r'(?:Точка кл[её]ва:|📌)\s*(.+?)(?= Клипса| 🎣| 📕| 📝| 💬|$)')
            clip=field(r'клипса(?: или глубина)?\s*[-:]?\s*(?:клипса\s*)?(\d+(?:-\d+)?)')
            note=field(r'(?:📕|💬|📝|Комментарий:)\s*(.*)')
            bait=field(r'Наживка:\s*(.+?)(?= Комментарий|$)')
            rig=field(r'Оснастка:\s*(.+?)(?= Наживка|$)') or field(r'🎣\s*(.+?)(?= [📕💬📝🌡]|$)')
            spot=loc if not re.search(r'\d+:\d+',loc) else ''
            src='Все точки'
            rid='v'+mid
        if not tag or not re.search(r'фарм|серебр|сер[ыа]\b|монет',body,re.I):continue
        xy=re.search(r'(\d{1,4})\s*:\s*(\d{1,4})',loc)
        if not xy and not spot:continue
        yield dict(id=rid,url='https://t.me/'+channel+'/'+mid,src=src,lake=core.lake(tag.lower()),xy=':'.join(xy.groups()) if xy else '',
           spot=spot[:160],clip=clip if re.fullmatch(r'\d{1,3}(?:[-–]\d{1,3})?',clip) else '',fish=fish[:125],t=core.stamp(dt[1]),
           bait=bait[:110],rig=rig[:125],note=note[:700],body=body[:8000],photos=album(raw),farm=True,rare='редкий трофей' in body.lower())

# Only an amount paired with the duration in the same statement is ranked.
coin=r'(?:серебра|серебро|сер[ыа]?|монет\w*)'
amount=r'(?P<amount>(?:\d{1,2}[ \u00a0\u202f]\d{3}|\d{2,4})(?:[.,]\d{1,2})?)(?P<plus>\s*\+)?'
duration=r'(?P<duration>(?:(?:один|два|три|четыре|[1-9](?:[.,]\d{1,2})?)\s*)?ч(?:ас(?:а|ов)?)?|\d{2,3}\s*мин(?:ут[ыау]?)?)\b'
own=r'\bу меня\s+(?:(?:около|примерно|больше)\s+)?'+amount+r'\s*(?:'+coin+r'\s+)?за\s+'+duration
patterns=[
    r'(?<![\d:.,–-])\b'+amount+r'\s*'+coin+r'\s+(?:в|за|/)\s*'+duration,
    r'\b(?:фарм\w*|выходит|вышло|больше|около|примерно)\s*(?:около\s*|примерно\s*|бешеный)?[,—: ]*'+amount+r'\s+(?:в|за)\s+'+duration,
    r'\bза\s+'+duration+r'\s+(?:(?:вышло|выходит|нафармил|около|примерно|больше|получилось|с кафешкой|с кафе|заработал)\s+){0,3}'+amount+r'\s*'+coin+r'\b'
]
speculative=re.compile(r'\b(?:можно (?:сделать|поймать|нафармить)|будет выходить|говорят|многие|пишут|теоретически)\b')
cafe=re.compile(r'\bс (?:кафе\w*|заказ\w*\s+кафе)\b')

def _candidate(n,m):
    prefix=n[:m.start()].rstrip()
    if re.search(r'\d\s*(?:[–-]|или|и|из|до|от)$|\d$|(?:^| )до$|(?:^| )от$',prefix):return
    if re.match(r'\s*(?:\d+\s*мин|с небольшим|с лишним)',n[m.end():]):return
    value=float(m['amount'].replace(' ','').replace(',','.'))
    length=m['duration']
    if 'мин' in length:mins=int(re.match(r'\d+',length)[0])
    else:
        for word,k in [('один','1'),('два','2'),('три','3'),('четыре','4')]:length=length.replace(word,k)
        mins=round(float(length.split('ч')[0].strip().replace(',','.') or 1)*60)
    if not 20<=mins<=360 or not 1<=value*60/mins<=5000:return
    # Keep nearby qualifiers, without letting phrases from preceding or
    # subsequent sessions silently change the meaning of this figure.
    pace=prefix[-16:]+' '+m[0]
    nearby=n[max(0,m.start()-22):m.end()+24]
    data=dict(total=value,minutes=mins,lower=bool(m['plus'] or re.search(r'\bбольше\b',pace)),basis='Текст автора')
    if re.search(r'\b(?:около|примерно)\b',pace):data['approx']=True
    if cafe.search(nearby):data['includesCafe']=True
    return data

def earnings(note):
    n=' '.join((note or '').lower().replace('ё','е').split())
    if len(set(re.findall(r'\b\d+:\d+\b',n)))>1:return
    favored=list(re.finditer(own,n))
    if not favored and speculative.search(n):return
    matches=favored or [m for pattern in patterns for m in re.finditer(pattern,n)]
    values={}
    for m in matches:
        data=_candidate(n,m)
        if not data:continue
        key=(data['total'],data['minutes'])
        if key in values:values[key].update({k:True for k in ('lower','approx','includesCafe') if data.get(k)})
        else:values[key]=data
    # Multiple different sessions in one comment are not one observation.
    if len(values)==1:return next(iter(values.values()))

# Preserve only manually read details from the same publication, never let a
# legacy fixture's extra keys change its identifiers, coordinates or date.
verified_fields=('bait','rig','main','lead','hook','pva','food','labels','earn')
def apply_verified(r):
    checked=r.get('verified')
    if isinstance(checked,dict):
        for key in verified_fields:
            if key in checked and checked[key] not in (None,''):
                r[key]=checked[key]
    return r

def enrich(r):
    n=r.get('note') or ''
    r.pop('earn',None)
    rate=earnings(n)
    if rate:
        r['farm']=True
        r['earn']=rate
    if not r.get('bait'):
        b=re.search(r'\b(?:наживка|приманка|насадка|из наживки использовал[аи]?|ловил[аи]? на|трофей сел на)\s*[:—-]?\s+([^.;!·,\n]{2,55})(?=[.;!·,\n]|$)',n,re.I)
        if b and not re.search(r'скрин|фото|точк|удоч|спиннинг|сборк|проводк|махов|водо[её]м',b[1],re.I):
            r['bait']=b[1].strip()
    if not r.get('rig'):
        b=re.search(r'(?:скорость\s*\d+[^.;!]{0,40}|(?:л[её]гкий |сильный )?пилк\w*[^.;!]{0,28}|твичинг|рыскан[ьи]е|троллинг)',n,re.I)
        if b:r['rig']=b[0].strip(' ,')
    return r
