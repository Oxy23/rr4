const D=JSON.parse(document.getElementById('data').textContent), $=id=>document.getElementById(id)
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3}), now=()=>Date.now()/1000
const fmt=t=>new Date(t*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
const norm=s=>String(s).toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]/g,'')
const link=(_url,txt)=>'<span class="source-label">'+e(txt)+'</span>'
const empty='<div class="empty">Нет подходящих записей. Измени фильтры или период.</div>'
const box=(title,body)=>'<section class="box"><h2>'+title+'</h2>'+body+'</section>'
const table=(heads,rows)=>!rows.length?empty:'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const btn=(label,action,cl='')=>'<button class="'+cl+'" onclick="'+e(action)+'">'+e(label)+'</button>'
const call=(fn,v)=>fn+'('+JSON.stringify(v)+')'
const pick=(vs,val,act)=>'<select onchange="'+e(act)+'">'+vs.map(([v,t])=>'<option value="'+e(v)+'" '+(v==val?'selected':'')+'>'+e(t)+'</option>').join('')+'</select>'
function show(s){$('inside').innerHTML=s;$('modal').showModal();$('modal').scrollTop=0}
function read(k,d){try{return JSON.parse(localStorage.getItem('oxy.'+k))??d}catch{return d}}
function save(k,d){try{localStorage.setItem('oxy.'+k,JSON.stringify(d))}catch{alert('Браузер запрещает хранение. Изменения действуют до закрытия страницы.')}}
const sea='Норвежское море',map='https://rf4map.ru/',ft='https://rr4farmtrof.com/pages/knowledge-base/fish-weight.php'
const unique=a=>[...new Set(a)],group=(a,fn)=>{const m=new Map;for(const x of a){let k=fn(x);if(k){if(!m.has(k))m.set(k,[]);m.get(k).push(x)}}return [...m].sort((a,b)=>b[1].length-a[1].length)}
const profiles={'Медное':'Донная 100% · 3 × Fortuna Carp 360XH, 2 × Venga 10000. Для сравнения закорма есть Fortuna Spod.','Янтарное':'Донная 100% · Fortuna Carp 360XH, Venga 10000, прикормка 100%.','Ахтуба':'Спиннинг 94,7% · 2 × Super Duty S88XH (25–100 г), Ultima S-M87H (7–30 г), 2 × Venga 10000.',[sea]:'Море 90,7% · Poseidon Sensi 88-50190 (50–190 г), Poseidon 80-050 (200–1400 г). Катушки в запасе — Overlord 88 и Тайга 40 2С.','Ладожское озеро':'Для поплавка есть Rebellion Match, навык 64,2%. Для спиннинга — Ultima S-M87H, навык 94,7%.'}
const gear=l=>profiles[l]||'Донная 100% · 3 × Model Two FD420H. Спиннинг 94,7% · Ultima S-M87H и 2 × Super Duty S88XH.'
const lakes=unique(D.w.flatMap(r=>r[3]).concat(D.rows.map(x=>x.lake))).sort((a,b)=>a.localeCompare(b,'ru'))
let rows=[],duplicates=0
for(const x of D.rows){
 let twin=rows.find(y=>x.src!==y.src&&y.t-x.t<10800&&x.lake===y.lake&&((x.fish&&norm(x.fish)===norm(y.fish))||(!x.fish&&!y.fish&&x.farm&&y.farm))&&((x.xy&&x.xy===y.xy)||(!x.xy||!y.xy)&&y.t-x.t<300&&x.fish))
 if(twin){duplicates++;twin.more=x.url;twin.farm||=x.farm;for(let k of ['bait','clip','spot','xy','note'])twin[k]||=x[k]}else rows.push({...x})
}
const tabs=['Фарм','Сводка','Динамика','Синяк','Море','Турнир'],titles=['Где фармить','Аналитика клёва','Изменения клёва','Редкие трофеи','Норвежское море','Турнирный помощник']
const icons=['M3 19V9h4v10zM10 19V5h4v14zM17 19V2h4v17z','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M2 14h4l4-10 4 16 4-10 2 4h3','M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z','M3 16l9-13 9 13-9-3zM2 20q3-2 5 0t5 0 5 0 5 0','M6 3h12v5a6 6 0 0 1-12 0zM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 14v6m-5 1h10']
let tab=0,lake='',q='',hours=24,mode='lake',farmOnly=false,view='reports',rareOnly=false
let goals=read('goals',[]),done=read('done',[])

function nav(i){tab=i;lake=q='';farmOnly=false;view='reports';redraw();window.scrollTo(0,0)}
const search=()=>'<input type="search" placeholder="Рыба, наживка, координаты…" value="'+e(q)+'" oninput="q=this.value;render()">'
const waters=()=>pick([['','Все водоёмы'],...lakes.map(x=>[x,x])],lake,'lake=this.value;render()')
const periods=()=>pick([6,12,24,48,72,168].map(x=>[x,x===168?'7 дней':x+' ч']),hours,'hours=+this.value;render()')
function redraw(){
 $('menu').innerHTML=tabs.map((x,i)=>'<button class="'+(tab===i?'active':'')+'" onclick="nav('+i+')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'+x+'</button>').join('')
 $('title').textContent=titles[tab];$('cap').textContent='OXYGEN    /    0'+(tab+1)+'    •    '+tabs[tab]
 $('update').textContent='Сводка '+fmt(D.asof)+' МСК   ↗'
 $('alerts').innerHTML=(now()-D.asof>21600||D.errors.length)?'<div class="note">'+(D.errors.length?'Не обновились полностью — '+e(D.errors.join(', '))+'. ':'')+'Периоды считаются от снимка. Для обновления запусти «Обновить.cmd».</div>':''
 $('filters').innerHTML='<div class="tools">'+([1,2,3].includes(tab)?search()+waters():'')+([1,2].includes(tab)?periods():'')+
 (tab===1?pick([['reports','Отчёты'],['farm','Точки фарма'],['stats','Рекорды за сутки']],view,'view=this.value;render()'):tab===2?pick([['lake','Водоёмы'],['fish','Рыбы'],['point','Точки'],['bait','Наживки']],mode,'mode=this.value;render()'):tab===3?btn(rareOnly?'Все виды':'Мои цели','rareOnly=!rareOnly;redraw()',rareOnly?'active':''):'')+'</div>'
 render()
}
function render(){$('screen').innerHTML=[farms,summary,trends,rares,marine,contest][tab]()}
const recent=(a,h=hours)=>a.filter(r=>r.t>D.asof-h*3600&&r.t<=D.asof)
const match=r=>(!lake||r.lake===lake)&&norm([r.fish,r.xy,r.spot,r.lake,r.bait,r.note].join(' ')).includes(norm(q))
const list=(a,n=60)=>a.length?a.slice(0,n).map(x=>'<div class="item"><div class="line"><b>'+e(x.fish||'Отчёт о фарме')+
 '</b><small>'+fmt(x.t)+' МСК · '+e(x.src)+'</small></div><div>'+e(x.lake)+'　<span class="up">'+e(x.xy)+'</span> '+e(x.spot)+(x.clip?' · клипса '+e(x.clip)+' м':'')+'</div>'+
 (x.bait?'<p>'+e(x.bait)+'</p>':'')+(x.note?'<p class="dim">'+e(x.note)+'</p>':'')+btn('Открыть отчёт',call('openWebReport',x.id),'link')+'</div>').join(''):empty
function openWebReport(id){
 const r=D.rows.find(x=>x.id===id)
 if(!r)return
 const fields=[['Водоём',r.lake],['Координаты',r.xy],['Ориентир',r.spot],['Клипса',r.clip?r.clip+' м':''],
   ['Рыба',r.fish],['Насадка',r.bait],['Сборка',r.rig]]
 show('<h2>'+e(r.fish||'Отчёт')+'</h2><p>'+fmt(r.t)+' МСК · '+e(r.src)+'</p>'+
   table(['Параметр','В отчёте'],fields.map(([name,value])=>[name,e(value||'Нет данных')]))+
   (r.body||r.note?'<p style="white-space:pre-wrap">'+e(r.body||r.note)+'</p>':'<p>В снимке нет текста отчёта.</p>'))
}
const bar=p=>'<div class="bar"><i style="width:'+Math.min(100,p)+'%"></i></div>'
function ranking(a,fn,n=6){
 let g=group(a,fn).slice(0,n)
 return g.length?g.map(([name,r])=>'<div class="line"><span>'+e(name)+'</span><b>'+r.length+'</b></div>'+bar(r.length/g[0][1].length*100)).join(''):empty
}
let official=read('official',[])
function summary(){
 let a=recent(rows).filter(match).filter(r=>view!=='farm'||r.farm)
 if(view==='stats')return box('Рекорды сообщества · '+fmt(D.sources['Рекорды']),
 '<p>Суточная подборка RF4MAP из доступного снимка. Не официальный рейтинг игры.</p>'+table(['Рыба','Водоём','Записей','Средний вес, кг','Макс., кг'],
 D.stats.filter(([f,l])=>match({fish:f,lake:l})).map(([f,l,c,av,m])=>[e(f),e(l),c,num(av),num(m)])))+
 (official.length?box('Ранее сохранённые рекорды',table(['Вид','Водоём','кг','Приманка','Дата','Регион'],
 official.filter(([fish,lake,,bait])=>match({fish,lake,bait})).map(r=>r.map(e)))):'')
 return '<div class="grid">'+box('Чаще упоминают',ranking(a,x=>view==='farm'?x.lake:x.fish,5))+box('Наживки в отчётах',ranking(a,x=>x.bait,5))+'</div>'+box((view==='farm'?'Точки фарма':'Публикации')+' · '+a.length,'<p>Время публикации по Москве. Координаты RF4MAP могут указывать центр группы. Детали открываются в карточке внутри Oxygen.</p>'+list(a,500))
}
function explore(l){nav(1);lake=l;hours=72;redraw()}
function trends(){
 const recentAll=recent(rows),old=recent(rows,2*hours).filter(r=>!recentAll.includes(r))
 const a=recentAll.filter(match),b=old.filter(match),key=r=>mode==='point'?(r.xy?r.lake+' '+r.xy:''):r[mode]
 const series=arr=>Array.from({length:12},(_,i)=>arr.filter(r=>Math.floor((D.asof-r.t)/300/hours)%12===11-i).length)
 let c=series(a),d=series(b),mx=Math.max(...c,...d,1)
 let chart='<div class="chart">'+c.map((v,i)=>'<div class="bucket" title="'+d[i]+' → '+v+'"><i style="height:'+100*d[i]/mx+'%"></i><i style="height:'+100*v/mx+'%"></i></div>').join('')+'</div>'
 let groups=group([...a,...b],key).map(([k,rs])=>{
  let x=rs.filter(r=>a.includes(r)).length,y=rs.length-x,z=100*(x/(recentAll.length||1)-y/(old.length||1))
  return {k,x,y,z,rs}
 }).sort((u,v)=>v.z-u.z)
 const limited=rows.at(-1).t>D.asof-2*hours*3600||['Перчик','RF4MAP'].some(k=>D.asof-D.sources[k]>3600)
 return box('Публикации за '+hours+' ч','<div class="line"><span class="dim">Прошлый период　'+b.length+'</span><b class="up">Текущий　'+a.length+'</b></div>'+chart+'<small>'+fmt(D.asof-hours*3600)+' — '+fmt(D.asof)+' МСК · слева направо, интервал '+hours*5+' мин.</small>')+
 (limited?'<div class="note">История неполная или источник устарел. Сравнение предварительное.</div>':'')+
 box('Изменение доли в общей ленте','<p>Доля рассчитана из '+old.length+' и '+recentAll.length+' публикаций соответственно. Изменение в процентных пунктах. Один пост не равен одной рыбе. При числе публикаций меньше трёх в любом периоде данных мало.</p>'+table(['Группа','Было','Стало','Изменение','Доля, п. п.','Выборка'],groups.map(({k,x,y,z,rs})=>[btn(k,call('detail',k),'link'),y,x,y?Math.round(100*(x-y)/y)+'%':'новая',old.length&&recentAll.length?'<b class="'+(z>=0?'up':'down')+'">'+(z>0?'+':'')+z.toFixed(1)+'</b>':'—',Math.min(x,y)<3?'мало':unique(rs.map(r=>r.src)).length+' ист.'])))
}
function detail(k){let a=recent(rows,hours*2).filter(match).filter(r=>(mode==='point'?r.lake+' '+r.xy:r[mode])===k);show('<h2>'+e(k)+'</h2>'+list(a,500))}

function hotSpots(points){
 const g=group(points,r=>r.xy?r.lake+' · '+r.xy:'').filter(([,a])=>a.length>1)
 if(!g.length)return ''
 return box('Повторяющиеся точки фарма · 72 ч',table(['Водоём и точка','Клипса, м','Постов','Последний, МСК'],g.map(([s,a])=>[btn(s,call('spotInfo',s),'link'),e(unique(a.map(r=>r.clip).filter(Boolean).map(String)).join(', '))||'—',a.length,fmt(a[0].t)]))+'<p>Показаны совпадения координат минимум в двух публикациях с упоминанием фарма. Это могут быть перепечатки. Проверяй состав садка и длительность по ссылке.</p>')
}
function spotInfo(s){show('<h2>'+e(s)+'</h2>'+list(recent(rows,72).filter(r=>r.farm&&r.lake+' · '+r.xy===s)))}
function farms(){
 const points=recent(rows,72).filter(r=>r.farm)
 const hits=recent(rows,72).filter(r=>goals.some(f=>norm(f)===norm(r.fish)&&!done.includes(f))&&r.t>read('seen',0))
 return (hits.length?'<div class="note">'+btn('Свежие отчёты по целям · '+hits.length,'showHits()','link')+'</div>':'')+
 hotSpots(points)+box('Фарм по отчётам · 72 ч','<p>Показаны публикации игроков до '+fmt(D.asof)+' МСК. Больше постов не означает больше серебра. Насадка и клипса относятся к отдельному отчёту.</p>'+
 list(points,20)+btn('Все отчёты о фарме','nav(1);hours=72;view="farm";redraw()'))
}
function showHits(){
 let hits=recent(rows,72).filter(r=>goals.some(f=>norm(f)===norm(r.fish)&&!done.includes(f))&&r.t>read('seen',0))
 show('<h2>Публикации по целям</h2>'+list(hits));save('seen',D.asof);render()
}
function rareSignal(l){
 let a=rows.filter(x=>x.rare&&x.t>D.asof-72*3600&&(!l||x.lake===l)&&norm(x.fish).includes(norm(q))&&!done.includes(x.fish)&&(!rareOnly||goals.includes(x.fish)))
 if(!a.length)return ''
 let x=a[0],w=D.w.find(r=>norm(r[0])===norm(x.fish)),s=D.stats.find(r=>norm(r[0])===norm(x.fish)&&r[1]===x.lake)
 return box('Сообщение о редком трофее',list([x])+'<div class="line"><b class="blue">'+(w?'Порог от '+num(w[2])+' кг':'')+'</b><b>'+(s?'Суточный максимум на водоёме '+num(s[4])+' кг':'')+'</b></div><p>Метка по тексту автора. Максимум из независимой таблицы может относиться к другой поимке.</p>')
}
function rares(){
 let a=D.w.map(([f,t,w,ls])=>{
 let posts=recent(rows,72).filter(x=>norm(x.fish)===norm(f)&&(!lake||lake===x.lake)),st=D.stats.filter(x=>norm(x[0])===norm(f)&&(!lake||lake===x[1]))
 return {f,t,w,ls,n:posts.length,m:Math.max(0,...st.map(x=>x[4])),r:posts.filter(x=>x.rare).length}
 }).filter(x=>(!lake||x.ls.includes(lake))&&norm(x.f).includes(norm(q))&&(!rareOnly||goals.includes(x.f))).sort((a,b)=>done.includes(a.f)-done.includes(b.f)||b.r-a.r||b.n-a.n||b.m/b.w-a.m/a.w)
 return rareSignal(lake)+box('Охота за «синяком» · '+a.length,'<p>Целей — '+goals.length+' · отмечено видов — '+done.length+'. В профиле 3 редких трофея, их виды неизвестны. Отметь вручную. Сначала идут явные упоминания редкого трофея, затем число публикаций.</p><small>'+link(ft,'Пороги ФармТроф')+' · кг. Максимум за сутки по доступным рекордам RF4MAP округлён. Прочерк означает отсутствие данных.</small>'+
 table(['Вид','Трофей','Редкий','Макс.','За 72 ч','Статус'],a.map(({f,t,w,ls,n,m,r})=>[btn(f,call('fishInfo',f),'link')+'<small>'+e(ls.slice(0,2).join(', '))+(ls.length>2?' +'+(ls.length-2):'')+'</small>',num(t),'<b class="blue">'+num(w)+'</b>',m?'<span class="'+(m>=w?'blue':'')+'">'+num(m)+'</span>':'—',n+(r?' ★':''),btn(goals.includes(f)?'★':'☆',call('toggleGoal',f),goals.includes(f)?'active':'')+' '+btn(done.includes(f)?'✓':'Взял',call('toggleDone',f),done.includes(f)?'active':'')])))
}
function toggleGoal(f){goals=goals.includes(f)?goals.filter(x=>x!==f):[...goals,f];save('goals',goals);render()}
function toggleDone(f){done=done.includes(f)?done.filter(x=>x!==f):[...done,f];save('done',done);render()}
function fishInfo(f){
 let [,t,w,ls]=D.w.find(x=>x[0]===f),a=rows.filter(x=>norm(x.fish)===norm(f)),b=D.sea.find(x=>norm(x[0])===norm(f))
 show('<h2>'+e(f)+'</h2><div class="num blue">от '+num(w)+' кг</div><p>'+e(ls.join(' · '))+'</p>'+(b?.[1].length?'<h3>Приманки по морскому справочнику</h3>'+e(b[1].join(' · ')):'')+'<h3>Отчёты за доступный период</h3>'+list(a))
}

let seaLimit=30
function marine(){
 const posts=D.rows.filter(r=>r.lake===sea)
 return box('Публикации · Норвежское море',list(posts,seaLimit)+
   (posts.length>seaLimit?btn('Показать ещё '+Math.min(30,posts.length-seaLimit),'seaLimit+=30;render()'):''))
}
let eventData=read('event',{rule:'sum',n:3,goal:1000,limit:0,mins:60,until:0,fish:'',water:'',catches:[],note:''})
function updateEvent(repaint=true){for(let k of ['rule','fish','water','note','n','goal','limit','mins']){let el=$(k);eventData[k]=el.type==='number'?Math.max(0,+el.value):el.value}eventData.n=Math.max(1,Math.floor(eventData.n));save('event',eventData);if(repaint)render()}
function tick(){if(tab!==5||!$('clock'))return;let s=Math.max(0,Math.ceil(eventData.until-now()));$('clock').textContent=!eventData.until?'Готов':!s?'Время вышло':Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
setInterval(tick,1000)
function archiveEvent(){
 let t=eventData
 if(!t.catches.length){alert('Сначала внеси улов.');return}
 let hist=read('history',[])
 hist.unshift({...t,date:now()});save('history',hist.slice(0,100));render()
}
function historyTable(){
 let a=read('history',[])
 if(!a.length)return ''
 return box('Сохранённые результаты',table(['Дата','Условия','Итог, г','Проходной, г','Заметки'],a.map(t=>{
 let v=[...t.catches].sort((a,b)=>t.rule==='near'?Math.abs(a-t.goal)-Math.abs(b-t.goal):b-a).slice(0,t.rule==='sum'?t.n:1).reduce((a,b)=>a+b,0)
 return [fmt(t.date),e(t.water+' '+t.fish)+'<small>'+({sum:'Сумма '+t.n,max:'Максимум',near:'Ближе к '+t.goal})[t.rule]+'</small>',num(v),t.limit||'—',e(t.note)]
 })))
}
function contest(){
 const t=eventData,fields=[['n','Лучших рыб'],['goal','Цель, г'],['limit','Проходной результат, г'],['mins','Минут']]
 let sorted=t.catches.slice().sort((a,b)=>t.rule==='near'?Math.abs(a-t.goal)-Math.abs(b-t.goal):b-a),best=sorted.slice(0,t.rule==='sum'?t.n:1),result=best.reduce((s,x)=>s+x,0),diff=t.rule==='near'?Math.abs(result-t.goal):Math.max(0,t.limit-result)
 let a=rows.filter(r=>(!t.water||t.water===r.lake)&&norm(r.fish).includes(norm(t.fish)))
 return '<div class="grid">'+box('Условия','<div class="tools"><select id="rule" onchange="updateEvent()">'+[['sum','Сумма лучших N'],['max','Максимальный вес'],['near','Ближе к цели']].map(([v,n])=>'<option value="'+v+'" '+(t.rule===v?'selected':'')+'>'+n+'</option>').join('')+'</select><select id="water" onchange="updateEvent()"><option value="">Любой водоём</option>'+lakes.map(l=>'<option '+(l===t.water?'selected':'')+'>'+e(l)+'</option>').join('')+'</select><input id="fish" placeholder="Вид рыбы" onchange="updateEvent()" value="'+e(t.fish)+'">'+fields.map(([k,n])=>'<label>'+n+'<input id="'+k+'" type="number" value="'+t[k]+'" onchange="updateEvent()"></label>').join('')+'</div><textarea id="note" oninput="updateEvent(false)" placeholder="Условия зачёта, результаты прошлых турниров и план смены точек">'+e(t.note)+'</textarea><div class="tools"><b class="num" id="clock">…</b>'+btn(t.until?'Сбросить время':'Старт','eventData.until=eventData.until?0:now()+eventData.mins*60;save("event",eventData);render();tick()')+'</div>')+
 box('Зачёт вручную','<small>Вноси только подходящую по условиям рыбу. Все веса в граммах.</small><div class="tools"><input type="number" id="catch" min="1" placeholder="Вес, г" onkeydown="if(event.key===\'Enter\')addCatch()">'+btn('Внести','addCatch()','primary')+'</div><div class="num up">'+num(result)+' г</div><p>'+(t.rule==='near'?'Отклонение от цели':t.limit?'До проходного результата':'Проходной результат не задан')+(t.rule==='near'||t.limit?' — '+num(diff)+' г':'')+'</p><p>В зачёте — '+(best.join(' + ')||'—')+'</p>'+t.catches.map((v,i)=>btn(v+' ×','eventData.catches.splice('+i+',1);save("event",eventData);render()','subtle')).join(' ')+'<div class="tools">'+btn('В историю','archiveEvent()')+btn('Новый турнир','if(confirm("Очистить уловы и таймер?")){eventData.catches=[];eventData.until=0;save("event",eventData);render()}')+'</div>')+'</div>'+historyTable()+box('Подготовка по публикациям',ranking(a,r=>r.lake+' '+(r.xy||r.spot),4)+list(a,8))
}
function addCatch(){let x=+$('catch').value;if(Number.isSafeInteger(x)&&x>0){eventData.catches.push(x);save('event',eventData);render();$('catch').focus()}}
function about(){
 show('<h2>OxyGen1um · уровень 40</h2><p>Донная 100% · спиннинг 94,7% · море 90,7% · поплавок 64,2%. Мастер морской ловли в отвес 3 ранга.</p><p>'+gear(sea)+' '+gear('Медное')+' '+gear('Ахтуба')+'</p><h3>Как обновить</h3><p>Запусти «Обновить.cmd» в папке приложения. Он скачает открытые страницы и откроет новую сводку. Для офлайн-просмотра открой Oxygen.html. Цены обновляются отдельно кнопкой «Вставить рейтинг» в разделе «Фарм».</p>'+
 table(['Источник','Успешная загрузка, МСК'],Object.entries(D.sources).map(([k,t])=>[link({'Перчик':'https://t.me/s/rr4pepper','RF4MAP':map+'points','Рекорды':map+'statistics','ФармТроф':ft,'Море':map+'location/17'}[k],k),fmt(t)]))+
 '<p>'+D.rows.length+' записей в локальном архиве, объединено возможных дублей — '+duplicates+'. Сравниваются рыба, место и время в двух источниках. Дубли и пропуски возможны. RF4MAP показывает лишь часть публикаций по точке. Активность авторов не измеряет вероятность поклёвки.</p><h3>Дополнительная проверка</h3><p>'+link('https://rf4game.ru/records/','Официальные рекорды')+' · '+link('https://rf4game.ru/news/','Обновления')+' · '+link('https://rf4game.ru/forum/','Форум')+' · '+link('https://rf4game.ru/rules/','Правила')+'</p><p>Независимый локальный справочник. Нет доступа к игре, экрану, управлению, файлам клиента или аккаунту. Официального одобрения нет. Можно обновлять перед запуском игры. Пометки хранятся в этом браузере для этого файла.</p>')
}
redraw()

