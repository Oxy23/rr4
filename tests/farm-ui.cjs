// Run from the repository root: node tests/farm-ui.cjs
// No browser, network requests, additional dependencies, or user profile.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const asset = file => fs.readFileSync(path.join(__dirname, '..', 'desktop', file), 'utf8')
const seed = JSON.parse(asset('snapshot.json'))
const nodes = Object.create(null)
const get = id => nodes[id] ??= {innerHTML:'',textContent:'',open:false,scrollTop:0,querySelectorAll(){return []},showModal(){this.open=true},close(){this.open=false}}
get('data').textContent = JSON.stringify(seed)
const settings = new Map([
  ['oxy.cost','{"Медное":15}'],
  ['oxy.farm','{"stamp":123,"items":[["Медное",765432,"Старый импорт"]]}'],
  ['oxy.goals','["Жерех"]'],
  ['oxy.snapshots','[{"stamp":123,"items":[["Медное",700,"Свой улов"]]}]']
])
const messages = []
let receive
const webview = {
  addEventListener(type, cb){if(type==='message')receive=data=>cb({data})},
  postMessage(value){messages.push(value)}
}
const ctx = vm.createContext({
  window:{chrome:{webview},scrollTo(){}}, document:{getElementById:get}, modal:get('modal'),
  setInterval(){}, localStorage:{getItem:k=>settings.get(k),setItem:(k,v)=>settings.set(k,v)}
})
const run = code => vm.runInContext(code, ctx)
const screen = () => get('screen').innerHTML
const details = () => get('inside').innerHTML
run(['core.js','recent-points.js','shell.js'].map(asset).join('\n'))
receive('seed')
assert.deepEqual(messages,['load','done','auto'])
assert.match(screen(), /class="box board"/)
assert.match(screen(), /Отчёты игроков/)
assert.doesNotMatch(screen(), /RF4DB|Вставить рейтинг|765432|Старый импорт/i)
run('about()')
assert.match(details(),/Подробное обновление/)
run('sync(); syncDeep()')
assert.deepEqual(messages.slice(-2),['sync','sync-deep'])
messages.splice(-2)
const legacy = source => {
 const kept=[]
 const normalized=s=>String(s).toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]/g,'')
 for(const x of source){
  if(!kept.some(y=>x.src!==y.src&&Math.abs(y.t-x.t)<10800&&x.lake===y.lake&&
   ((x.fish&&normalized(x.fish)===normalized(y.fish))||(!x.fish&&!y.fish&&x.farm&&y.farm))&&
   ((x.xy&&x.xy===y.xy)||(!x.xy||!y.xy)&&Math.abs(y.t-x.t)<300&&x.fish)))kept.push(x)
 }
 return kept.map(x=>x.id)
}
assert.deepEqual(JSON.parse(run('JSON.stringify(rows.map(r=>r.id))')),legacy(seed.rows))
const sample = [
 {id:'a',t:10805,lake:'Медное',xy:'56:50',src:'A',fish:'Ёрш'},
 {id:'b',t:10795,lake:'Медное',xy:'56:50',src:'B',fish:'Ерш'},
 {id:'c',t:10790,lake:'Медное',xy:'',src:'B',fish:'Ерш'},
 {id:'d',t:10504,lake:'Медное',xy:'',src:'B',fish:'Ерш'},
 {id:'e',t:10300,lake:'Медное',xy:'56:50',src:'A',fish:'' ,farm:true},
 {id:'f',t:10299,lake:'Медное',xy:'56:50',src:'B',fish:'' ,farm:true},
 {id:'g',t:10300,lake:'Медное',xy:'',src:'B',fish:'' ,farm:true}
]
assert.deepEqual(JSON.parse(run('(()=>{const saved=D.rows; D.rows='+JSON.stringify(sample)+
 ';dedupe();const ids=JSON.stringify(rows.map(r=>r.id));D.rows=saved;dedupe();return ids})()')),legacy(sample))
assert.equal(run('tabs.join(",")'),'Фарм,Сводка,Динамика,Синяк,Море,Турнир,Точки ловли')
for (let i=0;i<7;i++) {
  run('nav('+i+')')
  assert.ok(screen().length>100)
  assert.doesNotMatch(screen(),/<a\b[^>]*href=/i)
}
assert.doesNotMatch(get('menu').innerHTML,/Профиль|Мои снасти/)
assert.equal(run('typeof miniGuideScreen'),'undefined')
run('nav(3)')
assert.doesNotMatch(screen(),/В профиле/)
run('nav(6);nav(7)')
assert.match(screen(), /id="recent-points"/)
assert.equal(run('latestFishingPoints(D.rows,D.asof).length'),100)
run('nav(4)')
assert.match(screen(), /Публикации · Норвежское море/)
assert.doesNotMatch(screen(), /План переходов|Мои маршруты|План маршрута|<svg|routeName/i)
assert.match(screen(), /Открыть отчёт/)
run('nav(0);about()')
assert.doesNotMatch(details(), /Мои снасти|OxyGen1um/)
assert.doesNotMatch(details(), /undefined|href=""/)
run('community()')
assert.match(details(), /Схема точек и график/)
const seedRate = seed.rows.find(p=>p.earn && p.verified)
if (seedRate) {
  ctx.requested = seedRate.id
  run('openFarmReport(requested)')
  assert.ok(details().includes(seedRate.id))
  assert.ok(details().includes(seedRate.earn.basis))
}

// Two similar posts, none of their fields should travel between them.
const t = Math.floor(Date.now()/1000)
const a = {id:'p10',url:'https://t.me/rr4pepper/10',src:'Перчик',farm:true,lake:'Медное',
  xy:'11:22',fish:'Карп',bait:'',spot:'',clip:'',t,note:'Первая публикация <script>',body:'Первая публикация <script>\nДополнительное описание сборки.',
  earn:{total:1501,minutes:120,basis:'Рынок на фото 2'},verified:{main:1},
  main:1,labels:{1:'Сборка'},photos:['https://bad.example/x','https://cdn4.telesco.pe/img.jpg']}
const b = {...a,id:'g20',url:'https://t.me/rf4map/20',src:'RF4MAP · TG',t:t-90,
  clip:'22',bait:'Чужая насадка',rig:'Чужой монтаж',note:'Вторая публикация',body:'Вторая публикация',verified:undefined,
  photos:['https://cdn4.telesco.pe/other.jpg'],main:0,labels:{}}
const price = (id,minutes,total,extras={})=>({...a,id,xy:id,t:t-300,
  earn:{minutes,total,...extras},verified:undefined,labels:{},photos:[]})
const payload = {...seed,asof:t,errors:[],albums:['p10-1.jpg'],rows:[
  a,b, price('p12',60,651),price('p13',40,850,{includesCafe:true}),
  price('p14',60,930,{lower:true}),price('p15',60,820,{approx:true}),
  price('p16',0,800),{...price('p17',60,850),t:t-172800},
  {...price('p18',60,890),t:t+2000}
]}
const inject = data=>receive('data'+JSON.stringify(data))
inject(payload)
run('setFarmHours(24)')
assert.equal(settings.get('oxy.farmHours'),'24')
assert.equal(run('rows.find(p=>p.id==="p10").bait'),'')
assert.equal(run('rows.find(p=>p.id==="p10").clip'),'')
assert.equal(run('farmResults(recent(D.rows,24)).rated.map(v=>v.r.id).join()'),'p10,p12')
assert.equal(run('farmResults(recent(D.rows,24)).reposts.map(v=>v.r.id).join()'),'g20')
assert.equal(run('farmResults(recent(D.rows,24)).limited.length'),3)
assert.equal(run('farmResults(recent(D.rows,24)).unpriced.length'),1)
assert.ok(!screen().includes('data-id="p17"')&&!screen().includes('data-id="p18"'))
assert.match(screen(),/Мало данных/)
assert.match(screen(),/Короткая сессия · С кафе/)
assert.match(screen(),/Оценка автора/)
assert.match(screen(),/Нижняя граница/)
assert.match(screen(),/750,5/)
run('openFarmReport("p10")')
assert.match(details(),/Первая публикация &lt;script&gt;/)
assert.match(details(),/https:\/\/albums\.oxygen\.example\/p10-1\.jpg/)
assert.match(details(),/data-fallback="https:\/\/cdn4\.telesco\.pe\/img\.jpg"/)
assert.match(details(),/Фото 2 · Сборка/)
assert.doesNotMatch(details(),/Чужая насадка|Чужой монтаж|Вторая публикация|bad\.example|other\.jpg|<script>/)
run('openFarmReport("g20")')
assert.match(details(),/Чужая насадка/)
assert.doesNotMatch(details(),/Первая публикация|p10-1\.jpg/)
for (const link of ['javascript:x','file:///c:/foo','https://cdn3.telesco.pe.evil/x',
  'https://cdn4.telesco.pe@bad.site/foo','https://cdn4.telesco.pe:8080/a',
  'https://albums.oxygen.example/../../x','https://cdn4.telesco.pe\\@bad.site/foo']) {
  ctx.remote=link
  assert.equal(run('photoURL(remote)'),'')
}
for (const domain of ['cdn3.telegram-cdn.org','cdn2.telesco.pe','sun8-9.vkuserphoto.ru','sun9-1.userapi.com']) {
  ctx.remote='https://'+domain+'/photo?v=1'
  assert.equal(run('photoURL(remote)'),ctx.remote)
}
assert.doesNotMatch(run('reportLinks({url:"https://t.me/rr4pepper/31",id:"p32"})'),/href/)
assert.match(run('pointLabel({xy:"12:22",exact:false})'),/Центр группы/)
const img={dataset:{fallback:'https://cdn1.telesco.pe/p.jpg'},parentElement:{classList:{add(){}}}}
ctx.img=img
run('farmPhotoError(img)')
assert.equal(img.src,'https://cdn1.telesco.pe/p.jpg')
assert.equal(img.dataset.fallback,undefined)
run('farmPhotoError(img)')
assert.equal(img.hidden,true)
assert.doesNotMatch(screen(), /RF4DB|Свой улов|Вставить рейтинг|765432/i)
assert.equal(run('typeof importFarm'), 'undefined')
assert.equal(run('typeof manualFarm'), 'undefined')
run('nav(1);show("<h2>Проверочный список</h2>");openFarmReport("p10")')
assert.match(details(), /Сохранённый текст публикации/)
assert.match(details(), /Дополнительное описание сборки/)
assert.doesNotMatch(details(), /<a\b[^>]*href=|<script>/i)
run('backFromFarmReport()')
assert.match(details(), /Проверочный список/)
run('nav(0)')
receive('error')
assert.match(get('alerts').innerHTML,/Обновить отчёты не удалось/)
assert.match(screen(), /data-id="p10"/)
receive('data{"rows":[]}')
assert.match(screen(), /data-id="p10"/)
inject({...payload,rows:[price('p99',10,500)],refresh:{farmSources:[]}})
assert.match(screen(),/нет сопоставимых результатов/)
assert.match(get('alerts').innerHTML,/Обновить отчёты не удалось/)
run('openFarmReport("p10")')
assert.match(details(), /больше не доступна/)
inject({...payload,asof:t-86400})
assert.match(get('alerts').innerHTML,/больше шести часов/)
inject(payload)
assert.equal(get('alerts').innerHTML,'')
assert.equal(settings.get('oxy.goals'),'["Жерех"]')
assert.equal(settings.get('oxy.cost'),'{"Медное":15}')
assert.deepEqual(messages,['load','done','auto'])
const root=path.join(__dirname,'..')
for(const filename of ['app.js','desktop/core.js','desktop/shell.js','desktop/collector.py','desktop/Oxygen.cs','desktop/snapshot.json','reports.json','desktop/sources.txt','desktop/guide.txt']){
  assert.doesNotMatch(fs.readFileSync(path.join(root,filename),'utf8'), /rf4db|2dba687e-86a3-4740-b63b-722315f6f4e2/i,filename)
}
const webNodes=Object.create(null)
const getWeb=id=>webNodes[id]??={innerHTML:'',textContent:'',open:false,scrollTop:0,querySelectorAll(){return []},showModal(){this.open=true},close(){this.open=false}}
getWeb('data').textContent=fs.readFileSync(path.join(root,'reports.json'),'utf8')
const webCtx=vm.createContext({document:{getElementById:getWeb},window:{scrollTo(){}},setInterval(){},
  localStorage:{getItem:k=>settings.get(k),setItem(){}}})
vm.runInContext(fs.readFileSync(path.join(root,'app.js'),'utf8'),webCtx)
assert.match(getWeb('screen').innerHTML,/Фарм по отчётам/)
assert.doesNotMatch(getWeb('screen').innerHTML,/<a\b[^>]*href=/i)
assert.doesNotMatch(getWeb('screen').innerHTML,/RF4DB|765432|Старый импорт|Вставить рейтинг/i)
vm.runInContext('nav(4)',webCtx)
assert.match(getWeb('screen').innerHTML,/Публикации · Норвежское море/)
assert.doesNotMatch(getWeb('screen').innerHTML,/<svg|routeName|План переходов/i)
console.log('Farm UI: OK · ranking, provenance, gallery, refresh, 7 tabs, no legacy farm data in desktop or web')
