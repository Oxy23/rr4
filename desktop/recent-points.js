// The feed is a read-only view over the loaded public archive, never the farm ranking.
const recentFishingPointLimit=35
function latestFishingPoints(sourceRows, asof) {
 const cutoff=Number.isFinite(asof)&&asof>0?asof:Math.floor(Date.now()/1000)
 const source=Array.isArray(sourceRows)?sourceRows:[]
 const ids=new Set(), posts=new Set(), result=[]
 const timestamp=r=>Number.isSafeInteger(r?.t)&&r.t>0&&r.t<=cutoff
 const permalink=r=>{
  if(typeof r.url!=='string')return ''
  const url=r.url.trim().replace(/\/+$/,'')
  // RF4MAP /points/<cluster> is a location shared by many posts, not a post URL.
  return /^https?:\/\//i.test(url)&&!/^https?:\/\/(?:www\.)?rf4map\.ru\/points(?:\/|$)/i.test(url)?url:''
 }
 for(const r of source.filter(r=>timestamp(r)&&typeof r.id==='string'&&r.id.trim()).sort((a,b)=>b.t-a.t)){
  const post=permalink(r)
  if(ids.has(r.id)||(post&&posts.has(post)))continue
  ids.add(r.id)
  if(post)posts.add(post)
  result.push(r)
  if(result.length===recentFishingPointLimit)break
 }
 return result
}

function recentPointsScreen(){
 const points=latestFishingPoints(D.rows,D.asof)
 const current=Number.isFinite(D.asof)&&D.asof>0?' · Срез архива: '+e(new Date(D.asof*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}))+' МСК':''
 const cards=points.map(r=>'<article class="item" data-id="'+e(r.id)+'"><div class="line"><b>'+
  e(r.fish||'Отчёт о ловле')+'</b><small>'+e(fmt(r.t))+' МСК · '+e(r.src||'Источник не указан')+'</small></div>'+
  '<div>'+e(r.lake||'Водоём не указан')+' · '+(r.xy?'<span class="up">'+e(pointLabel(r))+'</span>':'Координаты не указаны')+
  (r.spot?' · '+e(r.spot):'')+(r.clip?' · клипса '+e(r.clip)+' м':'')+'</div>'+
  (r.bait||r.rig?'<p>'+[r.bait,r.rig].filter(Boolean).map(e).join(' · ')+'</p>':'')+
  btn('Открыть публикацию',call('openFishingPointReport',r.id),'link')+'</article>').join('')
 return '<section id="recent-points" class="box"><h2>Точки ловли</h2>'+
  '<p class="dim">Последние публикации сообществ, от новых к старым. Без отбора по фарму и трофеям.</p>'+
  '<p><small>Публикаций: '+points.length+' (до '+recentFishingPointLimit+')'+current+'</small></p>'+
  (cards||'<div class="empty">В загруженном архиве пока нет публикаций с датой.</div>')+'</section>'
}

function openFishingPointReport(id){
 const r=latestFishingPoints(D.rows,D.asof).find(row=>row.id===id)
 if(!r){show('<h2>Публикация больше не доступна в этой подборке.</h2>');return}
 const fields=[['Рыба',r.fish],['Координаты',pointLabel(r)],['Ориентир',r.spot],
  ['Клипса',r.clip?r.clip+' м':''],['Насадка / приманка',r.bait],['Оснастка / проводка',r.rig],
  ['Поводок',r.lead],['Крючок',r.hook],['Прикормка',r.food],['ПВА',r.pva]]
 const dl=fields.map(([name,value])=>'<dt>'+e(name)+'</dt><dd>'+(value?e(value):'<span class="dim">Нет данных</span>')+'</dd>').join('')
 const body=(r.body||r.note||'').trim()
 show('<article class="farm-report"><h2>'+e(r.lake||'Водоём не указан')+'</h2><p>'+
  e(fmt(r.t))+' МСК · '+reportLinks(r)+' · № '+e(r.id)+'</p>'+
  '<div class="report-columns"><div><dl>'+dl+'</dl></div>'+album(r)+'</div>'+
  (body?'<div class="report-note"><h3>'+(r.body?'Сохранённый текст публикации':'Комментарий')+
   '</h3><p style="white-space:pre-wrap">'+e(body)+'</p></div>':'<p class="dim">Текст публикации недоступен в этом снимке.</p>')+
  '</article>')
}
