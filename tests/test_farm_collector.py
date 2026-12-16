"""Offline checks for public-report parsing and refresh behavior."""
import copy
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'desktop'))
sys.path.insert(0, str(ROOT))
import collector
from fishing import apply_verified, earnings, enrich, posts, public_author_handle

class FarmCollectorTests(unittest.TestCase):
    def test_public_author_requires_explicit_attribution(self):
        self.assertEqual(public_author_handle(' - Автор: @Fish_Name', 'rf4map'), '@fish_name')
        self.assertEqual(public_author_handle('👤 @Angler42 💬 Комментарий', 'rr4pepper'), '@angler42')
        self.assertEqual(public_author_handle('Поймал с @DifferentFriend', 'rf4map'), '')
        self.assertEqual(public_author_handle(' - Автор: Иван', 'rf4map'), '')
        self.assertEqual(public_author_handle(' - Автор: rf4map.ru', 'rf4map'), '')
        msg = ('<div data-post="rf4map/99"><time datetime="2026-12-15T12:00:00+00:00"></time>'
               '<div class="tgme_widget_message_text">Водоём: #медное_rf4map - Координаты: 56:50 '
               '- Рыба: Карп - Оснастка: поп-ап - Комментарий: За час 500 серебра '
               '- Автор: @Angler42</div></div>')
        row = list(posts(msg, 'rf4map'))[0]
        self.assertEqual(row['authorHandle'], '@angler42')
        self.assertNotIn('@Angler42', row['body'])

    def test_explicit_report(self):
        for text, amount, minutes in [
            ('За 40 минут с кафешкой выходит 670 монет', 670, 40),
            ('За час вышло 610 серы.', 610, 60),
            ('Фарм 1 200,50 серебра за 1,5 часа.', 1200.50, 90),
            ('Многие делают 1000 серы в час, но у меня 1280 за два часа', 1280, 120)
        ]:
            with self.subTest(text=text):
                self.assertEqual((earnings(text)['total'], earnings(text)['minutes']), (amount,minutes))
        self.assertTrue(earnings('За 40 минут с кафешкой выходит 670 монет')['includesCafe'])
        self.assertTrue(earnings('Фармлю около 1000 в час')['approx'])
        self.assertTrue(earnings('На этой точке выходит больше 900 серебра в час')['lower'])
        self.assertTrue(earnings('900+ серебра за час')['lower'])

    def test_ambiguous_is_not_ranked(self):
        for text in (
            'Говорят, можно нафармить 900 серебра за час',
            '55:60 и 56:50 — 900 серебра за час',
            '500 серебра за час, а 1600 серебра за два часа',
            'За час 10 мин вышло 900 серы',
            '900 серебра за 15 минут',
            'до 900 серебра за час',
            'Глубина 900 м, клипса 70. Хороший фарм.',
            'Со вчера осталось 1500 серебра; был в игре 3 часа.'
        ):
            with self.subTest(text=text):
                self.assertIsNone(earnings(text))

    def test_review_only_applies_known_fields_to_same_report(self):
        checked={'total':895,'minutes':60,'basis':'Рынок на фото 1','lower':False}
        row=dict(id='p101',url='https://t.me/rr4pepper/101',xy='56:50',note='ловил на медовые бойлы.',
                 verified={'bait':'Медовые бойлы 15','earn':checked,'id':'p102','xy':'9:9'})
        a=apply_verified(enrich(row))
        self.assertEqual((a['id'],a['xy'],a['bait'],a['earn']),('p101','56:50','Медовые бойлы 15',checked))

    def test_legacy_rejected_earning_does_not_survive_refresh(self):
        self.assertNotIn('earn',enrich({'note':'говорят 900 серебра в час','earn':{'total':900,'minutes':60}}))

    def test_unavailable_source_stops_current_public_requests(self):
        err=HTTPError('https://rf4map.ru/points',403,'Forbidden',{},None)
        collector.blocked_hosts.clear()
        with patch.object(collector.core,'get', side_effect=err) as transport, patch.object(collector.time,'sleep'):
            with self.assertRaises(HTTPError):collector.get('https://rf4map.ru/points','')
            with self.assertRaises(RuntimeError):collector.get('https://rf4map.ru/statistics','')
        self.assertEqual(transport.call_count,1)
        collector.blocked_hosts.clear()

    def test_telegram_timeouts_keep_first_rf4map_page(self):
        src='https://rf4map.ru/points'
        req=[]
        def fetch(url):
            req.append(url)
            if 't.me/' in url:raise TimeoutError('simulated connection timeout')
            if url==src:return 'fixture'
            raise ValueError('simulated failed subsequent page')
        report=dict(id='m1',src='RF4MAP',url=src+'/1',lake='Медное',xy='56:50',
                    t=1999,note='Отчёт',farm=False)
        old=dict(report,id='p2',src='Перчик',t=1900)
        seed={'rows':[old],'sources':{},'asof':100,'errors':[]}
        with patch.object(collector.core,'get',side_effect=fetch), \
             patch.object(collector.core,'points',return_value=[report]), \
             patch.object(collector.core,'stream',return_value=''), \
             patch.object(collector.time,'time',return_value=2000), \
             patch.object(collector.time,'sleep'),patch.object(collector,'cache_photos'):
            d=collector.collect(seed)
        self.assertEqual(len([u for u in req if 't.me/' in u]),2)
        self.assertEqual(next(u for u in req if 't.me/' in u),collector.core.TG)
        self.assertEqual(d['asof'],2000)
        self.assertEqual(d['refresh']['farmSources'],['RF4MAP'])
        self.assertEqual({r['id'] for r in d['rows']},{'m1','p2'})
        self.assertIn('Перчик',d['errors'])
        self.assertIn('RF4MAP · не все страницы',d['errors'])
        collector.blocked_hosts.clear()
        collector.transport_failures.clear()

    def test_telegram_retains_recent_posts_when_archive_page_fails(self):
        row={'id':'p20','note':'','fish':'Щука','farm':False}
        html='<div data-post="rr4pepper/20"><div class="tgme_widget_message_text">Улов</div></div>'
        with patch.object(collector,'deep',True), \
             patch.object(collector,'get',side_effect=[html,TimeoutError()]), \
             patch.object(collector.core,'pepper',return_value=[row]):
            result=collector.telegram({'p20'})
        self.assertTrue(result.incomplete)
        self.assertEqual([r['id'] for r in result],['p20'])

    def test_offline_does_not_move_snapshot_or_refetch_album(self):
        seed=json.loads((ROOT/'desktop'/'snapshot.json').read_text(encoding='utf8'))
        sample=copy.deepcopy(seed)
        ref='https://rf4map.ru/points'
        with patch.object(collector,'get',side_effect=HTTPError(ref,403,'Forbidden',{},None)), \
             patch.object(collector,'cache_photos') as album:
            result=collector.collect(sample)
        self.assertEqual(result['asof'],seed['asof'])
        self.assertEqual(result['refresh']['farmSources'],[])
        self.assertTrue(result['errors'])
        self.assertGreater(len(result['rows']),0)
        self.assertEqual(result['albums'],seed['albums'])
        album.assert_not_called()

    def test_cluster_detail_does_not_inherit_neighbor_coordinates_or_notes(self):
        points=[{'id':201,'notes':'Улов с координатами','positionX':51.9,'positionY':30.1,
                 'clip':5,'createdAt':'2026-12-15T20:00:00+00:00'},
                {'id':202,'notes':'Улов без координат','clip':9,'createdAt':'2026-12-15T20:30:00+00:00'}]
        example={'url':'https://rf4map.ru/points/42','lake':'Медное','xy':'17:18','spot':'Чужая бровка'}
        with patch.object(collector.core,'stream',return_value=json.dumps({'points':{'items':points}},separators=(',',':'))):
            a,b=collector.detail('fixture',example)
        self.assertEqual((a['xy'],a['clip'],a['spot'],a['exact']),('52:30',5,'',True))
        self.assertEqual((b['xy'],b['clip'],b['spot'],b['exact']),('',9,'',False))

    def test_quick_refresh_keeps_cache_and_reads_all_report_sources(self):
        seed=json.loads((ROOT/'desktop'/'snapshot.json').read_text(encoding='utf8'))
        seed['errors']=['Рекорды']
        stamp=seed['asof']+100
        expected_albums=seed['albums']
        expected_stats=seed['stats']
        expected_sources=dict(seed['sources'])
        primary=dict(id='p999999',lake='Медное',src='Перчик',t=stamp-1,
                     note='',fish='Щука',xy='56:50',farm=False)
        with patch.object(collector,'quick',True),patch.object(collector.time,'time',return_value=stamp), \
             patch.object(collector,'points',return_value=[dict(primary,id='m999999',src='RF4MAP')]) as rf, \
             patch.object(collector,'telegram',return_value=[primary]), \
             patch.object(collector,'channels',return_value=[('Все точки',[dict(primary,id='g999999',src='Все точки')])]), \
             patch.object(collector,'max_channel',return_value=[dict(primary,id='x999999',src='Перчик · MAX')]), \
             patch.object(collector,'get') as detail,patch.object(collector,'stats') as stats, \
             patch.object(collector,'cache_photos') as album:
            d=collector.collect(seed)
        rf.assert_called_once()
        stats.assert_not_called()
        detail.assert_not_called()
        album.assert_not_called()
        self.assertEqual(d['asof'],stamp)
        self.assertEqual(set(d['refresh']['farmSources']),{'Все точки','RF4MAP','Перчик','Перчик · MAX'})
        self.assertEqual(d['albums'],expected_albums)
        self.assertEqual(d['stats'],expected_stats)
        self.assertEqual(d['sources'].get('Рекорды'),expected_sources.get('Рекорды'))
        self.assertIn('Рекорды',d['errors'])

    def test_successful_report_advances_archive_cutoff(self):
        seed={'rows':[],'sources':{},'asof':100,'errors':[]}
        report={'id':'p1','src':'Перчик','url':'https://t.me/rr4pepper/1','lake':'Медное','xy':'56:50',
                't':1999,'note':'810 серебра за 60 минут','farm':True}
        with patch.object(collector.time,'time',return_value=2000), \
             patch.object(collector,'channels',return_value=[]), \
             patch.object(collector,'telegram',return_value=[report]), \
             patch.object(collector,'get',side_effect=ValueError), \
             patch.object(collector,'cache_photos') as album:
            result=collector.collect(seed)
        self.assertEqual(result['asof'],2000)
        self.assertEqual(result['refresh']['farmSources'],['Перчик'])
        self.assertEqual(result['rows'][0]['earn']['total'],810)
        album.assert_called_once()

if __name__=='__main__':unittest.main()
