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
const ctx = vm.createContext({
 window:{chrome:{webview:{addEventListener(_, cb){receive=data=>cb({data})},postMessage(){}}},scrollTo(){}},
 document:{getElementById:get}, modal:get('modal'),setInterval(){},
 localStorage:{getItem(){return null},setItem(){}}
})
const run = code => vm.runInContext(code, ctx)
run(['core.js','recent-points.js','shell.js'].map(asset).join('\n'))
receive('seed')
assert.equal(run('latestFishingPoints(D.rows,D.asof).length'),35)
assert.equal(run('latestFishingPoints(Array.from({length:36},(_,i)=>({id:String(i),t:i+1})),40).at(-1).id'), '1')
assert.match(run('recentPointsScreen()'), /Публикаций: 35 \(до 35\)/)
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
