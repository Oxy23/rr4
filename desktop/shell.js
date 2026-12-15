let showPoints=false,focusLake='',chartHours=72,autoSync=read('auto',true),sourceOnly=''
const bridge=window.chrome?.webview
const tell=message=>bridge?.postMessage(message)
const links={'Перчик':'https://t.me/s/rr4pepper','RF4MAP':map+'points','Рекорды':map+'statistics','ФармТроф':ft,'Море':map+'location/17','Наживки':map+'fishes','Точки':map+'points'}
function help(){
 show('<h2>Как пользоваться Oxygen</h2>'+document.getElementById('guide').innerHTML)
}
function storeFarm(items){
 const snapshots=read('snapshots',[])
 snapshots.unshift({items,stamp:now(),period:+$('interval').value})
 save('snapshots',snapshots.slice(0,20));chooseFarm(0)
}
function chooseFarm(i){
 farm=i<0?dbDefault:read('snapshots',[])[i];focusLake='';save('farm',farm);modal.close();render()
}
function farmHistory(){
 let snapshots=[...read('snapshots',[]),dbDefault]
 show('<h2>История рейтинга</h2><p>Периоды могут пересекаться. В расчёт входит только выбранный снимок.</p>'+table(['Дата, МСК','Период','Часов','Водоёмов',''],snapshots.map((s,i)=>[fmt(s.stamp),(s.period||24)+' ч',s.items.length,unique(s.items.map(x=>x[0])).length,btn('Открыть','chooseFarm('+(s.builtin?-1:i)+')')])))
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
 return '<div class="line"><b>Публикации на водоёме</b>'+pick([[24,'Сутки'],[72,'3 дня'],[168,'Неделя']],chartHours,'chartHours=+this.value;render()')+'</div><div class="ticks" role="img" aria-label="Число публикаций по времени">'+buckets.map((v,i)=>'<div title="'+fmt(D.asof-(24-i)*step)+' · '+v+'"><i style="height:'+((v/max)*76)+'%"><span>'+(v||'')+'</span></i></div>').join('')+'</div><div class="line time"><small>'+fmt(D.asof-chartHours*3600)+'</small><small>'+a.length+' за период</small><small>'+fmt(D.asof)+'</small></div>'
}
let activeXY=''
function selectLake(l){focusLake=l;activeXY='';render()}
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
   return '<button aria-label="Точка '+k+'" title="'+k+' · '+rs.length+' шт." class="pin" aria-pressed="'+(k===xy)+'" style="left:'+px+'%;top:'+py+'%" onclick="activeXY=\''+k+'\';render()"></button>'
 }).join('')
 const mark=point.spot|| (point.clip?'Клипса '+point.clip+' м':'Координаты из отчёта')
 return '<div class="field"><div><div class="line"><small>Координаты из отчётов</small>'+pick([[24,'Сутки'],[72,'3 дня'],[168,'Неделя']],chartHours,'chartHours=+this.value;activeXY=\'\';render()')+'</div><div class="seaDots">'+dots+'<span>С ↑</span></div></div><div class="marker"><small>'+e(mark)+'</small><div class="mark">'+xy+'</div><b>'+e(point.fish||'Фарм серебра')+'</b><p>'+e(point.bait||point.note||point.spot||'Подробнее в публикации')+'</p>'+btn('Открыть отчёты · '+records.length,call('openPoint',[x.l,xy]),'link')+'</div></div>'
}
function farms(){
 let by=group(farm.items,r=>r[0]).map(([l,rs])=>{
 let v=rs.map(r=>r[1]),m=median(v);return {l,m,v,net:m-(cost[l]||0),lo:Math.min(...v),hi:Math.max(...v)}
 }).sort((a,b)=>b.net-a.net)
 const rec=by.find(x=>x.v.length>=3)||by[0],x=by.find(x=>x.l===focusLake)||rec
 const a=recent(rows,chartHours).filter(r=>r.lake===x.l),points=recent(rows,72).filter(r=>r.farm)
 const b=group(a.filter(r=>r.xy),r=>r.xy).sort((a,b)=>b[1].filter(r=>r.farm).length-a[1].filter(r=>r.farm).length)[0]
 const hits=recent(rows,72).filter(r=>goals.some(f=>norm(f)===norm(r.fish)&&!done.includes(f))&&r.t>read('seen',0))
 const coord=b?btn(b[0],call('openPoint',[x.l,b[0]]),'coord'):'—'
 let summary='<div class="sidefocus"><span class="over">'+(x===rec&&x.v.length>=3?'Выбор среди водоёмов с 3+ отчётами':'Выбранный водоём')+'</span><h2>'+e(x.l)+'</h2><div class="fig">'+num(x.net)+' <span>серебра / ч</span></div><small>Медиана '+(cost[x.l]?'после расходов':'до расходов')+' · '+x.v.length+' ч</small></div>'
 const fieldView=showPoints?field(x,a):''
 const toggle=btn(fieldView?'График':'Схема точек','showPoints=!showPoints;render()')
 let action='<div class="jump"><span>'+(fieldView?'Координаты из публикаций игроков':('Точка из ленты　'+coord))+'</span><div class="cmds">'+(b?toggle:'')+btn('Разбор уловов',call('breakdown',x.l),'primary')+'</div></div>'
 const scale=Math.max(...by.map(v=>v.hi))
 let ratings='<section class="box board"><div class="line"><h2>Рейтинг водоёмов</h2><div class="cmds">'+btn('Расходы','costs()')+btn('История','farmHistory()')+btn('Вставить рейтинг','importFarm()')+'</div></div>'+
 '<p>'+link(db,'RF4DB')+' · '+fmt(farm.stamp)+' МСК · за '+(farm.period||24)+' ч · '+farm.items.length+' часовых результатов</p>'+
 '<div class="scroll"><div class="comparison"><div class="compare labels"><span>Водоём</span><span>Часов</span><span>От минимума до максимума</span><span>Медиана</span><span>Макс.</span><span>Расход / ч</span><span>Итог / ч</span></div>'+
 by.map(r=>'<button class="compare" aria-pressed="'+(x===r)+'" onclick="'+e(call('selectLake',r.l))+'"><b>'+e(r.l)+'</b><span>'+r.v.length+'</span><span class="scale" title="'+num(r.lo)+' – '+num(r.hi)+'"><i style="left:'+r.lo/scale*100+'%;width:'+(r.hi-r.lo)/scale*100+'%"></i><em style="left:'+r.m/scale*100+'%"></em></span><b>'+num(r.m)+'</b><span>'+num(r.hi)+'</span><span>'+num(cost[r.l]||0)+'</span><b>'+num(r.net)+'</b></button>').join('')+'</div></div>'+
 '<small>Суммы приблизительные. Расходы по умолчанию нулевые. Нажми на водоём для сравнения.</small></section>'
 const focus='<section class="box focus"><div class="splitfocus">'+summary+'<div class="plot">'+(fieldView||lakeChart(a))+'</div></div>'+action+'</section>'
 return (hits.length?'<div class="note">'+btn('Обновления по целям · '+hits.length,'showHits()','link')+'</div>':'')+
 (now()-farm.stamp>86400?'<div class="note">Рейтингу больше суток. Обнови его через «Вставить рейтинг».</div>':'')+
 ratings+focus+hotSpots(points)+box('Фарм в отчётах за 72 часа','<p>Публикации сообщества не входят в расчёт RF4DB. Координаты относятся к сообщениям игроков, а сумма за час — ко всему водоёму.</p>'+list(points,8)+btn('Все отчёты о фарме','nav(1);hours=72;view="farm";redraw()'))
}
function openPoint([l,xy]){show('<h2>'+e(l)+' · '+e(xy)+'</h2>'+list(rows.filter(r=>r.xy===xy&&r.lake===l)))}
function about(){
 show('<h2>Источники и обновления</h2><p>Архив содержит '+D.rows.length+' записей. Объединено возможных повторов — '+duplicates+'. Время по Москве.</p>'+
 table(['Источник','В базе','Загрузка'],Object.entries(D.sources).map(([k,t])=>[link(links[k],k),({'Перчик':D.rows.filter(r=>r.src==='Перчик').length+' отчётов','RF4MAP':D.rows.filter(r=>r.src==='RF4MAP').length+' отчётов','Рекорды':D.stats.length+' строк','ФармТроф':D.w.length+' вида','Море':D.zones.length+' ориентиров','Наживки':Object.keys(D.book).length+' вида','Точки':'Детали отчётов'})[k],fmt(t)]))+
 '<p>«Обновить» запрашивает расширенную подборку с паузой в пять минут между загрузками источника. Автообновление работает только при открытой программе. При ошибках остаются последние данные.</p><p>Рейтинг серебра загружается вручную из '+link(db,'RF4DB')+'. Медиана считается по отдельным часам. Рыночная оценка имеет погрешность и не учитывает твои расходы. При трёх и более отчётах сравнение по умолчанию отдаёт приоритет таким водоёмам.</p>'+
 '<p>Количество постов зависит от активности сообщества. История неполная. Изменение доли постов не равно изменению вероятности поклёвки.</p><h3>Профиль OxyGen1um · 40 уровень</h3><p>'+gear(sea)+' '+gear('Медное')+' '+gear('Ахтуба')+'</p><p>'+link('https://rf4game.ru/records/','Рекорды')+' · '+link('https://rf4game.ru/news/','Новости')+' · '+link('https://rf4game.ru/rules/','Правила')+'</p><p>Независимый помощник без официального одобрения. Не использует игровой клиент, экран или управление.</p>')
}
function sync(){tell('sync')}
function autoChange(){autoSync=$('auto').checked;save('auto',autoSync);tell(autoSync?'auto':'manual')}
let waiting=false
function install(raw){
 try{
   if(raw){let incoming=JSON.parse(raw);if(!incoming.rows?.length||!incoming.book)throw Error();D=incoming;dedupe()}
   if(tab!==5)redraw()
   $('sync').disabled=false
   $('sync').textContent='Обновить'
   $('status').textContent=D.errors.length?'Часть данных из архива':'Загружено отчётов · '+num(D.rows.length)
 }catch{failed()}
}
function failed(){$('sync').disabled=false;$('sync').textContent='Повторить';$('status').textContent='Открыт архив'}
$('auto').checked=autoSync
redraw()
if(bridge){
 bridge.addEventListener('message',ev=>{
   let m=ev.data
   if(m==='busy'){$('sync').disabled=true;$('sync').textContent='Обновление…';$('status').textContent='Читаю открытые источники'}
   else if(m==='ready')tell('load')
   else if(m==='error')failed()
   else if(m==='seed'||m.startsWith('data')){
     install(m==='seed'?'':m.slice(4))
     if(!waiting){waiting=true;tell('done');if(autoSync)tell('auto')}
   }
 })
 tell('load')
}else{$('sync').hidden=true;$('auto').parentElement.hidden=true;install('')}
