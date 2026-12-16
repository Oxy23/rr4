'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const asset = file => fs.readFileSync(path.join(__dirname, '..', 'desktop', file), 'utf8')
const seed = JSON.parse(asset('snapshot.json'))
const nodes = Object.create(null)
const get = id => nodes[id] ??= {innerHTML:'',textContent:'',open:false,scrollTop:0,showModal(){this.open=true},close(){this.open=false}}
get('data').textContent = JSON.stringify(seed)
let receive
const local=new Map()
const ctx = vm.createContext({
 window:{chrome:{webview:{addEventListener(_, cb){receive=data=>cb({data})},postMessage(){}}},scrollTo(){}},
 document:{getElementById:get}, modal:get('modal'),setInterval(){},
 localStorage:{getItem(key){return local.get(key)},setItem(key,value){local.set(key,value)}}
})
const run = code => vm.runInContext(code, ctx)
run(['core.js','recent-points.js','shell.js'].map(asset).join('\n'))
receive('seed')
assert.equal(run('latestFishingPoints(D.rows,D.asof).length'),100)
assert.equal(run('latestFishingPoints(Array.from({length:101},(_,i)=>({id:String(i),t:i+1})),110).at(-1).id'), '1')
assert.match(run('recentPointsScreen()'), /Публикаций: 100 \(до 100\)/)
assert.equal((run('recentPointsScreen()').match(/<article class="item point-card/g)||[]).length,100)
assert.equal(run('latestFishingPoints(D.rows,D.asof).every((p,i,a)=>!i||a[i-1].t>=p.t)'),true)
assert.equal(run('latestFishingPoints(D.rows,D.asof).some(p=>!p.farm&&!p.rare)'),true)
assert.match(run('recentPointsScreen()'), /id="recent-points"/)
assert.doesNotMatch(run('recentPointsScreen()'), /<a\b[^>]*href=/i)
const t = seed.asof
const shared = {src:'RF4MAP',url:'https://rf4map.ru/points/12',lake:'Лосиное',farm:false,rare:false,photos:[]}
const newest = {...shared,t:t-3,id:'m1',xy:'45:67',exact:false,note:'Новый <улов>'}
const older = {...shared,t:t-10,id:'m2',xy:'44:66',clip:'35',bait:'чужой червь'}
const post = {...shared,id:'p1',t:t-8,url:'https://t.me/rr4pepper/1',src:'Перчик'}
const rows = [
 older,post,newest,
 {...newest,t:t-30,note:'Дубль ID'},
 {...post,t:t-12,id:'p2',url:post.url+'/'},
 {...newest,t:t+1,id:'future'}, {...newest,t:0,id:'no-time'}
]
receive('data'+JSON.stringify({...seed,rows}))
assert.equal(run('latestFishingPoints(D.rows,D.asof).map(p=>p.id).join()'),'m1,p1,m2')
assert.match(run('recentPointsScreen()'), /Центр группы ≈ 45:67/)
run('openFishingPointReport("m1")')
assert.match(get('inside').innerHTML, /Новый &lt;улов&gt;/)
assert.match(get('inside').innerHTML, /Нет данных/)
assert.doesNotMatch(get('inside').innerHTML, /чужой червь|<a\b[^>]*href=|серебра \/ ч/i)
assert.equal(get('modal').open,true)
console.log('Recent points: bundled archive, ordering, exact dedup, cluster siblings, modal and escapes OK')

const precise={...shared,url:'https://t.me/rr4pepper/100',src:'Перчик',id:'p100',xy:'045:067',t:t-8,clip:'31',bait:'червь',fish:'Окунь',
 photos:['https://cdn4.telesco.pe/r.jpg'],labels:{0:'Сборка'},earn:{total:600,minutes:120,basis:'Отчёт автора'}}
const otherWater={...precise,id:'p101',url:'https://t.me/rr4pepper/101',lake:'Вьюнок',bait:'тесто',t:t-7,earn:null,labels:{0:'Улов'}}
const oldPrecise={...precise,id:'p102',url:'https://t.me/rr4pepper/102',xy:'45 / 67',t:t-86400}
const approximate={...precise,id:'m103',url:shared.url,src:'RF4MAP',exact:false,t:t-6,bait:'соседняя приманка'}
const preciseRows=[precise,otherWater,oldPrecise,approximate]
receive('data'+JSON.stringify({...seed,rows:preciseRows}))
run('nav(6); pointPreview("p100")')
assert.match(get('screen').innerHTML,/31 м/)
assert.match(get('screen').innerHTML,/Сборка/)
assert.match(get('screen').innerHTML,/Отслеживать точку/)
assert.match(get('screen').innerHTML,/История точки · 2/)
assert.equal(run('pointIdentity(D.rows[3])'),'')
assert.equal(run('pointHistory(pointIdentity(D.rows[0])).map(x=>x.id).join()'),'p100,p102')
assert.equal(run('pointFilterRows(pointArchive(),{exact:true,rigPhoto:true,fresh:true,clip:true},D.asof).map(x=>x.id).join()'),'p100')
assert.equal(run('pointFilterRows(pointArchive(),{rigPhoto:true},D.asof).some(x=>x.id==="p101")'),false)
run('pointToggleBookmark("p100"); pointCompareToggle("p100"); pointCompareToggle("p102")')
assert.equal(run('pointsUI.compare.length'),1)
assert.match(get('screen').innerHTML,/Эта точка уже выбрана/)
run('pointCompareToggle("p101")')
assert.equal(run('pointsUI.compare.length'),2)
assert.match(run('pointComparison()'),/300/)
assert.match(run('pointComparison()'),/тесто/)
assert.doesNotMatch(run('pointComparison()'),/соседняя приманка/)
run('pointOpenHistory("p100")')
assert.match(run('pointHistoryPane()'),/Показано 2 из 2/)
assert.doesNotMatch(run('pointHistoryPane()'),/Вьюнок|соседняя приманка/)
run('pointToggleWatch("p100");pointToggleWatch("m103")')
assert.equal(run('pointsPrefs.watches.length'),1)
assert.equal(run('pointNewReports(pointsPrefs.watches[0]).length'),0)
const fresh={...precise,id:'p104',url:'https://t.me/rr4pepper/104',xy:'45:67',t:t+30}
const alias={...fresh,id:'p105',url:'https://t.me/s/rr4pepper/104/',t:t+32}
const correctedOld={...precise,id:'p106',url:'https://t.me/s/rr4pepper/100/',t:t+40}
const late={...fresh,id:'p107',url:'https://t.me/rr4pepper/107',t:t-3}
run('pointView("watch")')
receive('data'+JSON.stringify({...seed,asof:t+60,rows:[...preciseRows,fresh,alias,correctedOld,late]}))
assert.match(get('screen').innerHTML,/Отслеживаемые · \+1/)
assert.equal(run('pointNewReports(pointsPrefs.watches[0]).length'),1)
run('pointMarkRead(pointsPrefs.watches[0].key)')
assert.equal(run('pointNewReports(pointsPrefs.watches[0]).length'),0)
assert.equal(run('pointReadPrefs().watches.length'),1)
assert.equal(run('pointReadPrefs().bookmarks.length'),1)
receive('data'+JSON.stringify({...seed,asof:t+61,rows:[otherWater]}))
run('pointView("saved");openFishingPointReport("p100")')
assert.match(get('inside').innerHTML,/Сохранённая копия публикации/)
assert.match(get('inside').innerHTML,/червь/)
assert.doesNotMatch(get('inside').innerHTML,/тесто|<a\b[^>]*href=/i)
assert.match(get('screen').innerHTML,/Закладки · 1/)
run('pointToggleBookmark("p100")')
assert.equal(run('pointReadPrefs().bookmarks.length'),0)
console.log('Workspace: bookmarks survive archive eviction, exact history, filter provenance, independent comparison, watch baseline/dedup/refresh and mark-read OK')

const sample=(i,offset,total,extra={})=>({...precise,id:'u'+i,url:'https://t.me/rr4pepper/'+(170+i),
 t:t-offset,rig:'Фидер',fish:'Карп',photos:[],labels:{},earn:{total,minutes:60,basis:'Отчёт автора'},...extra})
const first=sample(1,800,350,{authorHandle:'@AnglerOne'})
const second=sample(2,980,400,{authorHandle:'@AnglerTwo'})
const third=sample(3,260000,450,{authorHandle:'@AnglerOne'})
const fourth=sample(4,350000,500,{authorHandle:'@AnglerOne'})
const fifth=sample(5,400000,1300)
const copy={...first,id:'duplicates',url:'https://t.me/s/rr4pepper/171/',t:t-700}
const caption='На закормленной бровке рыба стояла плотной стаей, клевала после каждого подхода к глубокой точке на правой стороне водоёма.'
const rough2=sample(6,1400,800,{src:'RF4MAP',exact:false})
const other2=sample(7,1500,999,{lake:'Вьюнок'})
const unknown=sample(8,1600,999,{rig:'',authorHandle:'владелец группы'})
const cafe=sample(9,1900,920,{earn:{total:920,minutes:60,includesCafe:true}})
const short=sample(10,2700,910,{earn:{total:910,minutes:45}})
const approx=sample(11,2810,940,{note:'вышло примерно 940 серебра за час'})
const spin=sample(12,420000,700,{rig:'Джиг'})
const repeated=sample(13,720,350,{authorHandle:'@AnglerOne',note:caption,src:'Все точки'})
first.note=caption
const evidenceRows=[first,second,third,fourth,fifth,copy,rough2,other2,unknown,cafe,short,approx,spin,repeated]
receive('data'+JSON.stringify({...seed,rows:evidenceRows}))
const obj=JSON.parse(run('JSON.stringify(pointEvidence(D.rows[0]))'))
assert.equal(obj.fresh.authors,2)
assert.equal(obj.fresh.without,4)
assert.equal(obj.fresh.possible,1)
assert.equal(obj.fresh.repeated,1)
assert.deepEqual(obj.methods[0],{method:'bottom',n:5,max:1300,mid:450,low:400,high:500})
assert.equal(obj.methods[1].mid,null)
assert.equal(run('pointEvidence(D.rows[6])'),null)
assert.match(run('pointEarningsPanel(D.rows[0],true)'),/Средние 50% отчётов: 400–500/)
assert.match(run('pointEarningsPanel(D.rows[0],true)'),/с разными @никами: 2/)
assert.doesNotMatch(run('pointEarningsPanel(D.rows[0],true)'),/@AnglerOne|@AnglerTwo/)
assert.match(run('pointEarningsPanel(D.rows[12])'),/Мало данных/)
assert.equal(run('pointRange([310,520]).mid'),null)
const unknownOnly=sample(40,100,620,{rig:''})
receive('data'+JSON.stringify({...seed,rows:[unknownOnly]}))
assert.match(run('pointEarningsPanel(D.rows[0])'),/Лучший отдельный отчёт: 620/)
assert.doesNotMatch(run('pointEarningsPanel(D.rows[0])'),/Средние 50% отчётов:/)
receive('data'+JSON.stringify({...seed,rows:evidenceRows}))
run('openFarmReport("u1")')
assert.match(get('inside').innerHTML,/Типичный заработок по точке/)
assert.match(get('inside').innerHTML,/Средние 50% отчётов: 400–500/)
console.log('Point evidence: same-point and 24h gates, exact/likely duplicate counts, explicit author counts only, 14d method range and signed/short/cafe exclusions OK')

function classify(fields){
 ctx.methodExample=fields
 return run('pointReportMethod(methodExample)')
}
assert.equal(classify({lake:'Ахтуба',rig:'Матчевая оснастка'}),'float')
assert.equal(classify({lake:'Сура',note:'Спуск 185 см; клипса 10–15.'}),'float')
assert.equal(classify({lake:'Сура',note:'Поймал карпов на поплавок.'}),'float')
assert.equal(classify({lake:'Медное',rig:'Классический Pop-Up'}),'bottom')
assert.equal(classify({lake:'Медное',bait:'Клубника Pop-Up 20'}),'bottom')
assert.equal(classify({lake:'Лосиное',note:'Ловил на фидер с крючком №4.'}),'bottom')
assert.equal(classify({lake:'Медное',note:'Свежая малина PopUp 20 + малиновый крем. Прикормка: молотая кукуруза.'}),'bottom')
assert.equal(classify({lake:'Лосиное',note:'В прикорм добавляю молотую кукурузу, свежую малину PopUp 10 (дроблёную).'}),'')
assert.equal(classify({lake:'Лосиное',body:'Отчёт - Способ ловли: спиннинг - Рыба: окунь'}),'spin')
assert.equal(classify({lake:'Норвежское море',rig:'Пилкинг, тяжёлый джиг'}),'sea')
assert.equal(classify({lake:'Медное',rig:'Джиг или фидер'}),'')
assert.equal(classify({lake:'Медное',note:'Поймал рыбу около донной бровки.',fish:'Карп',bait:'Червь'}),'')
assert.equal(classify({lake:'Медное',note:'Друг ловил на фидер, я пока не забрасывал.'}),'')
assert.equal(classify({lake:'Медное',rig:'Не фидер'}),'')
const mult=[]
for(let i=0;i<216;i++){
 mult.push({...precise,id:'filtered-'+i,url:'https://t.me/rr4pepper/'+(301+i),t:t-i*60-1,rig:i<110?'Матчевая':i<213?'Фидер':'Джиг'})
}
receive('data'+JSON.stringify({...seed,rows:mult}))
run('nav(6); pointView("feed"); pointClosePanel(); pointSetMethod("bottom","points-filter-method")')
assert.match(get('screen').innerHTML,/Публикаций: 100 \(до 100\) · Донная/)
assert.match(get('screen').innerHTML,/data-id="filtered-110"/)
assert.match(get('screen').innerHTML,/data-id="filtered-209"/)
assert.doesNotMatch(get('screen').innerHTML,/data-id="filtered-109"|data-id="filtered-210"/)
run('pointSetMethod("spin","points-filter-method")')
assert.match(get('screen').innerHTML,/Публикаций: 3 \(до 100\) · Спиннинговая/)
run('pointClearFilters()')
assert.equal(run('pointsUI.filters.method'),'')
assert.match(get('screen').innerHTML,/data-id="filtered-0"/)
console.log('Method filter: four exclusive groups, uncertain reports preserved in All, compound filters before the 100 cap and reset OK')
