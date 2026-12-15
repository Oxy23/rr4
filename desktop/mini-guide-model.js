/* Local rules and evidence for the equipment guide. No game-client access. */
const MiniGuide = (() => {
 const roles={rod:'Удилище',reel:'Катушка',line:'Леска / шнур',end:'Крючок / поводок',rig:'Оснастка и наживка'}
 const methods={
  bottom:{label:'Донная / карповая',match:/фидер|донн|карпов|pop[ -]?up|поп[ -]?ап|методн/i,why:'Начни с совместимого удилища и катушки. В расходах учитывай прикормку, наживку и ремонт.'},
  spin:{label:'Спиннинг',match:/спиннинг|рывков|твич|джиг|равномерн.*провод|рыскани/i,why:'Сверь тип катушки и тест удилища с массой приманки. Не меняй весь комплект из-за одной тяжёлой приманки.'},
  float:{label:'Поплавок с катушкой',match:/болон|матч|поплавоч/i,why:'Для болонки или матча подбирай огрузку под тест удилища. Маховую снасть без катушки этот расчёт не оценивает.'},
  sea:{label:'Морская в отвес',match:/пильк|морск.*отвес|ловл.*в отвес/i,why:'Сверь вес пилькера с тестом удилища, а запас шнура с глубиной и ожидаемыми рывками. Учти аренду катера.'},
  troll:{label:'Троллинг',match:/троллинг/i,why:'Учитывай заглубление приманки, требуемый запас шнура, аренду и расход топлива, если он есть.'}
 }
 const skills={float:'Поплавочная ловля',spin:'Спиннинговая ловля',bottom:'Доночная ловля',sea:'Морская ловля',bait:'Изготовление наживок',lure:'Изготовление приманок',feed:'Приготовление прикормки',food:'Кулинария'}
 const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key)
 const DAY=86400
 function number(x){
  if(x===null||x===undefined||typeof x==='boolean')return null
  const s=typeof x==='string'?x.trim().replace(/[\s\u00a0\u202f]/g,'').replace(',','.') : x
  if(s===''||(typeof s==='string'&&!/^\d+(?:\.\d+)?$/.test(s)))return null
  const n=Number(s)
  return Number.isFinite(n)&&n>=0&&n<=1000000000?n:null
 }
 function integer(v,min,max){
  const n=number(v)
  return n!==null&&Number.isInteger(n)&&n>=min&&n<=max?n:null
 }
 const timeOf=x=>Number.isSafeInteger(x)&&x>0&&x<5000000000?x:0
 const str=(s,max=96)=>typeof s==='string'?s.trim().slice(0,max):''
 const key=s=>str(s,300).toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]/g,'')
 const method=id=>own(methods,id)?id:'bottom'
 const arr=(x,m)=>Array.isArray(x)?x.slice(0,m).filter(r=>r&&typeof r==='object'):[]
 const sku=r=>[r.method,r.role,key(r.name)].join('|')
 function normalize(p){
  p=p&&typeof p==='object'?p:{}
  const out={nick:str(p.nick,40),level:integer(p.level,1,999),silver:number(p.silver),method:method(p.method),
   target:typeof p.target==='string'?p.target.slice(0,125):'',reference:str(p.reference,50),copies:integer(p.copies,1,3)||1,skills:{},gear:[],offers:[],waters:[],sessions:[],comparisons:[]}
  for(const name of Object.keys(skills)){const v=number(p.skills?.[name]);if(v!==null&&v<=100)out.skills[name]=Math.round(v*100)/100}
  const item=(r,role='role')=>({name:str(r.name),role:own(roles,r[role])?r[role]:'',method:own(methods,r.method)?r.method:''})
  const owned=new Map()
  for(const r of arr(p.gear,120)){
   const i=item(r)
   if(!i.name||!i.role||!i.method)continue
   const old=owned.get(sku(i))
   i.qty=Math.min(99,(old?.qty||0)+(integer(r.qty,1,99)||1))
   owned.set(sku(i),i)
  }
  out.gear=[...owned.values()]
  const offers=new Map()
  for(const r of arr(p.offers,100)){
   const i={...item(r),price:number(r.price),level:integer(r.level,1,999),t:timeOf(r.t),catalog:r.catalog===true}
   if(i.name&&i.role&&i.method&&i.price!==null)offers.set(sku(i),i)
  }
  out.offers=[...offers.values()]
  const water=new Map()
  for(const r of arr(p.waters,100)){
   const name=str(r.name)
   if(!name||!own(methods,r.method))continue
   water.set(r.method+'|'+key(name),{name,method:r.method,cost:number(r.cost)})
  }
  out.waters=[...water.values()]
  out.sessions=arr(p.sessions,240).map(r=>({name:str(r.name),method:own(methods,r.method)?r.method:'',t:timeOf(r.t),
   minutes:integer(r.minutes,20,360),gross:number(r.gross),cost:number(r.cost)})).filter(r=>r.name&&r.method&&r.t&&r.minutes!==null&&r.gross!==null&&r.cost!==null)
  out.comparisons=arr(p.comparisons,16).map(r=>({
   id:/^local-[a-z0-9-]+$/.test(r.id||'')?r.id:'',method:own(methods,r.method)?r.method:'',
   title:str(r.title),playerLevel:integer(r.playerLevel,1,999),level:integer(r.level,1,999),
   custom:true,parts:(Array.isArray(r.parts)?r.parts:[]).slice(0,12)
      .filter(x=>Array.isArray(x)&&own(roles,x[0])&&str(x[1]))
      .map(x=>[x[0],str(x[1]),integer(x[2],1,999),number(x[3]),false,integer(x[5],1,99)||1])
  })).filter(r=>r.id&&r.method&&r.title&&r.parts.length)
  if(!out.offers.some(x=>sku(x)===out.target))out.target=''
  return out
 }
 function equipment(p){
  const have=p.gear.filter(x=>x.method===p.method)
  const missing=Object.keys(roles).filter(role=>!have.some(x=>x.role===role))
  const offers=p.offers.filter(x=>x.method===p.method).map(x=>{
   const owned=have.some(r=>sku(x)===sku(r))
   const locked=x.level===null||p.level===null?null:p.level<x.level
   const need=p.silver===null?null:Math.max(0,Math.round((x.price-p.silver)*100)/100)
   return {...x,owned,locked,need,required:missing.includes(x.role)}
  }).sort((a,b)=>a.owned-b.owned||(b.required-a.required)||(Number(a.locked!==false)-Number(b.locked!==false))||a.price-b.price)
  const basket=missing.map(role=>offers.find(x=>x.role===role&&!x.owned&&x.locked===false)).filter(Boolean)
  const best=basket[0]||offers.find(r=>!r.owned&&r.locked===false)||null
  const selected=offers.find(x=>!x.owned&&sku(x)===p.target)||best
  return {have,missing,offers,basket,basketTotal:basket.length===missing.length?basket.reduce((s,x)=>s+x.price,0):null,best,selected}
 }
 function q(a,part){
  const i=(a.length-1)*part, lo=Math.floor(i),hi=Math.ceil(i)
  return a[lo]+(a[hi]-a[lo])*(i-lo)
 }
 function samples(values){
  const a=values.filter(Number.isFinite).sort((x,y)=>x-y)
  const n=a.length
  if(n<3)return {n}
  return {n,low:q(a,.2),usual:q(a,.5),high:q(a,.8)}
 }
 function matchesReport(r,m){
  if(m==='sea'&&key(r.lake)!==key('Норвежское море'))return false
  // Use only an explicitly described method; names of fish don't imply gear.
  const text=[r.rig,r.spot,r.bait,(r.body||r.note||'').slice(0,260)].filter(Boolean).join(' ')
  const hits=Object.keys(methods).filter(k=>methods[k].match.test(text))
  return hits.length===1&&hits[0]===m
 }
 function hours(remaining,s){
  if(!s||s.n<3||remaining===null||remaining<=0||s.usual<=0||s.high<=0)return null
  return {fast:Math.ceil(remaining/s.high*10)/10,slow:s.low>0?Math.ceil(remaining/s.low*10)/10:null,
   typical:Math.ceil(remaining/s.usual*10)/10}
 }
 function modelKey(s){
  const n=str(s).replace(/^(?:beluga|syberia|segun|heaven creek|wta|sat|kama|zeiman|kingfisher|sputnik|express fishing|trident)\s+/i,'')
  return key(n)
 }
 function compare(p, ref, catalog=[]){
  const copies=!ref.custom&&p.method==='bottom'?p.copies:1
  const lines=ref.parts.map(([role,name,level,seedPrice,legacy,quantity])=>{
   const same=x=>x.role===role&&modelKey(x.name)===modelKey(name)
   // Durable pieces count per rod. Do not invent how many packs of consumables
   // fill several reels; their budgets are tracked per pack when entered.
   const durable=role==='rod'||role==='reel'
   const want=quantity??(durable?copies:1)
   const owned=p.gear.filter(x=>x.method===p.method&&same(x)).reduce((n,x)=>n+x.qty,0)
   const missing=Math.max(0,want-owned)
   const personal=p.offers.find(x=>x.method===p.method&&same(x))
   const match=catalog.find(same)
   const unavailable=!!(legacy||match?.unavailable)
   const price=unavailable?null:personal?.price??number(match?.price)??seedPrice
   const minLevel=personal?.level??integer(match?.level,1,999)??level
   return {role,name,minLevel,price,owned,missing,want,unavailable,
    cost:missing===0?0:price===null?null:Math.round(price*missing*100)/100,
    by:personal?(personal.catalog?'Ориентир каталога':'Твоя цена'):price!==null?'Ориентир каталога':''}
  })
  const unknown=lines.filter(x=>x.missing&&x.cost===null)
  const subtotal=Math.round(lines.reduce((n,x)=>n+(x.cost||0),0)*100)/100
  const locked=p.level===null||ref.level===null?null:p.level<ref.level
  const need=p.silver===null||unknown.length?null:Math.max(0,Math.round((subtotal-p.silver)*100)/100)
  return {ref,lines,copies,unknown,subtotal,locked,need}
 }
 function waters(p,{time,publicRows=[],asof=0,remaining}){
  const kit=equipment(p)
  if(kit.missing.length)return []
  const active=p.waters.filter(w=>w.method===p.method)
  return active.map(w=>{
   const personal=p.sessions.filter(r=>r.method===p.method&&key(r.name)===key(w.name)&&r.t<=time+120&&r.t>=time-30*DAY)
   const community=publicRows.filter(r=>key(r.lake)===key(w.name)&&r.t<=asof&&r.t>=time-7*DAY&&matchesReport(r,p.method))
   const mine=samples(personal.map(r=>(r.gross-r.cost)*60/r.minutes))
   const reported=samples(w.cost===null?[]:community.map(r=>r.earn.total*60/r.earn.minutes-w.cost))
   const estimate=mine.n>=3?mine:reported.n>=3?reported:null
   return {...w,personal:mine.n,community:community.length,source:estimate?(estimate===mine?'Мои сессии · 30 дней':'Отчёты игроков · 7 дней'):'',
    estimate,eta:hours(remaining===undefined?kit.selected?.need??null:remaining,estimate)}
  }).sort((a,b)=>(b.estimate?.usual??-Infinity)-(a.estimate?.usual??-Infinity)||a.name.localeCompare(b.name,'ru'))
 }
 return {roles,methods,skills,number,integer,key,sku,normalize,equipment,waters,hours,matchesReport,compare,modelKey}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=MiniGuide
