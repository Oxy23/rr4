import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'desktop'),str(ROOT)]
import max_pepper as m
import collector

P=m.CHANNEL+'/Abc-Pepper_1'
CDN='https://i.oneme.ru/i?r=example_public_photo'
BODY='#волхов@rr4pepper ⭐ Щука обыкновенная 📌 105:92, клипса 8, твичинг 💬 Воблер'
LISTING=f'<a class="channel-post abc" href="{P}">Post</a>'
DETAIL=('<script type="application/ld+json">'+json.dumps({
    '@type':'SocialMediaPosting','url':P,'datePublished':'2026-12-16T12:34:03+03:00',
    'image':[{'contentUrl':CDN},{'contentUrl':'https://i.oneme.ru.other.example/i?r=test'}]
    })+'</script><div class="description description--full abc">'+BODY+'</div>')

INLINE=('<script>boot({posts:[{id:1,link:'+json.dumps(P)+
        ',createdAt:"2026-12-16T12:34:03+03:00",updatedAt:"2026-12-16T12:34:03+03:00",text:'+
        json.dumps(BODY,ensure_ascii=False)+',markup:[],attachment:[{attachmentType:"PHOTO",url:'+
        json.dumps(CDN)+'}],isForward:false}]});</script>')


class MaxPepperTests(unittest.TestCase):
    def test_public_page_keeps_exact_coordinates_and_photos(self):
        self.assertEqual(m.urls(LISTING*2+LISTING.replace('max.ru','other.example')), [P])
        r=m.report(DETAIL,P)
        self.assertEqual((r['xy'],r['clip'],r['exact'],r['src']),('105:92','8',True,m.SOURCE))
        self.assertEqual(r['photos'],[CDN])
        self.assertIn('твичинг',r['spot'])
        self.assertIsNone(m.report(DETAIL,P+'other'))

    def test_reads_public_html_variant_without_preview_anchors(self):
        self.assertEqual(m.urls(INLINE),[])
        with patch.object(collector,'get',return_value=INLINE) as fetch:
            r,=collector.max_channel({})
        fetch.assert_called_once_with(m.CHANNEL,'pepper-max')
        self.assertEqual((r['xy'],r['photos']),('105:92',[CDN]))

    def test_duplicate_only_when_text_matches_and_replacement_has_photos(self):
        x=m.report(DETAIL,P)
        tg=dict(x,id='p1',src='Перчик',body=BODY.replace('⭐','⭐️'))
        self.assertEqual(m.remove_crossposts([x,tg]),[tg])
        self.assertEqual(m.remove_crossposts([x,dict(tg,photos=[])]),[x,dict(tg,photos=[])])
        other=dict(tg,body=BODY+' другой пост')
        self.assertEqual(m.remove_crossposts([x,other]),[x,other])

    def test_updater_gets_fresh_max_reports_without_telegram(self):
        row=m.report(DETAIL,P)
        def fetch(url,key):
            if url==m.CHANNEL:return INLINE
            raise TimeoutError('simulated unavailable Telegram and RF4MAP')
        with patch.object(collector,'get',side_effect=fetch), \
             patch.object(collector.time,'time',return_value=row['t']+60), \
             patch.object(collector,'cache_photos'):
            d=collector.collect({'rows':[],'sources':{},'asof':100,'errors':[]})
        self.assertIn('Перчик',d['errors'])
        self.assertEqual(d['refresh']['farmSources'],[m.SOURCE])
        self.assertEqual(d['asof'],row['t']+60)
        self.assertEqual(d['rows'][0]['xy'],'105:92')


if __name__=='__main__':unittest.main()
