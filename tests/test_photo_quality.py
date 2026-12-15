"""Photo variants and byte-preserving cache, no live requests."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import os
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'desktop'),str(ROOT)]
import collector
from fishing import fill_album,photo_versions,restore_album

CDN='https://cdn4.telesco.pe/'
VK='https://sun9-51.vkuserphoto.ru/'
TIME=1_800_000_000

def jpeg(w,h,n=0):
    head=b'\xff\xd8\xff\xc0\x00\x0b\x08'+h.to_bytes(2,'big')+w.to_bytes(2,'big')+b'\x01\x01\x11\x00'
    return head+b'\xff\xda\x00\x08\x01\x01\x00\x00\x3f\x00'+b'\x00'*n+b'\xff\xd9'

def filename(url):
    return 'p42-0-'+sha256(url.encode()).hexdigest()[:16]+'.jpg'

class AlbumQualityTests(unittest.TestCase):
    def test_explicit_sizes_only_within_the_same_photo(self):
        body=f"""
        <a class="tgme_widget_message_photo_wrap" style="background-image:url('{CDN}preview.jpg')">
          <img srcset="{CDN}small.jpg 320w, https://example.net/wrong.jpg 4000w,
                       {CDN}wide.jpg 1600w, {CDN}large,query.jpg?as=3,7 2000w">
        </a>
        <img srcset="{CDN}outside.jpg 4096w">
        <a class="tgme_widget_message_photo_wrap" style="background-image:url('{CDN}another.jpg')"></a>
        """
        row=fill_album({},body)
        self.assertEqual(row['photos'],[CDN+'preview.jpg',CDN+'another.jpg'])
        self.assertEqual(photo_versions(row,0),[CDN+'large,query.jpg?as=3,7',CDN+'wide.jpg',CDN+'preview.jpg'])
        self.assertEqual(photo_versions(row,1),[CDN+'another.jpg'])

    def test_verified_album_preserves_index_after_source_reorders(self):
        previous={'photos':[CDN+'a.jpg',CDN+'b.jpg'],'photoOriginals':{'0':CDN+'a-old.jpg'}}
        current={'photos':[CDN+'b.jpg',CDN+'a.jpg'],
                 'photoVariants':{'0':[CDN+'b-wide.jpg'],'1':[CDN+'a-wide.jpg']}}
        restore_album(current,previous)
        self.assertEqual(current['photos'],previous['photos'])
        self.assertEqual(photo_versions(current,0),[CDN+'a-old.jpg',CDN+'a-wide.jpg',CDN+'a.jpg'])
        self.assertEqual(photo_versions(current,1),[CDN+'b-wide.jpg',CDN+'b.jpg'])

    def test_jpeg_reads_actual_dimensions_and_rejects_junk(self):
        self.assertEqual(collector.jpeg_size(jpeg(2400,1350)),(2400,1350))
        self.assertIsNone(collector.jpeg_size(b'\xff\xd8fake\xff\xd9'))
        self.assertIsNone(collector.jpeg_size(jpeg(16384,16384)))

    def test_keeps_large_source_bytes_and_does_not_reuse_stale_file(self):
        shared=VK+'a.jpg'
        fresh=VK+'b.jpg'
        payload=jpeg(2560,1440,1_200_000)
        open_urls=[]
        class Sources:
            def open(self,request,timeout):
                open_urls.append(request.full_url)
                return BytesIO(payload)
        row={'id':'p42','t':TIME-10,'photos':[fresh],'farm':True}
        d={'rows':[row]}
        with TemporaryDirectory() as temp,patch.dict(os.environ,{'LOCALAPPDATA':temp}), \
             patch.object(collector.time,'time',return_value=TIME),patch.object(collector.time,'sleep'), \
             patch.object(collector,'build_opener',return_value=Sources()):
            folder=Path(temp)/'Oxygen Desktop'/'Albums'
            folder.mkdir(parents=True)
            (folder/filename(shared)).write_bytes(jpeg(320,180))
            (folder/'p42-0.jpg').write_bytes(jpeg(200,100))
            collector.blocked_hosts.clear()
            collector.cache_photos(d)
            self.assertEqual((folder/filename(fresh)).read_bytes(),payload)
            self.assertEqual(d['albums'],[filename(fresh)])
            self.assertEqual(d['photoCache']['p42-0'],[{'file':filename(fresh),'url':fresh,'width':2560,'height':1440}])
            collector.cache_photos(d)
            self.assertEqual(open_urls,[fresh])

    def test_refused_cdn_is_not_retried(self):
        class Blocked:
            def __init__(self):self.urls=[]
            def open(self,request,timeout):
                self.urls.append(request.full_url)
                raise HTTPError(request.full_url,403,'Forbidden',{},None)
        source=Blocked()
        rows=[{'id':f'p{i}','t':TIME-i,'photos':[CDN+f'{i}.jpg'],'farm':True} for i in range(1,5)]
        # A local fixture runs the download queue synchronously; after a
        # denial that host is not requested again in the feed update.
        class Serial:
            def __init__(self,*_):pass
            def __enter__(self):return self
            def __exit__(self,*_):pass
            def map(self,fn,items):return map(fn,items)
        with TemporaryDirectory() as temp,patch.dict(os.environ,{'LOCALAPPDATA':temp}), \
             patch.object(collector.time,'time',return_value=TIME),patch.object(collector.time,'sleep'), \
             patch.object(collector,'build_opener',return_value=source),patch.object(collector,'ThreadPoolExecutor',Serial):
            collector.blocked_hosts.clear()
            collector.cache_photos({'rows':rows})
            self.assertEqual(source.urls,[CDN+'1.jpg'])
            collector.blocked_hosts.clear()

if __name__=='__main__':unittest.main()
