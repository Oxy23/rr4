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
           bait=bait[:110],rig=rig[:125],note=note[:700],photos=album(raw),farm=True,rare='редкий трофей' in body.lower())

# Only unambiguous amounts paired with the duration in the same statement.
coin=r'(?:серебра|серебро|сер[ыа]?|монет\w*)'
amount=r'(?P<amount>\d{2,4}(?:[.,]\d{1,2})?)(?P<plus>\s*\+)?'
duration=r'(?P<duration>(?:(?:один|два|три|четыре|[1-9](?:[.,]5)?)\s*)?ч(?:ас(?:а|ов)?)?|\d{2,3}\s*мин(?:ут[ыау]?)?)\b'
patterns=[
    r'\bу меня\s+'+amount+r'\s*(?:'+coin+r'\s+)?за\s+'+duration,
    r'(?<![\d:.,–-])\b'+amount+r'\s*'+coin+r'\s+(?:в|за|/)\s*'+duration,
    r'\b(?:фарм\w*|выходит|вышло|больше|около)\s*(?:около\s*|бешеный)?[,—: ]*'+amount+r'\s+(?:в|за)\s+'+duration,
    r'\bза\s+'+duration+r'\s+(?:(?:вышло|выходит|нафармил|около|больше|получилось|с кафешкой|с кафе|заработал)\s+){0,3}'+amount+r'\s*'+coin+r'\b'
]
def earnings(note):
    n=' '.join(note.lower().replace('ё','е').split())
    if re.search(r'\b(?:можно (?:сделать|поймать|нафармить)|будет выходить|до \d+ сер|говорят|многие)\b',n) and 'у меня' not in n:return
    if len(set(re.findall(r'\b\d+:\d+\b',n)))>1:return
    for pattern in patterns:
        m=re.search(pattern,n)
        if not m:continue
        prefix=n[:m.start()].rstrip()
        if re.search(r'\d\s*(?:[–-]|или|и|из|до|от)$|\d$|(?:^| )до$|(?:^| )от$',prefix):continue
        value=float(m['amount'].replace(',','.'))
        length=m['duration']
        if 'мин' in length:mins=int(re.match(r'\d+',length)[0])
        else:
            for word,k in [('один','1'),('два','2'),('три','3'),('четыре','4')]:length=length.replace(word,k)
            mins=int(float(length.split('ч')[0].strip().replace(',','.') or 1)*60)
        if not 20<=mins<=360 or not 1<=value*60/mins<=5000:continue
        if re.match(r'\s*(?:\d+\s*мин|с небольшим|с лишним)',n[m.end():]):continue
        return dict(total=value,minutes=mins,lower=bool(m['plus'] or 'больше' in prefix[-10:]+m[0]),basis='Текст автора')

def enrich(r):
    n=r['note']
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
