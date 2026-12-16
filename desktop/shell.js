let focusLake='',chartHours=72,sourceOnly='',refreshFailed=false
const farmPeriods=[[24,'24 ч'],[72,'3 дня'],[168,'7 дней'],[720,'30 дней']]
let farmHours=read('farmHours',168)
if(!farmPeriods.some(([n])=>n===farmHours))farmHours=168
const bridge=window.chrome?.webview
const tell=message=>bridge?.postMessage(message)
const links={'Перчик · MAX':'https://max.ru/rr4pepper','Перчик':'https://t.me/s/rr4pepper','Перчик · фарм':'https://t.me/s/rr4pepper?q=фарм',
 'Все точки':'https://t.me/s/RussianFishRR4','RF4MAP · TG':'https://t.me/s/rf4map','RF4MAP':map+'points',
 'Рекорды':map+'statistics','ФармТроф':ft,'Море':map+'location/17','Наживки':map+'fishes','Точки':map+'points'}

function refreshWarning(){
 const errors=D.errors||[], noFeeds=D.refresh?.farmSources?.length===0
 const stale=now()-D.asof>21600
 if(!refreshFailed&&!noFeeds&&!stale&&!errors.length)return ''
 const detail=errors.length?'<details><summary>Источники с ошибками · '+errors.length+'</summary>'+e(errors.join(', '))+'</details>':''
 const title=refreshFailed||noFeeds?'Обновить отчёты не удалось.':stale?'Снимку больше шести часов.':'Часть источников не обновилась.'
 return '<div class="note">'+title+' Периоды считаются от снимка на '+fmt(D.asof)+' МСК.'+detail+'</div>'
}

function reportLinks(r){
 return '<span class="source-label">'+e(r.src||'Источник не указан')+'</span>'
}

function photoURL(raw){
 if(typeof raw==='string'&&/^https:\/\/i\.oneme\.ru\/i\?r=[A-Za-z0-9_-]{10,512}$/.test(raw))return raw
 if(typeof raw!=='string'||!/^https:\/\/(?:cdn\d+\.(?:telesco\.pe|telegram-cdn\.org)|sun\d+-\d+\.(?:vkuserphoto\.ru|userapi\.com))\/[^\s\\]+$/.test(raw))return ''
 return raw
}

function reportPhotos(r){
 if(!Array.isArray(r.photos))return []
 return r.photos.slice(0,10).map((raw,i)=>{
   const key=r.id+'-'+i, oldName=key+'.jpg'
   const variants=r.photoVariants?.[i]
   const remote=unique([r.photoOriginals?.[i],...(Array.isArray(variants)?variants.slice(0,2):[]),raw].map(photoURL).filter(Boolean))
   const current=Array.isArray(D.photoCache?.[key])?D.photoCache[key]:[]
   const cached=current.filter(p=>p&&remote.includes(p.url)&&typeof p.file==='string'&&p.file.startsWith(key+'-'))
     .map(p=>photoCacheURL('https://albums.oxygen.example/'+p.file)).filter(Boolean)
   // Pre-migration entries lack a URL fingerprint. Only retain legacy
   // fallbacks for albums with fixed, reviewed attachment indices.
   const legacy=r.verified&&!D.photoCache&&Array.isArray(D.albums)&&D.albums.includes(oldName)
     ?photoCacheURL('https://albums.oxygen.example/'+oldName):''
   const candidates=unique([...remote,...cached,legacy].filter(Boolean))
   const comparison=unique([...remote,...cached])
   const preview=unique([...cached,legacy,photoURL(raw),...remote].filter(Boolean))
   return {i,src:candidates[0],candidates,comparison,preview,label:r.labels?.[i]||'Фото '+(i+1)}
 }).filter(p=>p.src)
}

function farmImage(p,thumb=false){
 const [src,...fallbacks]=thumb?p.preview:p.candidates
 const fallback=fallbacks.length?' data-fallback="'+e(fallbacks[0])+'"':''
 const rest=fallbacks.length>1?' data-next-fallback="'+e(fallbacks[1])+'"':''
 const queue=fallbacks.length>2?' data-more-fallbacks="'+e(JSON.stringify(fallbacks.slice(2)))+'"':''
 const attrs=thumb?' loading="lazy"':' data-compare="'+e(JSON.stringify(p.comparison))+'"'
 return '<img src="'+e(src)+'"'+fallback+rest+queue+attrs+' decoding="async" referrerpolicy="no-referrer" alt="'+e(p.label)+'" onload="farmPhotoSize(this)" onerror="farmPhotoError(this)">'
}

function photoCacheURL(raw){
 return bridge&&typeof raw==='string'&&/^https:\/\/albums\.oxygen\.example\/[mpgvx]\d+-\d(?:-[a-f0-9]{16})?\.jpg$/.test(raw)?raw:''
}

function photoSources(raw){
 try{
   const urls=JSON.parse(raw)
   if(Array.isArray(urls))return unique(urls.slice(0,8).map(s=>photoURL(s)||photoCacheURL(s)).filter(Boolean))
 }catch{}
 return []
}

function setPhotoFallbacks(img,urls){
 for(const key of ['fallback','nextFallback','moreFallbacks'])delete img.dataset[key]
 if(urls[0])img.dataset.fallback=urls[0]
 if(urls[1])img.dataset.nextFallback=urls[1]
 if(urls.length>2)img.dataset.moreFallbacks=JSON.stringify(urls.slice(2))
}

const failedPhotoURLs=new WeakMap()

function farmPhotoError(img){
 const current=img.currentSrc||img.src
 if(current){
   const failed=failedPhotoURLs.get(img)||new Set()
   failed.add(current)
   failedPhotoURLs.set(img,failed)
 }
 const fallback=photoURL(img.dataset.fallback)||photoCacheURL(img.dataset.fallback)
 setPhotoFallbacks(img,[img.dataset.nextFallback,...photoSources(img.dataset.moreFallbacks)].filter(Boolean))
 if(fallback){img.src=fallback;return}
 img.hidden=true
 const frame=img.parentElement
 if(!frame)return
 frame.classList.add('expired')
 if(frame.classList.contains?.('album-photo')){
   frame.disabled=true
   frame.closest('.album').querySelector('.photo-resolution').textContent='Снимок недоступен.'
 }
}

function showPhotoSize(img){
 if(!img.naturalWidth||!img.naturalHeight)return
 const frame=img.parentElement
 if(!frame?.classList.contains('album-photo'))return
 const gallery=frame.closest('.album')
 const output=gallery.querySelector('.photo-resolution')
 img.style.setProperty('--photo-native-width',img.naturalWidth/Math.max(1,window.devicePixelRatio||1)+'px')
 output.textContent=img.naturalWidth+' × '+img.naturalHeight+' пикс.'+
   (img.naturalWidth<1000?' · Небольшой снимок':'')+
   (photoCacheURL(img.currentSrc||img.src)?' · Локальная копия':'')
 frame.disabled=false
 frame.classList.remove('expired')
}

// Measure decoded dimensions rather than guessing from URLs, file sizes or
// the source's advertised widths. Only inspect variants of the selected photo.
function farmPhotoSize(img){
 showPhotoSize(img)
 const frame=img.parentElement
 if(!frame?.classList.contains('album-photo')||!img.naturalWidth||!img.naturalHeight||img.dataset.compared)return
 img.dataset.compared='true'
 const url=img.currentSrc||img.src
 const versions=photoSources(img.dataset.compare)
 let best=img
 const score=image=>image.naturalWidth*image.naturalHeight
 const rank=url=>{const i=versions.indexOf(url);return i<0?versions.length:i}
 const failed=failedPhotoURLs.get(img)
 for(const alternative of versions.filter(v=>v!==url&&!failed?.has(v))){
   const probe=new Image()
   probe.decoding='async'
   probe.referrerPolicy='no-referrer'
   probe.alt=img.alt
   probe.onload=()=>{
     if(!frame.isConnected||frame.querySelector('img')!==best||!probe.naturalWidth||!probe.naturalHeight)return
     if(score(probe)<score(best)||score(probe)===score(best)&&rank(alternative)>=rank(best.currentSrc||best.src))return
     best.replaceWith(probe)
     best=probe
     showPhotoSize(best)
     const viewer=frame.closest('.album').querySelector('.photo-viewer[open]')
     if(viewer)viewer.querySelector('.photo-full-image').src=alternative
   }
   probe.src=alternative
 }
}

function selectPhoto(button){
 const gallery=button.closest('.album')
 const frame=gallery.querySelector('.album-photo')
 gallery.querySelectorAll('.album-thumb').forEach(el=>el.setAttribute('aria-pressed',el===button))
 frame.classList.remove('expired')
 frame.disabled=true
 gallery.querySelector('.photo-resolution').textContent='Загрузка снимка…'
 const caption=button.getAttribute('aria-label')
 gallery.querySelector('.photo-caption').textContent=caption
 // A thumbnail may be expired or a separate smaller asset. Never clone it
 // into the main view; decode this item's permitted larger source instead.
 const [url,...alternatives]=photoSources(button.dataset.sources)
 const img=document.createElement('img')
 img.alt=caption
 img.referrerPolicy='no-referrer'
 img.decoding='async'
 img.onload=()=>farmPhotoSize(img)
 img.onerror=()=>farmPhotoError(img)
 img.dataset.compare=button.dataset.compare
 frame.querySelector('img').replaceWith(img)
 if(!url){farmPhotoError(img);return}
 setPhotoFallbacks(img,alternatives)
 img.src=url
 if(img.complete&&img.naturalWidth)farmPhotoSize(img)
}
function photoFit(valid,viewport,ratio=window.devicePixelRatio||1){
 const max=valid/Math.max(1,ratio)
 return Math.min(max,viewport)
}

function renderPhotoZoom(viewer){
 const img=viewer.querySelector('.photo-full-image')
 const pan=viewer.querySelector('.photo-pan')
 if(!img.naturalWidth||!img.naturalHeight)return
 const fit=Math.min(photoFit(img.naturalWidth,pan.clientWidth),photoFit(img.naturalHeight,pan.clientHeight)*img.naturalWidth/img.naturalHeight)
 const actual=img.naturalWidth/Math.max(1,window.devicePixelRatio||1)
 const mode=viewer.dataset.zoom
 const shown=Math.max(1,Math.floor(mode==='pixels'?actual*2:mode==='native'?actual:fit))
 img.style.width=shown+'px'
 img.classList.toggle('photo-pixels',mode==='pixels')
 img.hidden=false
 viewer.querySelector('.photo-full-failure').hidden=true
 viewer.querySelector('.photo-fit').setAttribute('aria-pressed',mode==='fit')
 viewer.querySelector('.photo-native').setAttribute('aria-pressed',mode==='native')
 viewer.querySelector('.photo-pixel-zoom').setAttribute('aria-pressed',mode==='pixels')
 viewer.querySelector('.photo-full-size').textContent=img.naturalWidth+' × '+img.naturalHeight+' пикс.'+
   (mode==='pixels'?' · Пиксели увеличены, деталей не добавлено':'')
 if(mode==='fit'){pan.scrollLeft=0;pan.scrollTop=0}
}

function photoZoom(viewer,mode){
 viewer.dataset.zoom=mode
 renderPhotoZoom(viewer)
}

function dragPhoto(pan,event){
 if(event.type==='pointerdown'){
   if(event.pointerType!=='mouse'||event.button!==0||pan.scrollWidth<=pan.clientWidth&&pan.scrollHeight<=pan.clientHeight)return
   pan.photoDrag={x:event.clientX,y:event.clientY,left:pan.scrollLeft,top:pan.scrollTop}
   pan.setPointerCapture(event.pointerId)
   pan.classList.add('dragging')
   event.preventDefault()
 }else if(event.type==='pointermove'&&pan.photoDrag){
   pan.scrollLeft=pan.photoDrag.left+pan.photoDrag.x-event.clientX
   pan.scrollTop=pan.photoDrag.top+pan.photoDrag.y-event.clientY
 }else if(event.type==='lostpointercapture'){
   pan.photoDrag=null
   pan.classList.remove('dragging')
 }
}

function openPhotoViewer(button){
 const preview=button.querySelector('img')
 if(!preview.naturalWidth||preview.hidden)return
 const gallery=button.closest('.album')
 const viewer=gallery.querySelector('.photo-viewer')
 const selected=gallery.querySelector('.album-thumb[aria-pressed=true]')
 const img=viewer.querySelector('.photo-full-image')
 const url=photoURL(preview.currentSrc||preview.src)||photoCacheURL(preview.currentSrc||preview.src)
 if(!url)return
 const caption=selected?.getAttribute('aria-label')||preview.alt
 viewer.querySelector('.photo-full-caption').textContent=caption
 viewer.querySelector('.photo-full-size').textContent='Загрузка снимка…'
 viewer.querySelector('.photo-full-failure').hidden=true
 img.hidden=true
 // The enlarged view uses the already selected source and never opens a browser.
 if(!viewer.open)viewer.showModal()
 viewer.dataset.zoom='fit'
 img.alt=caption
 img.src=url
 if(img.complete&&img.naturalWidth)renderPhotoZoom(viewer)
}

function photoLargeError(img){
 img.hidden=true
 const viewer=img.closest('.photo-viewer')
 viewer.querySelector('.photo-full-size').textContent='Снимок недоступен'
 viewer.querySelector('.photo-full-failure').hidden=false
}

function photoFullscreen(button){
 const viewer=button.closest('.photo-viewer')
 const stage=viewer.querySelector('.photo-stage')
 if(document.fullscreenElement===stage){document.exitFullscreen().catch(()=>{});return}
 const unavailable=()=>{viewer.querySelector('.photo-full-size').textContent='Полноэкранный режим недоступен. Снимок открыт здесь.'}
 if(stage.requestFullscreen)stage.requestFullscreen().catch(unavailable)
 else unavailable()
}

function resizePhotoView(){
 const active=document.querySelector('.photo-viewer[open]')
 if(active)renderPhotoZoom(active)
}
window.addEventListener?.('resize',resizePhotoView)
document.addEventListener?.('fullscreenchange',resizePhotoView)

function album(r){
 const photos=reportPhotos(r)
 if(!photos.length)return '<p class="no-photo">Источник не передал снимки этой публикации.</p>'
 const main=photos.find(p=>p.i===r.main)||photos[0]
 const title=p=>'Фото '+(p.i+1)+(r.labels?.[p.i]?' · '+p.label:'')
 return '<div class="album">'+
   '<button class="album-photo" aria-label="Открыть фото крупно" disabled onclick="openPhotoViewer(this)">'+
   farmImage(main)+'<span>Источник не передал доступный снимок.</span></button>'+
   '<div class="line"><b class="photo-caption">'+e(title(main))+'</b><small class="photo-resolution" aria-live="polite">Загрузка снимка…</small></div>'+
   '<div class="album-strip">'+photos.map(p=>'<button class="album-thumb" data-sources="'+e(JSON.stringify(p.candidates))+'" data-compare="'+e(JSON.stringify(p.comparison))+'" aria-label="'+e(title(p))+'" aria-pressed="'+(p===main)+'" onclick="selectPhoto(this)">'+
   farmImage(p,true)+'<span>'+e(p.label)+'</span></button>').join('')+'</div>'+
   '<dialog class="photo-viewer" aria-label="Снимок из отчёта" data-zoom="fit" onclose="if(this.contains(document.fullscreenElement))document.exitFullscreen().catch(()=>{})">'+
   '<div class="photo-stage"><div class="photo-full-tools"><div><b class="photo-full-caption"></b><small class="photo-full-size" aria-live="polite"></small></div>'+
   '<div class="cmds"><button class="photo-fit" aria-pressed="true" onclick="photoZoom(this.closest(\'dialog\'),\'fit\')">Вписать</button>'+
   '<button class="photo-native" aria-pressed="false" onclick="photoZoom(this.closest(\'dialog\'),\'native\')">1:1</button>'+
   '<button class="photo-pixel-zoom" aria-pressed="false" title="Увеличить исходные пиксели без дорисовки" onclick="photoZoom(this.closest(\'dialog\'),\'pixels\')">Пиксели ×2</button>'+
   '<button onclick="photoFullscreen(this)">Полный экран</button><button aria-label="Закрыть фото" onclick="this.closest(\'dialog\').close()">×</button></div></div>'+
   '<div class="photo-pan" tabindex="0" aria-label="Фотография. Если снимок больше окна, перетаскивай или прокручивай его." onpointerdown="dragPhoto(this,event)" onpointermove="dragPhoto(this,event)" onlostpointercapture="dragPhoto(this,event)">'+
   '<img class="photo-full-image" referrerpolicy="no-referrer" alt="" hidden onload="renderPhotoZoom(this.closest(\'dialog\'))" onerror="photoLargeError(this)">'+
   '<p class="photo-full-failure" hidden>Источник не передал доступный снимок.</p></div></div></dialog></div>'
}

function pointLabel(r){
 return r.xy?(r.exact===false?'Центр группы ≈ '+r.xy:r.xy):''
}
function measurement(r){
 const a=r.earn
 if(!a||!Number.isFinite(a.total)||!Number.isInteger(a.minutes)||a.minutes<20||a.minutes>360)return
 const rate=a.total*60/a.minutes
 if(rate<1||rate>5000)return
 const flags=[]
 if(a.minutes<60)flags.push('Короткая сессия')
 if(a.lower)flags.push('Нижняя граница')
 if(a.approx)flags.push('Оценка автора')
 if(a.includesCafe)flags.push('С кафе')
 return {rate,flags,amount:(a.lower?'≥ ':a.approx?'≈ ':'')+num(a.total)+' за '+a.minutes+' мин',
   hourly:(a.lower?'≥ ':a.approx||a.minutes!==60?'≈ ':'')+num(Math.round(rate*100)/100)}
}

let farmReportBack=null
function backFromFarmReport(){
 const previous=farmReportBack
 farmReportBack=null
 if(!previous){$('modal').close();return}
 show(previous.content)
 $('modal').scrollTop=previous.scroll
}

function openFarmReport(id){
 // One row, including its own annotations and album. Never fall back to a
 // different post when a refresh drops this id or a detail is missing.
 const r=D.rows.find(p=>p.id===id)
 if(!r){show('<h2>Публикация больше не доступна в этом снимке.</h2>');return}
 farmReportBack=$('modal').open?{content:$('inside').innerHTML,scroll:$('modal').scrollTop}:null
 const a=measurement(r)
 const full=(r.body||r.note||'').trim()
 const fields=[['Координаты',pointLabel(r)],['Клипса',r.clip?r.clip+' м':''],['Ориентир',r.spot],
  ['Рыба',r.fish],['Насадка / приманка',r.bait],['Оснастка / проводка',r.rig],
  ['Поводок',r.lead],['Крючок',r.hook],['Прикормка',r.food],['ПВА',r.pva]]
 const detail=fields.map(([name,value])=>'<dt>'+name+'</dt><dd>'+(value?e(value):'<span class="dim">Нет данных</span>')+'</dd>').join('')
 const result=a?'<div class="report-amount"><strong>'+a.hourly+' серебра / ч</strong><small>'+
   a.amount+' · '+e(r.earn.basis||'По публикации')+'</small>'+
   (a.flags.length?'<b>'+a.flags.join(' · ')+'</b>':'')+'</div>':'<p>Нет однозначной суммы за указанное время. В расчёт не входит.</p>'
 show('<article class="farm-report"><div class="line">'+btn('← К отчётам','backFromFarmReport()','link')+'</div><h2>'+e(r.lake)+'</h2><p>'+fmt(r.t)+' МСК · '+reportLinks(r)+' · № '+e(r.id)+'</p>'+pointEarningsPanel(r,true)+
   '<div class="report-columns"><div>'+result+'<dl>'+detail+'</dl></div>'+album(r)+'</div>'+
   (full?'<div class="report-note"><h3>'+(r.body?'Сохранённый текст публикации':'Комментарий')+
     '</h3><p style="white-space:pre-wrap">'+e(full)+'</p></div>':'<p class="dim">Текст публикации недоступен в этом снимке.</p>')+
   '<small>Все детали относятся к одному отчёту. Сумма не гарантирует такой же улов и не учитывает твои расходы.</small></article>')
}
function help(){
 show('<h2>Как пользоваться Oxygen</h2>'+document.getElementById('guide').innerHTML)
}
function catalog(){
 const a=D.w.filter(([f,,,ls])=>(!lake||ls.includes(lake))&&norm([f,...(D.book[f]?.baits||[])].join()).includes(norm(q)))
 return box('Справочник наживок · '+a.length,'<p>'+link(map+'fishes','RF4MAP')+' · популярные варианты по видам за весь доступный период. Выбери рыбу, чтобы увидеть веса, водоёмы и отчёты.</p>'+table(['Вид','Наживки и приманки','Водоёмы'],a.map(([f])=>[btn(f,call('fishInfo',f),'link'),e(D.book[f]?.baits.join(' · ')||'—'),e(D.book[f]?.waters.join(', ')||'—')])))
}
function baitDetails(b){return e(b.slice(0,4).join(' · '))+(b.length>4?'<details><summary>Ещё '+(b.length-4)+'</summary>'+e(b.slice(4).join(' · '))+'</details>':'')}
function fishInfo(f){
 let [,t,w,ls]=D.w.find(x=>x[0]===f),a=rows.filter(x=>norm(x.fish)===norm(f))
 let info=D.ranges[f],b=D.book[f],marine=D.sea.find(x=>x[0]===f)
 let baits=unique([...(b?.baits||[]),...(marine?.[1]||[])])
 show('<h2>'+e(f)+'</h2><p>'+e(info?.tier)+' · '+e(ls.join(', '))+'</p>'+table(['Весовая категория','От, кг'],Object.entries(info?.grades||{'Трофей':t,'Редкий трофей':w}).map(([k,v])=>[e(k),num(v)]))+
 (info?.live?'<p>Живец · '+e(info.live)+' кг</p>':'')+'<small>'+link(ft,'ФармТроф')+'</small>'+
 (baits.length?'<h3>На что ловят</h3><div>'+baitDetails(baits)+'</div><p>'+link(map+'fishes','Справочник RF4MAP')+'</p>':'')+
 '<h3>Публикации · '+a.length+'</h3>'+list(a,2000))
}
function lakeChart(a){
 let buckets=Array.from({length:24},()=>0),step=chartHours*150
 for(let r of a){let i=23-Math.floor((D.asof-r.t)/step);if(i>=0)buckets[i]++}
 let max=Math.max(1,...buckets)
 return '<div class="line"><b>Публикации на водоёме</b>'+pick([[24,'Сутки'],[72,'3 дня'],[168,'Неделя']],chartHours,'chartHours=+this.value;activeXY="";community()')+'</div><div class="ticks" role="img" aria-label="Число публикаций по времени">'+buckets.map((v,i)=>'<div title="'+fmt(D.asof-(24-i)*step)+' · '+v+'"><i style="height:'+((v/max)*76)+'%"><span>'+(v||'')+'</span></i></div>').join('')+'</div><div class="line time"><small>'+fmt(D.asof-chartHours*3600)+'</small><small>'+a.length+' за период</small><small>'+fmt(D.asof)+'</small></div>'
}
let activeXY=''
function selectLake(l){focusLake=l;activeXY='';community()}
function field(x,a){
 const places=group(a.filter(r=>/^\d{1,4}:\d{1,4}$/.test(r.xy)),r=>r.xy)
 places.sort((u,v)=>v[1].filter(r=>r.farm).length-u[1].filter(r=>r.farm).length)
 let chosen=places.find(t=>t[0]===activeXY)||places[0]
 if(!chosen)return ''
 let [xy,records]=chosen
 let point=records.find(r=>r.farm)||records[0]
 const all=places.map(([k])=>k.split(':').map(Number))
 const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),minX=Math.min(...xs),minY=Math.min(...ys)
 const dx=Math.max(...xs)-minX,dy=Math.max(...ys)-minY,s=Math.min(78/Math.max(1,dx),32/Math.max(1,dy))
 const dots=places.map(([k,rs],i)=>{
   let px=50+(xs[i]-minX-dx/2)*s,py=50-(ys[i]-minY-dy/2)*s*2.35
   return '<button aria-label="Точка '+k+'" title="'+k+' · '+rs.length+' шт." class="pin" aria-pressed="'+(k===xy)+'" style="left:'+px+'%;top:'+py+'%" onclick="activeXY=\''+k+'\';community()"></button>'
 }).join('')
 const mark=point.spot|| (point.clip?'Клипса '+point.clip+' м':'Координаты из отчёта')
 return '<div class="field"><div><div class="line"><small>Координаты из отчётов</small></div><div class="seaDots">'+dots+'<span>С ↑</span></div></div><div class="marker"><small>'+e(mark)+'</small><div class="mark">'+xy+'</div><b>'+e(point.fish||'Фарм серебра')+'</b><p>'+e(point.bait||point.note||point.spot||'Подробнее в публикации')+'</p>'+btn('Открыть отчёты · '+records.length,call('openPoint',[x.l,xy]),'link')+'</div></div>'
}
function setFarmHours(h){
 if(!farmPeriods.some(([n])=>n===h))return
 farmHours=h;save('farmHours',h);render()
}

function farmResults(posts){
 const measured=[],unpriced=[],reposts=[],chosen=[],seen=new Set()
 for(const r of posts){
   if(!(r.farm||r.earn)||!r.id||seen.has(r.id))continue
   seen.add(r.id)
   const a=measurement(r)
   if(a)measured.push({r,a})
   else unpriced.push({r})
 }
 // Prefer a whole manually reviewed report to an apparent repost. Comparing
 // amount, time and location is only a hint; keep suspected reposts viewable.
 measured.sort((x,y)=>Number(!!y.r.verified)-Number(!!x.r.verified)||y.r.t-x.r.t)
 for(const item of measured){
   const {r}=item
   const same=chosen.some(({r:p})=>r.lake===p.lake&&Math.abs(r.t-p.t)<10800&&
     r.earn.minutes===p.earn.minutes&&r.earn.total===p.earn.total&&
     ((r.xy&&r.xy===p.xy&&r.exact!==false&&p.exact!==false)||
      (r.origin&&r.origin===p.origin)||(r.note?.length>=40&&norm(r.note)===norm(p.note))))
   if(same)reposts.push(item)
   else chosen.push(item)
 }
 const rated=chosen.filter(x=>!x.a.flags.length).sort((a,b)=>b.a.rate-a.a.rate||b.r.t-a.r.t)
 const limited=chosen.filter(x=>x.a.flags.length).sort((a,b)=>b.r.t-a.r.t)
 return {rated,limited,reposts,unpriced:unpriced.sort((a,b)=>b.r.t-a.r.t)}
}

function farmRow({r,a},index){
 const hasRank=Number.isInteger(index)
 const photos=reportPhotos(r).length
 const rig=r.rig||r.fish||''
 const loc=pointLabel(r)||r.spot||'Точка не указана'
 const clip=r.clip?'Клипса '+e(r.clip)+' м':'Без данных о клипсе'
 return '<button class="farm-row" data-id="'+e(r.id)+'" onclick="'+e(call('openFarmReport',r.id))+'">'+
   '<span class="rank">'+(hasRank?index+1:'·')+'</span>'+
   '<span class="farm-place"><b>'+e(r.lake)+'</b><small>'+e(loc)+'</small></span>'+
   '<span class="farm-setup"><b>'+e(r.bait||'Насадка не указана')+'</b><small>'+clip+(rig?' · '+e(rig):'')+'</small></span>'+
   '<span class="farm-source">'+fmt(r.t)+'<small>'+e(r.src)+(photos?' · '+photos+' фото':'')+'</small></span>'+
   '<span class="farm-rate">'+(a?'<b>'+a.hourly+'</b><small>'+a.amount+'</small>':'<small>Нет суммы за время</small>')+'</span>'+
   '<span aria-hidden="true" class="farm-go">›</span>'+
   (a?.flags.length?'<span class="farm-flags">'+a.flags.join(' · ')+'</span>':'')+'</button>'
}

function extraReports(title,caption,items){
 if(!items.length)return ''
 return '<details class="farm-extra"><summary>'+title+' · '+items.length+'</summary><p>'+caption+'</p>'+
   items.map(item=>farmRow(item)).join('')+'</details>'
}

function automaticFarm(){
 const {rated,limited,reposts,unpriced}=farmResults(recent(D.rows,farmHours))
 const periods='<div class="farm-switch" role="group" aria-label="Период до даты снимка">'+farmPeriods.map(([h,label])=>
   '<button data-hours="'+h+'" aria-pressed="'+(farmHours===h)+'" onclick="setFarmHours('+h+')">'+label+'</button>').join('')+'</div>'
 const sparse=rated.length<3?'<span class="gold">Мало данных. </span>':''
 const wider=farmPeriods.find(([h])=>h>farmHours&&farmResults(recent(D.rows,h)).rated.length)
 const none='<div class="empty">За этот период нет сопоставимых результатов.'+
   '<div class="cmds">'+(wider?btn('Показать '+wider[1],'setFarmHours('+wider[0]+')','primary'):'')+'</div></div>'
 const head='<div class="farm-row farm-heading"><span>№</span><span>Водоём и точка</span><span>Насадка и снасть</span><span>Дата, МСК</span><span>Серебро / ч</span><span></span></div>'
 return '<section class="box board"><div class="line"><strong>Отчёты игроков</strong>'+periods+'</div>'+
   '<div class="farm-intro"><h2>Фарм по отчётам</h2><small>В рейтинге: '+rated.length+'</small></div>'+
   '<p>'+sparse+'В каждой строке один выезд от 60 минут, без вычета твоих расходов. Нажми, чтобы увидеть снасть и фото.</p>'+
   (rated.length?head+rated.map((item,i)=>farmRow(item,i)).join(''):'')+
   (rated.length?'':none)+
   '<p class="farm-caption">Результаты игроков не гарантируют стабильный доход. Период до '+fmt(D.asof)+' МСК.</p>'+
   extraReports('Вне рейтинга','Короткие сессии, оценки, нижние границы и суммы с кафе. Серебро за час здесь лишь ориентир.',limited)+
   extraReports('Возможные повторы','Похожие отчёты не учитываются дважды. Их данные и фотографии хранятся отдельно.',reposts)+
   extraReports('Без суммы или времени','В этих постах не удалось однозначно связать заработок и длительность. Точки и фотографии доступны.',unpriced)+
   '<div class="line farm-footer">'+btn('Схема точек и график','community()','link')+btn('Все отчёты о фарме','nav(1);hours=farmHours;view="farm";redraw()','link')+'</div></section>'
}

function farms(){
 const hits=recent(rows,72).filter(r=>goals.some(f=>norm(f)===norm(r.fish)&&!done.includes(f))&&r.t>read('seen',0))
 return (hits.length?'<div class="note">'+btn('Обновления по целям · '+hits.length,'showHits()','link')+'</div>':'')+
   automaticFarm()
}
function community(){
 const waters=unique(recent(rows,168).map(r=>r.lake)).sort((a,b)=>a.localeCompare(b,'ru'))
 if(!waters.length){show('<h2>Нет публикаций за неделю до даты снимка</h2>');return}
 if(!waters.includes(focusLake))focusLake=waters[0]
 const a=recent(rows,chartHours).filter(r=>r.lake===focusLake)
 show('<h2>Схема точек и график</h2><div class="tools">'+pick(waters.map(l=>[l,l]),focusLake,'selectLake(this.value)')+'</div>'+
   '<p>Здесь все публикации на водоёме, а не только отчёты о фарме. Частота публикаций не равна частоте поклёвок.</p>'+
   lakeChart(a)+(field({l:focusLake},a.filter(r=>r.exact!==false))||'<p>Нет точных координат за выбранный период.</p>'))
}
function openPoint([l,xy]){show('<h2>'+e(l)+' · '+e(xy)+'</h2>'+btn('К схеме точек','community()','link')+list(recent(rows,chartHours).filter(r=>r.xy===xy&&r.lake===l&&r.exact!==false)))}
function about(){
 const totals={'Рекорды':D.stats.length+' строк','ФармТроф':D.w.length+' вида','Море':D.zones.length+' ориентиров','Наживки':Object.keys(D.book).length+' вида','Точки':'Детали отчётов'}
 const sources=Object.entries(D.sources).map(([k,t])=>{
   const url=links[k]||(k.startsWith('RF4MAP · ')?links['RF4MAP · TG']:'')
   const n=D.rows.filter(r=>r.src===k).length
   return [url?link(url,k):e(k),totals[k]||(n?n+' отчётов':'Поиск по ленте'),fmt(t)]
 })
 show('<h2>Источники и обновления</h2><p>В архиве '+D.rows.length+' записей. Возможных повторов в сводке: '+duplicates+'. Время по Москве.</p>'+
 table(['Источник','В базе','Загрузка'],sources)+
 '<p>В приложении отчёты обновляются при запуске и каждые 30 минут. «Обновить» берёт свежие публикации и не ждёт справочников и скачивания фото в кэш. Если источник недоступен, остаётся последняя копия.</p>'+
 btn('Подробное обновление','syncDeep()','subtle')+
 '<p>«Фарм» сравнивает отдельные отчёты: сумма за сессию × 60 / длительность в минутах. Основание суммы указано в карточке. Вероятные повторы, короткие сессии, оценки, нижние границы и суммы с кафе показаны отдельно. Периоды отсчитываются от снимка.</p>'+
 '<p>Число публикаций зависит от активности сообщества. История неполная. Изменение доли постов не равно изменению вероятности поклёвки.</p><p>Независимый помощник без официального одобрения. Не использует игровой клиент, экран или управление.</p>')
}
function sync(){tell('sync')}
function syncDeep(){if(!$('sync').disabled){$('modal').close();tell('sync-deep')}}
let waiting=false
function install(raw){
 try{
   if(raw){
     const incoming=JSON.parse(raw)
     if(!Array.isArray(incoming.rows)||!incoming.rows.length||!incoming.book||!incoming.sources||
        !Number.isFinite(incoming.asof)||!Array.isArray(incoming.errors)||
        !['w','stats','sea','zones'].every(k=>Array.isArray(incoming[k])))throw Error()
     const prev=D
     try{D=incoming;dedupe();refreshFailed=false;if(tab===6)pointsRefreshArchive();else if(tab!==5)redraw()}
     catch(err){D=prev;dedupe();throw err}
   }else if(tab===6)pointsRefreshArchive();else if(tab!==5)redraw()
   $('sync').disabled=false
   $('sync').textContent='Обновить'
   $('status').textContent=D.refresh?.farmSources?.length===0?'Открыт архив':
     D.errors.length?'Часть данных из архива':'В снимке отчётов · '+num(D.rows.length)
 }catch{failed()}
}
function failed(){
 refreshFailed=true
 $('sync').disabled=false;$('sync').textContent='Повторить';$('status').textContent='Открыт архив'
 $('alerts').innerHTML=refreshWarning()
}
redraw()
if(bridge){
 bridge.addEventListener('message',ev=>{
   let m=ev.data
   if(m==='busy'){$('sync').disabled=true;$('sync').textContent='Обновление…';$('status').textContent='Читаю открытые источники'}
   else if(m==='ready')tell('load')
   else if(m==='error')failed()
   else if(m==='seed'||m.startsWith('data')){
     install(m==='seed'?'':m.slice(4))
     if(!waiting){waiting=true;tell('done');tell('auto')}
   }
 })
 tell('load')
}else{$('sync').hidden=true;install('')}
