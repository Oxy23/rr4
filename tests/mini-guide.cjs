'use strict'
const assert=require('node:assert/strict')
const model=require('../desktop/mini-guide-model.js')
const now=1797379140
const p=model.normalize({nick:'Test',level:27,silver:'2 000,5',method:'bottom',copies:3,
 skills:{bottom:94.5,spin:120,float:0},
 gear:[
  {name:'Fortuna FD420',role:'rod',method:'bottom',qty:1},
  {name:'Fortuna FD420',role:'rod',method:'bottom',qty:1},
  {name:'Gold 60s',role:'reel',method:'bottom',qty:1},
  {name:'Mono',role:'line',method:'bottom',qty:2},
  {name:'Поводок',role:'end',method:'bottom',qty:2},
  {name:'Монтаж',role:'rig',method:'bottom',qty:2}
 ],
 offers:[
  {name:'Syberia Gold 60s',role:'reel',method:'bottom',level:20,price:1800,t:now},
  {name:'Locked',role:'rod',method:'bottom',level:33,price:10,t:now}
 ],
 waters:[{name:'Медное',method:'bottom',cost:50},{name:'Янтарное',method:'bottom',cost:null}],
 sessions:[300,400,500].map(gross=>({name:'Медное',method:'bottom',gross,cost:50,minutes:60,t:now-50}))
})
assert.equal(p.silver,2000.5)
assert.equal(p.skills.bottom,94.5)
assert.equal(p.skills.float,0)
assert.equal(p.skills.spin,undefined)
assert.equal(p.gear[0].qty,2)
assert.equal(p.offers[0].t,now)
assert.equal(p.sessions.length,3)
const ref={level:20,parts:[['rod','Syberia Fortuna FD420',9,478],['reel','Syberia Gold 60s',20,1847]]}
const c=model.compare(p,ref)
assert.deepEqual(c.lines.map(x=>[x.owned,x.missing]),[[2,1],[1,2]])
assert.equal(c.subtotal,4078)
assert.equal(c.need,2077.5)
const retired=model.compare(p,{level:30,parts:[['reel','Beluga Venga 10000',30,32722,true]]})
assert.equal(retired.unknown.length,1)
assert.equal(retired.locked,true)
assert.equal(retired.need,null)
assert.equal(model.equipment(p).missing.length,0)
const sessions=model.waters(p,{time:now,remaining:c.need})
assert.equal(sessions[0].estimate.usual,350)
assert.ok(sessions[0].eta.fast<sessions[0].eta.slow)
assert.equal(sessions[1].estimate,null)
assert.equal(model.waters({...p,gear:[]},{time:now}).length,0)
assert.equal(model.hours(500,{n:2,usual:250,low:225,high:275}),null)
assert.equal(model.hours(500,{n:4,usual:150,low:-20,high:200}).slow,null)
assert.equal(model.matchesReport({lake:'Медное',rig:'Классический Pop-Up'},'bottom'),true)
assert.equal(model.matchesReport({lake:'Медное',fish:'Карп'},'bottom'),false)
const custom=model.normalize({...p,comparisons:[{id:'local-sample',title:'Друг',level:30,playerLevel:45,method:'bottom',
 parts:[['rod','Fortuna FD420',9,478,false,3],['rod','Wingate FF130XH',23,null,false,1]]}]})
const reference=model.compare(custom,custom.comparisons[0])
assert.equal(reference.lines[0].missing,1)
assert.equal(reference.lines[1].missing,1)
assert.equal(reference.unknown.length,1)
assert.equal(custom.comparisons[0].playerLevel,45)
console.log('Mini-guide: local profile, skills, exact multi-rod gaps, level, withdrawn items, funds and measured saving ranges OK')
