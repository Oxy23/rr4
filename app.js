const D=JSON.parse(document.getElementById('data').textContent), $=id=>document.getElementById(id)
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3}), now=()=>Date.now()/1000
const fmt=t=>new Date(t*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
const norm=s=>String(s).toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]/g,'')
const link=(url,txt)=>'<a target="_blank" rel="noopener noreferrer" href="'+e(url)+'">'+e(txt)+' ↗</a>'
const empty='<div class="empty">Нет подходящих записей. Измени фильтры или период.</div>'
const box=(title,body)=>'<section class="box"><h2>'+title+'</h2>'+body+'</section>'
const table=(heads,rows)=>!rows.length?empty:'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const btn=(label,action,cl='')=>'<button class="'+cl+'" onclick="'+e(action)+'">'+e(label)+'</button>'
const call=(fn,v)=>fn+'('+JSON.stringify(v)+')'
const pick=(vs,val,act)=>'<select onchange="'+e(act)+'">'+vs.map(([v,t])=>'<option value="'+e(v)+'" '+(v==val?'selected':'')+'>'+e(t)+'</option>').join('')+'</select>'
function show(s){$('inside').innerHTML=s;$('modal').showModal();$('modal').scrollTop=0}
function read(k,d){try{return JSON.parse(localStorage.getItem('oxy.'+k))??d}catch{return d}}
function save(k,d){try{localStorage.setItem('oxy.'+k,JSON.stringify(d))}catch{alert('Браузер запрещает хранение. Изменения действуют до закрытия страницы.')}}
const sea='Норвежское море',db='https://rf4db.com/ru/leaderboard/earnings',map='https://rf4map.ru/',ft='https://rr4farmtrof.com/pages/knowledge-base/fish-weight.php'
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
const dbDefault={stamp:Date.parse('2026-12-15T23:44:00+03:00')/1000,builtin:true,items:[
 [sea,1000,'Зубатка полосатая, катран · Hunter 1000-5, полоска филе сайды. Трофеи дали 52,8% оценки.'],
 ['Медное',790,'Карасекарп, чешуйчатый карп · классический Pop-up, смесь специй 12, клипса 5 м, глубина 1–1,5 м.'],
 ['Медное',700,'23 рыбы · 16,7% стоимости от обычных трофеев.'],
 [sea,690,'Бельдюга европейская, сайра атлантическая · район 365:454, 62 рыбы.'],
 [sea,630,'Менёк, сайда, мидия · район 304:218, 54 рыбы.'],
 ['Ладожское озеро',530,'Ряпушка, сиг-лудога · 61:63, клипса 7 м, личинка подёнки.']
]}
let farm=read('farm',dbDefault),cost=read('cost',{}),goals=read('goals',[]),done=read('done',[])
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
const list=(a,n=60)=>a.length?a.slice(0,n).map(x=>'<div class="item"><div class="line"><b>'+e(x.fish||'Отчёт о фарме')+'</b><small>'+fmt(x.t)+'　'+link(x.url,x.src)+(x.more?' '+link(x.more,'дубль'):'')+'</small></div><div>'+e(x.lake)+'　<span class="up">'+e(x.xy)+'</span> '+e(x.spot)+(x.clip?' · клипса '+e(x.clip)+' м':'')+'</div>'+(x.bait?'<span class="pill gold">'+e(x.bait)+'</span>':'')+(x.note?'<p>'+e(x.note)+'</p>':'')+'</div>').join(''):empty
const bar=p=>'<div class="bar"><i style="width:'+Math.min(100,p)+'%"></i></div>'
function ranking(a,fn,n=6){
 let g=group(a,fn).slice(0,n)
 return g.length?g.map(([name,r])=>'<div class="line"><span>'+e(name)+'</span><b>'+r.length+'</b></div>'+bar(r.length/g[0][1].length*100)).join(''):empty
}
let official=read('official',[])
function recordImport(){
 show('<h2>Рекорды из разных регионов</h2><p>Открой '+link('https://rf4game.ru/records/','рекорды РР4')+', выбери регион и скопируй строки таблицы вместе с названием рыбы. Поддерживаются русские названия и вес в кг. Если браузер не копирует приманку с картинки, поле останется пустым.</p><div class="tools"><input id="region" value="RU" maxlength="20" placeholder="Регион"></div><textarea id="recText" oninput="recPreview()"></textarea><p id="recResult"></p>'+btn('Заменить данные региона','saveRecords()','primary')+' '+btn('Очистить импорт','if(confirm("Удалить импортированные рекорды?")){official=[];save("official",official);modal.close();render()}'))
}
function readRecords(){
 let f='',r=[],region=$('region').value.trim().toUpperCase()
 let parts=$('recText').value.trim().split(/[\n\t]+/).map(x=>x.trim()).filter(Boolean)
 for(let i=0;i<parts.length;i++){
   let word=parts[i],sp=D.w.find(x=>norm(x[0])===norm(word))
   if(sp){f=sp[0];continue}
   let m=word.match(/^([\d., ]+)\s*кг$/i)
   if(!m||!f)continue
   let val=Number(m[1].replaceAll(' ','').replace(',','.'))
   let water=(parts[i+1]||'').replace(/^(р|оз)\.\s*/i,'').replace('Ладожское оз.','Ладожское озеро')
   let date=parts.findIndex((x,j)=>j>i+1&&j<=i+4&&/^\d\d\.\d\d\.\d{2,4}$/.test(x))
   if(!region||!water||!val||date<0)continue
   r.push([f,water,val,date===i+4?parts[i+2]:'',parts[date],region])
 }
 return r.slice(0,2000)
}
function recPreview(){let a=readRecords();$('recResult').textContent='Строк — '+a.length+(a.length?' · '+a[0].join(' / '):'')}
function saveRecords(){
 let a=readRecords();if(!a.length){recPreview();return}
 official=[...a,...official.filter(r=>r[5]!==a[0][5])];save('official',official);modal.close();render()
}
function summary(){
 let a=recent(rows).filter(match).filter(r=>view!=='farm'||r.farm)
 if(view==='stats')return box('Личные подборки по регионам',btn('Вставить с сайта РР4','recordImport()')+(official.length?table(['Вид','Водоём','кг','Приманка','Дата','Регион'],official.filter(([fish,lake,,bait])=>match({fish,lake,bait})).map(r=>r.map(e))):'<p>Добавь нужные регионы вручную. Подборки хранятся отдельно от сводки RF4MAP.</p>'))+box('Рекорды · '+fmt(D.sources['Рекорды']),'<p>'+link(map+'statistics','RF4MAP')+' · Доступная часть суточной таблицы. Фильтр периода относится к отчётам.</p>'+table(['Рыба','Водоём','Записей','Средний вес, кг','Макс., кг'],D.stats.filter(([f,l])=>match({fish:f,lake:l})).map(([f,l,c,av,m])=>[e(f),e(l),c,num(av),num(m)])))
 return '<div class="grid">'+box('Чаще упоминают',ranking(a,x=>view==='farm'?x.lake:x.fish,5))+box('Наживки в отчётах',ranking(a,x=>x.bait,5))+'</div>'+box((view==='farm'?'Точки фарма':'Публикации')+' · '+a.length,'<p>Время публикации по Москве. Координаты RF4MAP могут указывать центр группы. Клик по источнику откроет детали.</p>'+list(a,500))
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

function scene(){
return '<svg viewBox="0 0 640 260" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="#215772"/><stop offset=".62" stop-color="#7bc7bd"/><stop offset="1" stop-color="#204455"/></linearGradient></defs><path fill="url(#sky)" d="M0 0H640V260H0Z"/><circle fill="#ffe5ae" cx="438" cy="84" r="44"/><path fill="#43878e" d="M0 132L160 65 212 98 286 51 310 77 342 62 440 137 566 48 650 98V170H0"/><path fill="#225669" d="M0 162L212 88 346 152 366 142 395 150 495 109 589 65 646 92V173H0"/><path fill="#123d50" d="M0 143L210 121 328 165 496 156 644 107V174H0"/>'+Array.from({length:54},(_,i)=>'<path d="M'+(i*67%656)+' '+(176+i*13%82)+'h'+(20+i*41%84)+'" stroke="#90d5d4" opacity=".32"/>').join('')+'<g fill="#0b2a3c"><path d="M364 194h150l-20 15H380zM396 194l7-21h52l14 21zM410 169h45l-4-6h-37zM421 162v-24h3v24z"/><path fill="#79bdbe" d="M409 177h17v11h-19zm22 0h19l10 11h-29z"/><path stroke="#08283a" stroke-width="2" d="M382 195l-46-34m54 34-32-37m65 8l-24 18"/></g><path fill="none" stroke="#163d50" stroke-width="2" d="M330 34q10-2 16 6 6-10 15-10M371 52q8-2 12 4 5-7 12-7"/></svg>'}
function median(a){a=[...a].sort((a,b)=>a-b);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2}
function hotSpots(points){
 const g=group(points,r=>r.xy?r.lake+' · '+r.xy:'').filter(([,a])=>a.length>1)
 if(!g.length)return ''
 return box('Повторяющиеся точки фарма · 72 ч',table(['Водоём и точка','Клипса, м','Постов','Последний, МСК'],g.map(([s,a])=>[btn(s,call('spotInfo',s),'link'),e(unique(a.map(r=>r.clip).filter(Boolean).map(String)).join(', '))||'—',a.length,fmt(a[0].t)]))+'<p>Показаны совпадения координат минимум в двух публикациях с упоминанием фарма. Это могут быть перепечатки. Проверяй состав садка и длительность по ссылке.</p>')
}
function spotInfo(s){show('<h2>'+e(s)+'</h2>'+list(recent(rows,72).filter(r=>r.farm&&r.lake+' · '+r.xy===s)))}
function farms(){
 let by=group(farm.items,r=>r[0]).map(([l,rs])=>{let v=rs.map(r=>r[1]),m=median(v);return {l,m,v,net:m-(cost[l]||0)}}).sort((a,b)=>b.net-a.net)
 let top=by.find(x=>x.v.length>=3)||by[0],max=Math.max(...by.map(x=>x.m))
 let points=recent(rows,72).filter(r=>r.farm)
 let hits=recent(rows,72).filter(r=>goals.some(f=>norm(f)===norm(r.fish)&&!done.includes(f))&&r.t>read('seen',0))
 return (hits.length?'<div class="note">'+btn('Свежие отчёты по целям · '+hits.length,'showHits()','link')+'</div>':'')+'<div class="hero">'+scene()+'<div class="info"><div class="eyebrow">'+(top.v.length>=3?'Выбор среди водоёмов с 3+ отчётами':'Предварительный выбор · мало данных')+'</div><h2>'+e(top.l)+'</h2><div class="line"><div><b class="big">≈ '+num(top.net)+'</b><small>серебра / ч '+(cost[top.l]?'после расходов':'до расходов')+'</small></div><div><b class="num">'+top.v.length+'</b><small>часовых отчётов</small></div></div><p>'+e(gear(top.l))+'</p>'+btn('Разобрать уловы →',call('breakdown',top.l),'primary')+'</div></div>'+
 (now()-farm.stamp>86400?'<div class="note">Рейтингу больше суток. Обнови его через «Вставить рейтинг».</div>':'')+
 box('Серебро в час','<div class="line"><small>RF4DB · снимок '+fmt(farm.stamp)+' МСК · '+farm.items.length+' ч наблюдений</small><div>'+btn('Вставить рейтинг','importFarm()')+' '+btn('Расходы','costs()')+'</div></div>'+
 table(['Водоём','Часов','Медиана','Лучший час','Расход / ч','Остаток / ч'],by.map(x=>[btn(x.l,call('breakdown',x.l),'link'),x.v.length+(x.v.length<3?' <small class="gold">мало</small>':''),num(x.m)+bar(100*x.m/max),num(Math.max(...x.v)),cost[x.l]?num(cost[x.l]):'не задан', '<b class="up">'+(cost[x.l]?num(x.net):'—')+'</b>']))+
 '<p>По умолчанию расходы равны нулю. Выбор сверху учитывает медиану за вычетом твоих расходов. Если есть выборки от трёх часов, сравниваются только они. Таблица включает все варианты.</p><small>'+link(db,'Личный заработок RF4DB')+' · приблизительная стоимость по рынку с отклонением до 5% и округлением. Это выборка рейтинга, доход не гарантирован.</small>')+
 hotSpots(points)+box('Свежие точки фарма · 72 ч','<p>Из ленты сообщества. Авторы упоминают фарм, сумма часто видна только на скриншоте по ссылке. Эти публикации не входят в расчёт выше.</p>'+list(points,8)+btn('Все отчёты о фарме','nav(1);hours=72;view="farm";redraw()'))
}
function showHits(){
 let hits=recent(rows,72).filter(r=>goals.some(f=>norm(f)===norm(r.fish)&&!done.includes(f))&&r.t>read('seen',0))
 show('<h2>Публикации по целям</h2>'+list(hits));save('seen',D.asof);render()
}
function breakdown(l){
 let text=farm.items.map(([n,v,note],i)=>n===l?'<div class="item"><b class="gold">≈ '+num(v)+' / ч</b>　'+(farm.builtin?link(db+'/'+(i+1)+'?period=24h&snapshot=2dba687e-86a3-4740-b63b-722315f6f4e2','Состав улова'):'')+'<p>'+e(note)+'</p></div>':'').join('')
 show('<h2>'+e(l)+'</h2><p>'+gear(l)+'</p>'+text+'<h3>Отдельные отчёты сообщества за 72 ч</h3>'+list(recent(rows,72).filter(r=>r.lake===l),4)+btn('Все точки водоёма','modal.close();'+call('explore',l)))
}
function costs(){
 show('<h2>Расходы в серебре за час</h2><p>Учти наживку, износ, аренду и долю стоимости поездки. Пустое поле считается нулём.</p>'+group(farm.items,r=>r[0]).map(([l],i)=>'<div class="item line">'+e(l)+'<input type="number" min="0" max="100000" id="c'+i+'" value="'+(cost[l]||'')+'"></div>').join('')+btn('Применить','applyCost()','primary'))
}
function applyCost(){group(farm.items,r=>r[0]).forEach(([l],i)=>cost[l]=Math.max(0,Math.min(100000,+$('c'+i).value||0)));save('cost',cost);modal.close();render()}
function importFarm(){
 show('<h2>Обновить серебро в час</h2><p>Открой '+link(db,'Личный заработок')+' на 24 ч. Выдели таблицу от первой строки до последней и вставь сюда. Можно ввести строки вручную, например «Медное 790». Одна строка соответствует одному часу. Текст остаётся в браузере.</p><textarea id="paste" oninput="preview()"></textarea><div id="preview"></div>'+btn('Сохранить новый снимок','acceptFarm()','primary')+' '+btn('Вернуть исходный','farm=dbDefault;save("farm",farm);modal.close();render()'))
}
function parsed(s){
 let arr=[],flat=s.replace(/\s+/g,' ')
 let re=new RegExp('('+[...lakes,'Ладожское оз.','Ладожское','Тунгуска'].map(x=>x.replace('.','\\.')).join('|')+')\\s*Около\\s*([0-9 ]+)\\s*серебра','gi')
 for(let m of flat.matchAll(re))arr.push([m[1],Number(m[2].replaceAll(' ',''))])
 if(!arr.length)for(let l of s.split('\n')){let m=l.trim().match(/^(.+?)[;\s]+(\d{1,5})$/);if(m)arr.push([m[1],+m[2]])}
 return arr.map(([l,v])=>[lakes.find(x=>norm(x)===norm(l)||norm(l)==='тунгуска'&&x==='Нижняя Тунгуска'||norm(l).startsWith('ладожское')&&x==='Ладожское озеро'),v,'Импортированный час']).filter(([l,v])=>l&&v>0&&v<=100000).slice(0,50)
}
function preview(){let a=parsed($('paste').value);$('preview').innerHTML='<p>Распознано часов — '+a.length+'</p>'+group(a,r=>r[0]).map(([l,r])=>'<p>'+e(l)+' · '+r.map(x=>x[1]).join(', ')+'</p>').join('')}
function acceptFarm(){let items=parsed($('paste').value);if(!items.length){preview();return}farm={items,stamp:now()};save('farm',farm);modal.close();render()}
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

let routes=read('routes',[])
function storeRoute(){
 let name=$('routeName').value.trim()
 if(!name||!route.length){$('routeName').placeholder='Укажи название и точки';return}
 routes=[{name,route:route.slice()},...routes.filter(r=>r.name!==name)].slice(0,30)
 save('routes',routes);render()
}
function restoreRoute(i){if(i<0)return;route=routes[i].route.slice();selected=-1;save('route',route);render()}
let route=read('route',[]),selected=-1,hire=read('hire',120),speed=read('speed',0)
function routeAdd(i){if(i<0)return;selected=i;route.push(D.zones[i].slice(0,3));save('route',route);render()}
function manual(){let m=$('xy').value.match(/^\s*(\d{1,4})\s*[:, ]\s*(\d{1,4})\s*$/);if(!m||Math.max(+m[1],+m[2])>1000){$('xy').value='';$('xy').placeholder='0–1000 по X и Y';return}selected=-1;route.push(['Своя точка',+m[1],+m[2]]);save('route',route);render()}
function marine(){
 let dist=route.reduce((s,[,x,y],i)=>i?s+Math.hypot(x-route[i-1][1],y-route[i-1][2]):0,0)
 let svg='<svg class="map" viewBox="0 0 1000 1000"><defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#32607a" stroke-width="2"/></pattern></defs><rect width="1000" height="1000" fill="url(#grid)"/>'+
 Array.from({length:9},(_,i)=>'<text x="'+((i+1)*100)+'" y="985" text-anchor="middle">'+(i+1)*100+'</text><text x="8" y="'+(900-i*100)+'">'+(i+1)*100+'</text>').join('')+
 '<polyline fill="none" stroke="#fff1ba" stroke-width="4" stroke-dasharray="10 5" points="'+route.map(([,x,y])=>x+','+(1000-y)).join(' ')+'"/>'+
 D.zones.map(([label,x,y,type],i)=>'<g data-n="'+i+'" onclick="routeAdd('+i+')" transform="translate('+x+' '+(1000-y)+')"><title>'+e(label)+' · '+x+':'+y+'</title><circle r="16" stroke="'+(i===selected?'white':'none')+'" stroke-width="4" fill="'+(type==='BANK'?'#65e0c3':'#91b8ff')+'"/><text text-anchor="middle" y="'+(label.startsWith('Банка 43')||i%2?40:-24)+'" style="font-size:23px">'+e(label.split(' ')[1])+'</text></g>').join('')+
 route.map(([,x,y],i)=>'<circle cx="'+x+'" cy="'+(1000-y)+'" r="10" fill="#ffcc80" pointer-events="none"/>').join('')+'</svg>'
 let a=rows.filter(r=>r.lake===sea)
 if(selected>=0){let [s,x,y]=D.zones[selected];a=a.filter(r=>{let [u,v]=r.xy.split(':').map(Number);return Math.hypot(u-x,v-y)<20||!r.xy&&r.spot.includes(s.split(' ')[1])})}
 return '<div class="grid cols">'+box('План переходов','<small><span class="up">● Банки</span>　<span class="blue">● Ямы</span>　Клик добавляет точку. Север сверху.</small>'+svg+'<p>Условная сетка X:Y, ориентиры округлены. Линии соединяют центры напрямую. Берег, глубины по пути и проходимость не учитываются.</p>'+link(map+'location/17','Сверить по карте RF4MAP'))+
 box('Маршрут · '+route.length,'<div class="tools">'+(routes.length?pick([[-1,'Мои маршруты'],...routes.map((r,i)=>[i,r.name])],-1,'restoreRoute(+this.value)'):'')+pick([[-1,'Добавить банку или яму'],...D.zones.map((z,i)=>[i,z[0]])],-1,'routeAdd(+this.value)')+'<input style="width:155px" id="xy" placeholder="X:Y">'+btn('Добавить','manual()')+'</div>'+route.map(([s,x,y],i)=>'<div class="line item"><b>'+(i+1)+'. '+e(s)+'</b><span>'+x+':'+y+'</span></div>').join('')+
 btn('Отменить шаг','route.pop();save("route",route);selected=-1;render()')+' '+btn('Все отчёты','selected=-1;render()')+
 '<div class="tools"><input type="text" id="routeName" placeholder="Название маршрута" maxlength="60">'+btn('Сохранить','storeRoute()')+'</div><p>По прямой ≈ '+Math.round(dist)+' ед. координат.</p><div class="tools"><label>Аренда, мин<input type="number" min="0" value="'+hire+'" onchange="hire=Math.max(0,+this.value);save(\'hire\',hire);render()"></label><label>Скорость, ед./мин<input type="number" min="0" value="'+speed+'" onchange="speed=Math.max(0,+this.value);save(\'speed\',speed);render()"></label></div>'+(speed?'<b>На ловлю ≈ '+Math.floor(hire-dist/speed)+' мин</b><small>Без обратного пути, если его нет в маршруте.</small>':'<small>Для оценки времени укажи свою скорость по координатам.</small>')+'<p>'+gear(sea)+'</p>')+'</div>'+
 box(selected>=0?e(D.zones[selected][0])+' · в радиусе 20 единиц или по названию':'Морские отчёты',list(a,30))+
 box('Приманки по видам · RF4MAP',table(['Рыба','Упоминаемые приманки'],D.sea.filter(x=>x[1].length).map(([f,b])=>[e(f),e(b.join(' · '))])))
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

