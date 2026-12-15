// Read-only views over public archive reports. The only persisted user state is local.
const recentFishingPointLimit=35
const pointPrefsKey='pointsWorkspace.v1'
const pointCutoff=asof=>Number.isFinite(asof)&&asof>0?Math.floor(asof):Math.floor(Date.now()/1000)
function pointPermalink(raw){
 if(typeof raw!=='string')return ''
 const url=raw.trim().replace(/\/+$/,'')
 const tg=url.match(/^https?:\/\/(?:www\.)?t\.me\/(?:s\/)?([a-z0-9_]+)\/(\d+)(?:\?[^#]*)?$/i)
 if(tg)return 'tg:'+tg[1].toLowerCase()+':'+tg[2]
 const vk=url.match(/^https?:\/\/(?:www\.|m\.)?vk\.com\/wall(-?\d+_\d+)(?:\?[^#]*)?$/i)
 if(vk)return 'vk:'+vk[1]
 // A RF4MAP cluster URL names a location, not an individual publication.
 return /^https?:\/\//i.test(url)&&!/^https?:\/\/(?:www\.)?rf4map\.ru\/points(?:[/?#]|$)/i.test(url)?url:''
}
function pointAliases(row){
 const permalink=pointPermalink(row.url)
 const origin=pointPermalink(row.origin)
 return ['id:'+row.id,permalink,origin.startsWith('vk:')?origin:''].filter(Boolean)
}
function latestFishingPoints(sourceRows,asof,limit=recentFishingPointLimit){
 const cutoff=pointCutoff(asof), source=Array.isArray(sourceRows)?sourceRows:[]
 const result=[], seen=new Set()
 for(const r of source.filter(r=>Number.isSafeInteger(r?.t)&&r.t>0&&r.t<=cutoff&&typeof r.id==='string'&&r.id.trim()).sort((a,b)=>b.t-a.t)){
  const keys=pointAliases(r)
  if(keys.some(k=>seen.has(k)))continue
  keys.forEach(k=>seen.add(k))
  result.push(r)
  if(result.length>=limit)break
 }
 return result
}
function pointIdentity(r){
 const water=typeof r?.lake==='string'?r.lake.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' '):''
 if(!water||r.exact===false||(r.src==='RF4MAP'&&r.exact!==true)||typeof r.xy!=='string')return ''
 const m=r.xy.match(/^\s*(\d{1,4})\s*[:/]\s*(\d{1,4})\s*$/)
 return m?water+'|'+Number(m[1])+':'+Number(m[2]):''
}
let pointArchiveCache={rows:null,asof:null,value:[]}
function pointArchive(){
 if(pointArchiveCache.rows!==D.rows||pointArchiveCache.asof!==D.asof)
  pointArchiveCache={rows:D.rows,asof:D.asof,value:latestFishingPoints(D.rows,D.asof,Infinity)}
 return pointArchiveCache.value
}
const pointHistory=(key,rows=pointArchive())=>key?rows.filter(r=>pointIdentity(r)===key):[]
const pointLimit=80
const pointText=(v,n=240)=>typeof v==='string'?v.slice(0,n):''
function pointSnapshot(row){
 if(!row||typeof row.id!=='string'||!row.id||row.id.length>120||!Number.isSafeInteger(row.t)||row.t<=0)return null
 const v={id:row.id,t:row.t}
 for(const k of ['lake','xy','fish','src','spot','clip','bait','rig','lead','hook','food','pva','url','origin','body','note']){
  const val=k==='clip'&&Number.isFinite(row[k])?String(row[k]):row[k]
  v[k]=pointText(val,k==='body'?8000:k==='note'?1200:k==='url'||k==='origin'?1024:240)
 }
 if(typeof row.exact==='boolean')v.exact=row.exact
 if(row.earn&&typeof row.earn==='object'){
  const a=row.earn
  if(Number.isFinite(a.total)&&Number.isSafeInteger(a.minutes))v.earn={total:a.total,minutes:a.minutes,
   basis:pointText(a.basis),lower:a.lower===true,approx:a.approx===true,includesCafe:a.includesCafe===true}
 }
 if(Array.isArray(row.photos)){
  v.photos=row.photos.slice(0,6).map(p=>pointText(p,1100))
  v.photoOriginals=v.photos.map((_,i)=>pointText(row.photoOriginals?.[i],1100))
  v.photoVariants=v.photos.map((_,i)=>Array.isArray(row.photoVariants?.[i])?row.photoVariants[i].slice(0,2).map(p=>pointText(p,1100)):[])
  v.labels=v.photos.map((_,i)=>pointText(row.labels?.[i],75))
 }
 return v
}
function pointReadPrefs(){
 const raw=read(pointPrefsKey,{})
 const bookmarks=(Array.isArray(raw?.bookmarks)?raw.bookmarks:[]).slice(0,pointLimit).map(pointSnapshot).filter(Boolean)
 const watches=(Array.isArray(raw?.watches)?raw.watches:[]).slice(0,pointLimit).filter(v=>v&&typeof v==='object')
  .map(v=>({key:pointText(v.key,300),lake:pointText(v.lake),xy:pointText(v.xy),seen:Number.isSafeInteger(v.seen)&&v.seen>0?v.seen:0,aliases:Array.isArray(v.aliases)?v.aliases.slice(0,180).map(x=>pointText(x,180)).filter(Boolean):[]}))
  .filter(v=>v.key&&v.lake&&v.xy&&v.seen)
 return {bookmarks,watches}
}
const pointsPrefs=pointReadPrefs()
const pointsUI={view:'feed',filters:{fresh:false,exact:false,rigPhoto:false,clip:false},panel:'',selected:'',compare:[],historyKey:'',historyLabel:'',historyLimit:24,notice:''}
function pointSavePrefs(){save(pointPrefsKey,pointsPrefs)}
function pointResolve(id){
 // Resolve an id or an explicit alias, never a nearby report or a cluster.
 const archive=pointArchive()
 const archived=archive.find(r=>r.id===id)
 if(archived)return archived
 const saved=pointsPrefs.bookmarks.find(r=>r.id===id)
 if(saved){
  const wanted=new Set(pointAliases(saved))
  return archive.find(r=>pointAliases(r).some(a=>wanted.has(a)))||saved
 }
 return null
}
function pointBookmarkIndex(r){
 const keys=new Set(pointAliases(r))
 return pointsPrefs.bookmarks.findIndex(x=>pointAliases(x).some(k=>keys.has(k)))
}
function pointWatchIndex(key){return pointsPrefs.watches.findIndex(x=>x.key===key)}
function pointKnownAliases(key){
 return [...new Set(pointHistory(key).flatMap(pointAliases))].slice(0,180)
}
function pointNewReports(watch,rows=pointArchive()){
 const known=new Set(watch.aliases||[])
 return pointHistory(watch.key,rows).filter(r=>r.t>watch.seen&&!pointAliases(r).some(a=>known.has(a)))
}
function pointGearPhoto(r){
 return reportPhotos(r).find(p=>/\b(?:rig|tackle)\b|сборк|оснаст|снаст/i.test(p.label))
}
function pointFilterRows(rows,filters,asof){
 return rows.filter(r=>(!filters.fresh||r.t>pointCutoff(asof)-21600)&&(!filters.exact||!!pointIdentity(r))&&
  (!filters.rigPhoto||!!pointGearPhoto(r))&&(!filters.clip||(r.clip!==null&&r.clip!==undefined&&String(r.clip).trim()!=='')))
}
function pointsRefresh(focus='',preserveFilter=''){
 if(tab!==6)return
 const scroll=$('points-side')?.scrollTop||0
 render()
 if(!focus&&$('points-side'))$('points-side').scrollTop=scroll
 if(preserveFilter)document.getElementById(preserveFilter)?.focus?.({preventScroll:true})
 if(focus){
  const pane=$('points-side')
  pane?.focus?.({preventScroll:true})
  const box=pane?.getBoundingClientRect?.()
  if(box&&(box.top<0||box.top>window.innerHeight-110))pane.scrollIntoView?.({block:'start'})
 }
}
function pointsRefreshArchive(){
 const scroll=$('points-side')?.scrollTop||0
 const active=document.activeElement?.id||''
 redraw()
 if($('points-side'))$('points-side').scrollTop=scroll
 if(/^points-(?:filter-|view-|side$)/.test(active))$(active)?.focus?.({preventScroll:true})
}
function pointFilter(key,value,id){
 if(!Object.hasOwn(pointsUI.filters,key))return
 pointsUI.filters[key]=value===true
 pointsRefresh('',id)
}
function pointClearFilters(){
 Object.keys(pointsUI.filters).forEach(k=>pointsUI.filters[k]=false)
 pointsRefresh()
 $('points-filter-fresh')?.focus?.({preventScroll:true})
}
function pointView(id){
 if(!['feed','saved','watch'].includes(id))return
 pointsUI.view=id
 pointsUI.notice=''
 pointsRefresh()
 $('points-view-'+id)?.focus?.({preventScroll:true})
}
function pointToggleBookmark(id){
 const r=pointResolve(id)
 if(!r)return
 const i=pointBookmarkIndex(r)
 if(i>=0){pointsPrefs.bookmarks.splice(i,1);pointsUI.notice='Закладка убрана.'}
 else{
  const snapshot=pointSnapshot(r)
  if(!snapshot)return
  if(pointsPrefs.bookmarks.length>=pointLimit){pointsUI.notice='В закладках уже 80 публикаций. Убери одну, чтобы добавить новую.';pointsRefresh();return}
  pointsPrefs.bookmarks.unshift(snapshot)
  pointsUI.notice='Публикация добавлена в закладки.'
 }
 pointSavePrefs()
 pointsRefresh()
}
function pointToggleWatch(id){
 const r=pointResolve(id), key=pointIdentity(r)
 if(!key)return
 const i=pointWatchIndex(key)
 if(i>=0){pointsPrefs.watches.splice(i,1);pointsUI.notice='Отслеживание выключено.'}
 else{
  if(pointsPrefs.watches.length>=pointLimit){pointsUI.notice='Уже отслеживается 80 точек.';pointsRefresh();return}
  pointsPrefs.watches.unshift({key,lake:r.lake,xy:r.xy,seen:pointCutoff(D.asof),aliases:pointKnownAliases(key)})
  pointsUI.notice='Точка отслеживается. Здесь появятся более новые публикации по её координатам.'
 }
 pointSavePrefs()
 pointsRefresh()
}
function pointUnwatch(key){
 const i=pointWatchIndex(key)
 if(i<0)return
 pointsPrefs.watches.splice(i,1)
 pointsUI.notice='Отслеживание выключено.'
 pointSavePrefs()
 pointsRefresh()
}
function pointPreview(id){
 const r=pointResolve(id)
 if(!r)return
 pointsUI.selected=r.id
 pointsUI.panel='preview'
 pointsUI.notice=''
 pointsRefresh('panel')
}
function pointOpenHistory(id){
 const r=pointResolve(id),key=pointIdentity(r)
 if(!key)return
 pointShowHistory(key,r.lake+' · '+r.xy)
}
function pointWatchHistory(key){
 const w=pointsPrefs.watches[pointWatchIndex(key)]
 if(w)pointShowHistory(w.key,w.lake+' · '+w.xy)
}
function pointShowHistory(key,label){
 pointsUI.historyKey=key
 pointsUI.historyLabel=label
 pointsUI.historyLimit=24
 pointsUI.panel='history'
 pointsUI.notice=''
 pointsRefresh('panel')
}
function pointMarkRead(key){
 const w=pointsPrefs.watches[pointWatchIndex(key)]
 if(!w)return
 w.seen=Math.max(w.seen,pointCutoff(D.asof))
 w.aliases=[...new Set([...pointKnownAliases(key),...(w.aliases||[])])].slice(0,180)
 pointSavePrefs()
 pointsUI.notice='Новые отчёты отмечены как прочитанные.'
 pointsRefresh('panel')
}
function pointCompareToggle(id){
 const r=pointResolve(id)
 const i=pointsUI.compare.indexOf(r?.id||id)
 if(i<0&&!r)return
 if(i>=0){pointsUI.compare.splice(i,1);pointsUI.notice='Убрано из сравнения.'}
 else{
  const key=pointIdentity(r)
  if(key&&pointsUI.compare.some(x=>pointIdentity(pointResolve(x))===key)){
   pointsUI.notice='Эта точка уже выбрана. Открой другую точку для сравнения.'
   pointsRefresh()
   return
  }
  if(pointsUI.compare.length===2){
   pointsUI.notice='Можно сравнить две точки. Сначала убери одну из сравнения.'
   pointsRefresh()
   return
  }
  pointsUI.compare.push(r.id)
  pointsUI.notice=''
  if(pointsUI.compare.length===2)pointsUI.panel='compare'
 }
 pointsRefresh(pointsUI.panel==='compare'?'panel':'')
}
function pointCompareOpen(){pointsUI.panel='compare';pointsUI.notice='';pointsRefresh('panel')}
function pointClosePanel(){pointsUI.panel='';pointsUI.notice='';pointsRefresh()}
function pointMoreHistory(){pointsUI.historyLimit+=24;pointsRefresh()}
function pointAction(label,fn,arg,cl=''){
 return btn(label,arg===undefined?fn+'()':call(fn,arg),cl)
}
function pointCard(r,compact=false){
 const saved=pointBookmarkIndex(r)>=0
 const selected=pointsUI.selected===r.id&&pointsUI.panel==='preview'
 const previewLabel=selected?'Выбрано':'Быстрый просмотр'
 return '<article class="item point-card'+(selected?' point-selected':'')+'" data-id="'+e(r.id)+'">'+
  '<div class="line"><b>'+e(r.fish||'Отчёт о ловле')+'</b><small>'+e(fmt(r.t))+' МСК · '+e(r.src||'Источник не указан')+'</small></div>'+
  '<div>'+e(r.lake||'Водоём не указан')+' · '+(r.xy?'<span class="up">'+e(pointLabel(r))+'</span>':'Координаты не указаны')+
  (r.spot&&!compact?' · '+e(r.spot):'')+(r.clip?' · клипса '+e(r.clip)+' м':'')+'</div>'+
  (!compact&&(r.bait||r.rig)?'<p>'+[r.bait,r.rig].filter(Boolean).map(e).join(' · ')+'</p>':'')+
  '<div class="point-actions">'+pointAction(previewLabel,'pointPreview',r.id,selected?'primary':'link')+
  (!compact?pointAction('Открыть публикацию','openFishingPointReport',r.id,'link')+
   pointAction(saved?'★ В закладках':'☆ В закладки','pointToggleBookmark',r.id,saved?'active':'subtle'):'')+'</div></article>'
}
function pointFiltersView(){
 const names=[['fresh','До 6 часов'],['exact','Точные координаты'],['rigPhoto','Есть фото снасти'],['clip','Указана клипса']]
 return '<fieldset class="point-filters"><legend>Быстрые фильтры</legend><div class="point-actions">'+names.map(([key,label])=>
  '<label><input id="points-filter-'+key+'" type="checkbox" '+(pointsUI.filters[key]?'checked ':'')+
  'onchange="'+e('pointFilter('+JSON.stringify(key)+',this.checked,this.id)')+'">'+e(label)+'</label>').join('')+
  (Object.values(pointsUI.filters).some(Boolean)?pointAction('Сбросить','pointClearFilters',undefined,'subtle'):'')+
  '</div><small>Время считается от даты снимка. Фото снасти учитывается только при явной подписи к снимку.</small></fieldset>'
}
function pointPreviewPane(r){
 if(!r)return '<p>Этот отчёт больше не доступен в архиве.</p>'
 const key=pointIdentity(r),photo=pointGearPhoto(r)||reportPhotos(r)[0],counts=key?pointHistory(key).length:0
 const watched=key&&pointWatchIndex(key)>=0, saved=pointBookmarkIndex(r)>=0
 const compared=pointsUI.compare.includes(r.id)
 const fields=[['Координаты',pointLabel(r)],['Клипса',r.clip?r.clip+' м':''],['Наживка',r.bait],['Оснастка',r.rig]]
 return '<div class="point-pane-top"><strong>'+e(r.lake||'Водоём не указан')+'</strong><small>'+
 e(fmt(r.t))+' МСК · '+reportLinks(r)+'</small></div>'+
 '<h3>'+e(r.fish||'Отчёт о ловле')+'</h3>'+
 (photo?'<figure class="point-thumb">'+farmImage(photo,true)+'<figcaption>'+e(photo.label)+'</figcaption><span class="point-photo-unavailable">Снимок недоступен.</span></figure>':'<p class="dim">Фото нет в архиве.</p>')+
 '<dl class="point-details">'+fields.map(([name,value])=>'<dt>'+e(name)+'</dt><dd>'+e(value||'—')+'</dd>').join('')+'</dl>'+
 '<div class="point-actions">'+pointAction('Открыть публикацию','openFishingPointReport',r.id,'primary')+
 pointAction(saved?'★ В закладках':'☆ В закладки','pointToggleBookmark',r.id,saved?'active':'subtle')+
 pointAction(compared?'Убрать из сравнения':'Добавить в сравнение','pointCompareToggle',r.id,'subtle')+
 (key?pointAction('История точки · '+counts,'pointOpenHistory',r.id,'subtle')+
 pointAction(watched?'Перестать отслеживать':'Отслеживать точку','pointToggleWatch',r.id,watched?'active':'subtle'):'')+'</div>'+
 (!key?'<p class="dim">История и отслеживание доступны только для точных координат.</p>':'')
}
function pointComparison(){
 const selected=pointsUI.compare.map(id=>({id,row:pointResolve(id)}))
 return '<p class="dim">'+(selected.length<2?'Добавь две разные точки через быстрый просмотр.':'Данные относятся к выбранным публикациям, а не к среднему улову на точке.')+'</p>'+
 '<div class="point-comparison">'+[0,1].map(i=>{
  const item=selected[i],r=item?.row
  if(!item)return '<article class="point-compare-card dim">Точка '+(i+1)+' не выбрана.</article>'
  if(!r)return '<article class="point-compare-card"><p>Отчёт вышел из архива.</p>'+pointAction('Убрать','pointCompareToggle',item.id,'subtle')+'</article>'
  const value=measurement(r)
  return '<article class="point-compare-card"><h3>'+e(r.lake||'Водоём не указан')+'</h3><small>'+e(fmt(r.t))+' МСК · '+reportLinks(r)+'</small>'+
   '<dl class="point-details">'+[
    ['Рыба',r.fish],['Координаты',pointLabel(r)],['Клипса',r.clip?r.clip+' м':''],['Наживка',r.bait],['Оснастка',r.rig],
    ['Серебро / ч',value?.hourly],['Оговорки',value?.flags.join(' · ')]
   ].map(([label,v])=>'<dt>'+e(label)+'</dt><dd>'+e(v||'—')+'</dd>').join('')+'</dl>'+
   (value?'<small>'+e(value.amount)+' · '+e(r.earn.basis||'По публикации')+'</small>':'')+
   '<div class="point-actions">'+pointAction('Открыть отчёт','openFishingPointReport',r.id,'link')+
   pointAction('Убрать','pointCompareToggle',r.id,'subtle')+'</div></article>'
 }).join('')+'</div>'
}
function pointHistoryPane(){
 const key=pointsUI.historyKey,list=pointHistory(key),w=pointsPrefs.watches[pointWatchIndex(key)],unread=w?pointNewReports(w).length:0
 const rows=list.slice(0,pointsUI.historyLimit)
 return '<strong>'+e(pointsUI.historyLabel)+'</strong><p class="dim">Те же водоём и точные координаты. Показано '+rows.length+' из '+list.length+' в доступном архиве.</p>'+
 (unread?'<div class="point-actions">'+pointAction('Отметить прочитанными · '+unread,'pointMarkRead',key,'primary')+'</div>':'')+
 (rows.map(r=>pointCard(r,true)).join('')||'<p class="dim">Для этой точки в снимке нет отчётов.</p>')+
 (rows.length<list.length?pointAction('Ещё отчёты','pointMoreHistory',undefined,'subtle'):'')
}
function pointWatchCards(archive){
 return pointsPrefs.watches.map(w=>{
  const count=pointNewReports(w,archive).length
  return '<article class="item point-card"><div class="line"><b>'+e(w.lake)+' · '+e(w.xy)+'</b>'+
  '<small>'+ (count?'+'+count+' новых':'Новых нет')+'</small></div><div class="point-actions">'+
  pointAction('История точки','pointWatchHistory',w.key,'link')+
  pointAction('Перестать отслеживать','pointUnwatch',w.key,'subtle')+'</div></article>'
 }).join('')||'<p class="dim">Открой быстрый просмотр отчёта с точными координатами и нажми «Отслеживать точку».</p>'
}
function recentPointsScreen(){
 const archive=pointArchive(), isFeed=pointsUI.view==='feed'
 const points=pointFilterRows(archive,pointsUI.filters,D.asof).slice(0,recentFishingPointLimit)
 const unread=pointsPrefs.watches.reduce((n,w)=>n+pointNewReports(w,archive).length,0)
 const current=Number.isFinite(D.asof)&&D.asof>0?' · Срез архива: '+e(fmt(D.asof))+' МСК':''
 const body=isFeed?(points.map(r=>pointCard(r)).join('')||'<div class="empty">По этим фильтрам нет публикаций.</div>'):
  pointsUI.view==='saved'?(pointsPrefs.bookmarks.map(x=>pointCard(pointResolve(x.id)||x)).join('')||'<p class="dim">Пока нет закладок. Нажми ☆ у нужной публикации.</p>'):pointWatchCards(archive)
 const active=pointsUI.panel, title=active==='compare'?'Сравнение точек':active==='history'?'История точки':'Быстрый просмотр'
 const pane=active==='compare'?pointComparison():active==='history'?pointHistoryPane():active==='preview'?pointPreviewPane(pointResolve(pointsUI.selected)):
 '<p class="dim">Выбери «Быстрый просмотр» у публикации, чтобы увидеть детали рядом со списком.</p>'
 return '<section id="recent-points" class="box"><h2>Точки ловли</h2><p class="dim">Публикации сообществ, от новых к старым. Без отбора по фарму и трофеям.</p>'+
 '<div class="point-toolbar"><div class="point-actions" role="group" aria-label="Разделы точек ловли">'+[
  ['feed','Лента'],['saved','Закладки · '+pointsPrefs.bookmarks.length],['watch','Отслеживаемые'+(unread?' · +'+unread:'')]
 ].map(([id,label])=>'<button id="points-view-'+id+'" class="'+(pointsUI.view===id?'active':'subtle')+'" aria-pressed="'+(pointsUI.view===id)+'" onclick="'+e(call('pointView',id))+'">'+e(label)+'</button>').join('')+'</div>'+
 pointAction('Сравнить · '+pointsUI.compare.length+'/2','pointCompareOpen',undefined,active==='compare'?'active':'subtle')+'</div>'+
 (isFeed?pointFiltersView()+'<p><small>Публикаций: '+points.length+' (до '+recentFishingPointLimit+')'+current+'</small></p>':'<small>'+current.replace(/^ · /,'')+'</small>')+
 '<p class="point-status" role="status">'+e(pointsUI.notice)+'</p>'+
 '<div class="point-workspace'+(active?' point-has-pane':'')+'"><div class="point-list">'+body+'</div><section id="points-side" class="point-pane" tabindex="-1" aria-label="'+e(title)+'">'+
 '<div class="line point-pane-title"><h3>'+e(title)+'</h3>'+(active?pointAction('Закрыть','pointClosePanel',undefined,'subtle'):'')+'</div>'+pane+'</section></div></section>'
}
function openFishingPointReport(id){
 const r=pointResolve(id)
 if(!r){show('<h2>Публикация больше не доступна в архиве.</h2>');return}
 const fields=[['Рыба',r.fish],['Координаты',pointLabel(r)],['Ориентир',r.spot],
  ['Клипса',r.clip?r.clip+' м':''],['Насадка / приманка',r.bait],['Оснастка / проводка',r.rig],
  ['Поводок',r.lead],['Крючок',r.hook],['Прикормка',r.food],['ПВА',r.pva]]
 const dl=fields.map(([name,value])=>'<dt>'+e(name)+'</dt><dd>'+(value?e(value):'<span class="dim">Нет данных</span>')+'</dd>').join('')
 const body=(r.body||r.note||'').trim()
 const savedCopy=!pointArchive().includes(r)
 show('<article class="farm-report"><h2>'+e(r.lake||'Водоём не указан')+'</h2>'+
  (savedCopy?'<p class="dim">Сохранённая копия публикации.</p>':'')+'<p>'+
  e(fmt(r.t))+' МСК · '+reportLinks(r)+' · № '+e(r.id)+'</p>'+
  '<div class="report-columns"><div><dl>'+dl+'</dl></div>'+album(r)+'</div>'+
  (body?'<div class="report-note"><h3>'+(r.body?'Сохранённый текст публикации':'Комментарий')+
   '</h3><p style="white-space:pre-wrap">'+e(body)+'</p></div>':'<p class="dim">Текст публикации недоступен в этом снимке.</p>')+
  '</article>')
}
