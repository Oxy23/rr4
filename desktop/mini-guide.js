let guideProfile=MiniGuide.normalize(read('miniGuide',{}))
let guideEditor=''
let guidePrefill=null,guideCatalogFilter={q:'',role:'',limit:32}
const GuideCatalog=typeof guideCatalogData!=='undefined'?guideCatalogData:{checked:'',coverage:[],items:[]}
const guideCatalogItems=Array.isArray(GuideCatalog.items)?GuideCatalog.items:[]
const guideRefs=()=>[...(typeof GuideReferences==='undefined'?[]:GuideReferences),...guideProfile.comparisons].filter(r=>r.method===guideProfile.method)
 .sort((a,b)=>{const level=guideProfile.level||0;return Number((a.level||0)>level)-Number((b.level||0)>level)||Math.abs(level-(a.playerLevel??a.level??0))-Math.abs(level-(b.playerLevel??b.level??0))})
function saveGuideSkills(form){
 const values=guideValues(form), custom={}
 for(const key of Object.keys(MiniGuide.skills)){
  const s=values[key].trim(),v=MiniGuide.number(s)
  if(s&&(v===null||v>100)){$('guide-skill-error').textContent='Прогресс навыка должен быть от 0 до 100%. Пустое поле = неизвестно.';return false}
  if(s)custom[key]=v
 }
 guideProfile.skills=custom
 guideSave()
 return false
}
function importGuide(form){
 const raw=guideValues(form).transfer||''
 if(!raw||raw.length>200000){$('guide-import-error').textContent='Вставь JSON профиля (до 200 КБ).';return false}
 try{
  const d=JSON.parse(raw)
  if(!d||Array.isArray(d)||typeof d!=='object')throw Error()
  const allowed=['nick','level','silver','method','gear','skills','offers','waters','sessions','reference','copies','target','comparisons']
  const keys=allowed.filter(key=>Object.prototype.hasOwnProperty.call(d,key))
  if(!keys.length)throw Error()
  for(const key of ['gear','offers','waters','sessions','comparisons'])if(keys.includes(key)&&!Array.isArray(d[key]))throw Error()
  if(keys.includes('skills')&&(!d.skills||typeof d.skills!=='object'||Array.isArray(d.skills)))throw Error()
  const merged={...guideProfile,...Object.fromEntries(keys.map(key=>[key,d[key]]))}
  guideProfile=MiniGuide.normalize(merged)
  guideSave()
 }catch{$('guide-import-error').textContent='Не удалось прочитать профиль. Используй формат Oxygen или поля из примера.'}
 return false
}
async function readGuideFile(input){
 const f=input.files[0]
 if(!f)return
 if(f.size>200000){$('guide-import-error').textContent='Файл больше 200 КБ.';return}
 try{$('guide-transfer').value=await f.text()}catch{$('guide-import-error').textContent='Файл не удалось прочитать.'}
}
function guideReferenceSelect(form){
 const {reference,copies}=guideValues(form)
 guideProfile.reference=guideRefs().some(x=>x.id===reference)?reference:''
 guideProfile.copies=MiniGuide.integer(copies,1,3)||1
 guideSave()
 return false
}
function guideReferenceFilter(form){
 const d=guideValues(form)
 guideCatalogFilter={q:d.q.trim().slice(0,90),role:d.role,limit:32}
 render()
 return false
}
function guideCatalogUse(i,part){
 const item=guideCatalogItems[i]
 if(!item||!MiniGuide.roles[item.role])return
 if(part==='offers'&&(MiniGuide.number(item.price)===null||item.unavailable))return
 guidePrefill={...item,part}
 guideEditor=part
 render()
 document.querySelector('.guide-edit-tabs')?.scrollIntoView({block:'start'})
}
function saveGuideComparison(form){
 const d=guideValues(form),by=new Map()
 for(const role of ['rod','reel'])for(let n=1;n<=3;n++){
  const name=d[role+n].trim()
  if(!name)continue
  const key=role+':'+MiniGuide.modelKey(name)
  if(!by.has(key))by.set(key,[role,name,null,null,false,0])
  by.get(key)[5]++
 }
 if(!by.size||!d.title.trim()){$('guide-editor-error').textContent='Укажи название и хотя бы одну снасть.';return false}
 const playerLevel=MiniGuide.integer(d.playerLevel,1,999),level=MiniGuide.integer(d.level,1,999)
 if((d.playerLevel.trim()&&playerLevel===null)||(d.level.trim()&&level===null)){
  $('guide-editor-error').textContent='Уровень вводится целым числом. Неизвестный оставь пустым.'
  return false
 }
 const id='local-'+Date.now()+'-'+guideProfile.comparisons.length
 guideProfile.comparisons.unshift({id,method:d.method,title:d.title,playerLevel,level,parts:[...by.values()]})
 guideProfile.reference=id
 guideSave()
 return false
}
function guideComparisonEditor(){
 const modes=Object.entries(MiniGuide.methods).map(([k,v])=>[k,v.label]),p=guideProfile
 return '<p>Перепиши комплект конкретного игрока. Его уровень и уровень доступа к снастям — разные поля. Повтори модель в двух строках, если видел две одинаковые снасти.</p>'+
  '<form class="guide-form" onsubmit="return saveGuideComparison(this)">'+guideSelect('Способ ловли','method',modes,p.method)+
  guideInput('Подпись комплекта','title','','maxlength="96" required')+guideInput('Уровень этого игрока','playerLevel','','inputmode="numeric"')+
  guideInput('Минимальный уровень снастей','level','','inputmode="numeric"')+
  [1,2,3].map(i=>guideInput('Удилище '+i,'rod'+i,'','maxlength="96"')+guideInput('Катушка '+i,'reel'+i,'','maxlength="96"')).join('')+
  guideSubmit('Сохранить для сравнения')+'<p id="guide-editor-error" class="guide-error" role="status"></p></form>'+
  p.comparisons.map((r,i)=>'<div class="item line"><b>'+e(r.title)+'</b>'+btn('Убрать','guideRemove("comparisons",'+i+')')+'</div>').join('')
}
function guideReferenceView(){
 const p=guideProfile,refs=guideRefs()
 if(!refs.length)return '<p>По этому способу пока нет проверенных примеров. Можно добавить свои модели и цены в «Покупках».</p>'
 const cards=refs.map(ref=>{
  const c=MiniGuide.compare(p,ref,guideCatalogItems),selected=p.reference===ref.id
  const lines=c.lines.map(x=>[e(x.name),x.owned+' / '+x.want,x.missing?'<b class="gold">'+x.missing+'</b>':'0',
   x.missing?x.unavailable?'Снято с продажи':x.cost===null?'Цена неизвестна':guideMoney(x.cost)+' · '+e(x.by):'—'])
  return '<details class="guide-ref" '+(selected?'open':'')+'><summary><strong>'+e(ref.title)+'</strong> · '+(ref.level===null?'требования неизвестны':'комплект от '+ref.level+' ур.')+
   (c.locked?' · выше твоего уровня':'')+(selected?' · цель':'')+'</summary><p>'+
   (ref.custom?'Твой пример'+(ref.playerLevel?' · уровень игрока '+ref.playerLevel:' · уровень игрока не указан')+'.':
    'RF4MAP, сборка №'+ref.source+' · опубликованный ориентир за один комплект: '+guideMoney(ref.total)+'. Это требования к комплекту, не уровень игрока.')+'</p>'+
   table(['Снасть','Есть / нужно','Докупить','На недостающее'],lines)+
   '<p>'+(c.unknown.length?'По известным ценам: '+guideMoney(c.subtotal)+'; полная сумма неизвестна.':
   'На недостающее: '+guideMoney(c.subtotal)+(c.need===null?'':' · сверх твоего баланса '+guideMoney(c.need)))+
   (c.copies>1?' · удилище и катушка посчитаны на '+c.copies+' комплекта, расходники на складе проверь отдельно.':'. Неуказанные расходники и поездки не посчитаны.')+'</p></details>'
 }).join('')
 return '<p>Сравниваем с опубликованными сборками для разных уровней, а не с вымышленным рейтингом «про». Наличие магазина и цену сверяй в игре.</p>'+
 '<form class="guide-form" onsubmit="return guideReferenceSelect(this)">'+guideSelect('Цель накопления','reference',[['','Моя цель из покупок'],...refs.map(x=>[x.id,x.title])],p.reference,false)+
 (p.method==='bottom'?guideSelect('Количество удочек','copies',[[1,'1 комплект'],[2,'2 комплекта'],[3,'3 комплекта']],p.copies):'')+guideSubmit('Сравнить')+'</form>'+cards
}
function guideCatalogView(){
 const {q,role,limit}=guideCatalogFilter
 const query=MiniGuide.key(q)
 const found=guideCatalogItems.map((r,i)=>({...r,i})).filter(x=>(!role||x.role===role)&&(!query||
   MiniGuide.key([x.name,x.kind,...(Array.isArray(x.aliases)?x.aliases:[])].join(' ')).includes(query)))
 const coverage=(GuideCatalog.coverage||[]).map(x=>'<small>'+e(x.label)+' · '+e(x.count)+' · '+e(x.note||'')+'</small>').join('')
 const result=found.slice(0,limit).map(x=>'<div class="item line"><div><b>'+e(x.name)+'</b><small>'+e(x.kind||MiniGuide.roles[x.role]||'Другое')+
   ' · '+(x.level==null?'Уровень не указан':'от '+e(x.level)+' ур.')+' · '+(x.unavailable?'Снято с продажи':guideMoney(MiniGuide.number(x.price)))+'</small></div>'+
   (MiniGuide.roles[x.role]?'<div class="cmds">'+btn('Есть у меня','guideCatalogUse('+x.i+','+JSON.stringify('gear')+')')+
    (x.price!=null&&!x.unavailable?btn('В покупки','guideCatalogUse('+x.i+','+JSON.stringify('offers')+')'):'')+'</div>':'')+'</div>').join('')
 return '<p>Открытый каталог, не полный ассортимент игры. '+(GuideCatalog.checked?'Снимок на '+e(GuideCatalog.checked)+'. ':'')+'Пропуск цены не означает бесплатный товар.</p>'+
  '<details><summary>Покрытие каталога</summary><div class="guide-kit">'+(coverage||'<small>Нет загруженных категорий.</small>')+'</div></details>'+
  '<form class="guide-form" onsubmit="return guideReferenceFilter(this)">'+guideInput('Поиск модели','q',q,'maxlength="90"')+
  guideSelect('Категория','role',[['','Все'],...Object.entries(MiniGuide.roles),['other','Остальное']],role,false)+guideSubmit('Найти')+'</form>'+
  '<small>Найдено '+found.length+'</small>'+(result||'<p>Нет моделей по этому фильтру.</p>')+
  (found.length>limit?btn('Показать ещё','guideCatalogFilter.limit+=32;render()'):'')
}
const guideMoney=n=>n===null?'не указано':num(Math.round(n*100)/100)+' серебра'
const guideInput=(label,name,value,extra='')=>'<label>'+e(label)+'<input name="'+e(name)+'" value="'+e(value??'')+'" '+extra+'></label>'
const guideSelect=(label,name,options,selected='',required=true)=>'<label>'+e(label)+'<select name="'+name+'"'+(required?' required':'')+'>'+options.map(([value,text])=>'<option value="'+e(value)+'" '+(value===selected?'selected':'')+'>'+e(text)+'</option>').join('')+'</select></label>'
const guideSubmit=label=>'<button type="submit" class="primary">'+e(label)+'</button>'
const guideValues=form=>Object.fromEntries(new FormData(form).entries())
function guideProfileLabel(){
 if(!$('guide-nick'))return
 $('guide-nick').textContent=guideProfile.nick||'Мой профиль'
 $('guide-level').textContent=guideProfile.level?'Уровень '+guideProfile.level+' · мини-гайд':'Локальный мини-гайд'
}
function guideSave(){
 guideProfile=MiniGuide.normalize(guideProfile)
 save('miniGuide',guideProfile)
 guideProfileLabel()
 render()
}
function saveGuideIdentity(form){
 const v=guideValues(form)
 const level=MiniGuide.integer(v.level,1,999),silver=MiniGuide.number(v.silver)
 if(level===null||silver===null){$('guide-identity-error').textContent='Укажи уровень целым числом и сумму серебра, даже если на балансе ноль.';return false}
 Object.assign(guideProfile,{nick:v.nick,level,silver,method:v.method})
 guideSave()
 return false
}
function editGuide(part){
 guidePrefill=null
 guideEditor=guideEditor===part?'':part
 render()
}
function guideAdd(form,part){
 const v=guideValues(form), value=(key)=>MiniGuide.number(v[key]),integer=(key,a,b)=>MiniGuide.integer(v[key],a,b)
 const name=v.name?.trim()
 const method=v.method
 let msg=''
 if(!name||!Object.hasOwn(MiniGuide.methods,method))msg='Укажи название и способ ловли.'
 else if(part==='gear'){
  const qty=integer('qty',1,99)
  if(qty===null||!MiniGuide.roles[v.role])msg='Укажи тип снасти и количество от 1 до 99.'
  else guideProfile.gear.unshift({name,method,role:v.role,qty})
 }else if(part==='offers'){
  const price=value('price'),level=integer('level',1,999)
  if(price===null||!MiniGuide.roles[v.role]||(v.level.trim()&&level===null))msg='Укажи цену из магазина. Если уровень неизвестен, оставь поле пустым.'
  else{
   const item={name,method,role:v.role,price,level,t:Math.floor(now()),catalog:guidePrefill?.part==='offers'&&v.price===String(guidePrefill.price)}
   const sku=MiniGuide.sku(item)
   guideProfile.offers=guideProfile.offers.filter(x=>MiniGuide.sku(x)!==sku)
   guideProfile.offers.unshift(item)
  }
 }else if(part==='waters'){
  const cost=value('cost')
  if(v.cost.trim()&&cost===null)msg='Введи расходы за час или оставь пустым.'
  else{
   guideProfile.waters=guideProfile.waters.filter(w=>w.method!==method||MiniGuide.key(w.name)!==MiniGuide.key(name))
   guideProfile.waters.unshift({name,method,cost})
  }
 }else if(part==='sessions'){
  const minutes=integer('minutes',20,360),gross=value('gross'),cost=value('cost')
  if(minutes===null||gross===null||cost===null)msg='Нужны 20–360 минут, вся выручка и расходы за сессию. Если расходов не было, введи 0.'
  else guideProfile.sessions.unshift({name,method,minutes,gross,cost,t:Math.floor(now())})
 }
 if(msg){$('guide-editor-error').textContent=msg;return false}
 guidePrefill=null
 guideSave()
 return false
}
function guideRemove(part,i){
 if(!['gear','offers','waters','sessions','comparisons'].includes(part)||!Number.isInteger(i)||i<0||i>=guideProfile[part].length)return
 guideProfile[part].splice(i,1)
 guideSave()
}
function guideTarget(sku){
 guideProfile.reference=''
 guideProfile.target=sku
 guideSave()
}
function guideGoWater(name){
 nav(1);lake=name;hours=168;view='farm';redraw()
}
function guideEditorView(){
 const active=guideEditor,p=guideProfile,modes=Object.entries(MiniGuide.methods).map(([k,v])=>[k,v.label])
 const menu=[['gear','Мои снасти'],['offers','Покупки'],['waters','Доступные водоёмы'],['sessions','Мои сессии'],['skills','Навыки'],['transfer','Импорт профиля'],['catalog','Каталог'],['comparisons','Сборка знакомого']]
 const tabs='<div class="guide-edit-tabs">'+menu.map(([key,title])=>btn(title+(Array.isArray(p[key])?' · '+p[key].length:''),call('editGuide',key),active===key?'primary':'')).join('')+'</div>'
 if(!menu.some(x=>x[0]===active))return tabs
 if(active==='catalog')return tabs+guideCatalogView()
 if(active==='comparisons')return tabs+guideComparisonEditor()
 if(active==='skills')return tabs+'<p>Введи проценты из окна навыков РР4. Они помогают выбрать направление; доступ к оснастке сверяй по умению в игре.</p>'+
  '<form class="guide-form" onsubmit="return saveGuideSkills(this)">'+Object.entries(MiniGuide.skills).map(([k,v])=>guideInput(v+' %',k,p.skills[k],'inputmode="decimal" placeholder="Не введено"')).join('')+
  guideSubmit('Сохранить навыки')+'<p id="guide-skill-error" class="guide-error" role="status"></p></form>'
 if(active==='transfer')return tabs+'<p>Импорт локального JSON Oxygen. Сначала загрузи файл или вставь текст, затем явно нажми «Применить». Текущие поля, которых нет в файле, сохранятся. Из клиента РР4 ничего не читается.</p>'+
  '<form onsubmit="return importGuide(this)"><input type="file" accept=".json,application/json" onchange="readGuideFile(this)">'+
  '<textarea id="guide-transfer" name="transfer" maxlength="200000" placeholder="'+e('{"nick":"Рыбак","level":20,"silver":3500,"skills":{"spin":65},"gear":[]}')+'"></textarea>'+
  guideSubmit('Применить указанные поля')+' '+btn('Показать мой JSON',"$('guide-transfer').value=JSON.stringify(guideProfile,null,2);$('guide-transfer').select()")+
  '<p id="guide-import-error" class="guide-error" role="status"></p></form>'
 const pre=guidePrefill?.part===active?guidePrefill:{}
 const roles=Object.entries(MiniGuide.roles), isWater=active==='waters'||active==='sessions'
 const waters=unique([...lakes,...p.waters.map(x=>x.name),...p.sessions.map(x=>x.name)]).sort((a,b)=>a.localeCompare(b,'ru'))
 const itemName=isWater?guideInput('Водоём','name','','required maxlength="96" list="guide-waterlist"')+
  '<datalist id="guide-waterlist">'+waters.map(s=>'<option value="'+e(s)+'"></option>').join('')+'</datalist>':
  guideInput('Название модели или комплекта','name',pre.name,'required maxlength="96"')
 let controls=guideSelect('Способ ловли','method',modes,p.method)+itemName
 if(active==='gear')controls+=guideSelect('Компонент','role',roles,pre.role)+guideInput('Количество','qty','1','inputmode="numeric" required')
 if(active==='offers')controls+=guideSelect('Компонент','role',roles,pre.role)+guideInput('Цена или ориентир, серебро','price',pre.price,'inputmode="decimal" required')+
   guideInput('Минимальный уровень','level',pre.level,'inputmode="numeric" placeholder="Если известен"')
 if(active==='waters')controls+=guideInput('Свои расходы за час','cost','','inputmode="decimal" placeholder="0 или не знаю"')
 if(active==='sessions')controls+=guideInput('Минут в реальном времени','minutes','','inputmode="numeric" required')+
   guideInput('Вся выручка','gross','','inputmode="decimal" required')+guideInput('Расходы за сессию','cost','','inputmode="decimal" required')
 const help={
  gear:'Укажи только снасть, которую реально можно поставить для выбранного способа. Поводок с крючком можно записать одним комплектом.',
  offers:'Перепиши цену и требования из игрового магазина. Кнопка «Добавить» здесь сохраняет цель, а не покупает.',
  waters:'Добавь только водоёмы, куда у тебя сейчас есть доступ. Расходы за час нужны, чтобы пересчитать чужую выручку в твою оценку прибыли.',
  sessions:'Записывай свои выходы даже с нулевой выручкой. Для оценки нужны хотя бы три сессии на одном водоёме с одним способом ловли.'
 }
 const lines=p[active].map((x,i)=>{
  const mode=MiniGuide.methods[x.method].label
  const text=active==='gear'?MiniGuide.roles[x.role]+' × '+x.qty+' · '+mode:
    active==='offers'?guideMoney(x.price)+' · '+(x.level===null?'Уровень неизвестен':'С уровня '+x.level)+' · '+mode:
    active==='waters'?'Расходы в час: '+guideMoney(x.cost)+' · '+mode:
    x.minutes+' мин · '+guideMoney(x.gross-x.cost)+' чистыми · '+mode
  return '<div class="item line"><div><b>'+e(x.name)+'</b><small>'+e(text)+'</small></div>'+
   btn('Убрать','guideRemove('+JSON.stringify(active)+','+i+')')+'</div>'
 }).join('')
 return tabs+'<p>'+help[active]+'</p><form class="guide-form" onsubmit="return guideAdd(this,\''+active+'\')">'+controls+
  guideSubmit('Добавить')+'<p id="guide-editor-error" class="guide-error" role="status"></p></form>'+lines
}
function guideShopping(kit,p){
 const rows=kit.offers.map(x=>{
  const status=x.owned?'Уже есть':x.locked===null?'Уточни уровень':x.locked?'Доступ с уровня '+x.level:x.need===null?'Введи баланс':
   x.need>0?'Не хватает '+guideMoney(x.need):'По бюджету доступно'
  const role=(x.required?'Не хватает: ':'Возможный апгрейд: ')+MiniGuide.roles[x.role]
  return '<div class="item line"><div><b>'+e(x.name)+'</b><small>'+e(role)+' · '+guideMoney(x.price)+' · '+e(status)+'</small>'+
   (now()-x.t>14*86400?'<small>Цена записана давно. Сверь цену в игре.</small>':'')+'</div>'+
   (!x.owned?btn(x===kit.selected?'Цель выбрана':'Сделать целью',call('guideTarget',MiniGuide.sku(x)),x===kit.selected?'primary':''):'')+'</div>'
 }).join('')
 const selected=kit.selected
 const advisory=kit.basket.length?'<p>Сначала закрыть: '+kit.basket.map(x=>e(x.name)).join(' → ')+'.'+
  (kit.basketTotal!==null?' Вместе '+guideMoney(kit.basketTotal)+'.':' Цены известны не для всех недостающих частей.')+'</p>':
  '<p>'+(kit.missing.length?'Добавь цены подходящих моделей. Oxygen не подставляет выдуманные цены.':'Все типы снастей для этого способа отмечены. Не нужно менять их только потому, что есть более дорогая модель.')+'</p>'
 const target=selected?'<div class="guide-target"><strong>'+e(selected.name)+'</strong><span>'+
  (selected.need===null?'Укажи баланс':selected.need?'Не хватает '+guideMoney(selected.need):'Серебра хватает')+
  (selected.locked===true?' · пока закрыто, нужен '+selected.level+' уровень':selected.locked===null?' · доступ не проверен':'')+'</span></div>':''
 return advisory+target+rows
}
function guideFarms(kit,p){
 const snapshot=typeof farmResults==='function'?farmResults(recent(D.rows,168)).rated.map(x=>x.r):[]
 const ref=guideRefs().find(x=>x.id===p.reference)
 const remaining=ref?MiniGuide.compare(p,ref,guideCatalogItems).need:kit.selected?.need??null
 const ready=Object.keys(MiniGuide.methods).filter(method=>!MiniGuide.equipment({...p,method}).missing.length)
 if(!ready.length)return '<p>Отметь хотя бы один полный комплект. Гайд может предложить копить на новую снасть другим способом, для которого всё уже есть.</p>'
 const rows=ready.flatMap(method=>MiniGuide.waters({...p,method},{time:now(),publicRows:snapshot,asof:D.asof,remaining}))
  .sort((a,b)=>(b.estimate?.usual??-Infinity)-(a.estimate?.usual??-Infinity)||a.name.localeCompare(b.name,'ru'))
 if(!rows.length)return '<p>Отметь доступные водоёмы для своих готовых комплектов. Публичный расчёт чистой прибыли требует ещё и твоих расходов за час.</p>'
 return rows.map(w=>{
  const est=w.estimate,eta=w.eta
  return '<div class="item line"><div><b>'+e(w.name)+' · '+e(MiniGuide.methods[w.method].label)+'</b><small>'+
   (est?e(w.source)+' · '+est.n+' выезда · обычно '+guideMoney(est.usual)+' чистыми / ч':
    'Мало сопоставимых данных: своих '+w.personal+', публичных '+w.community+(w.cost===null?' · расходы не указаны':''))+'</small>'+
   (eta?'<strong>'+e(eta.slow===null?'От '+num(eta.fast)+' ч; верхняя граница неизвестна':
    num(eta.fast)+'–'+num(eta.slow)+' ч до цели')+'</strong>':'')+
   (est&&est.usual<=0?'<small>По этим сессиям прибыль неустойчива или отрицательна. Срок не рассчитывается.</small>':'')+
   '</div>'+btn('Отчёты',call('guideGoWater',w.name),'link')+'</div>'
 }).join('')+'<p>Оценка не обещает клёв: берём среднюю часть разброса между сессиями. Свои и публичные выезды не смешиваем.</p>'
}
function miniGuideScreen(){
 const p=guideProfile,kit=MiniGuide.equipment(p)
 const modes=Object.entries(MiniGuide.methods).map(([k,v])=>[k,v.label])
 const trained=Object.entries(p.skills).filter(([k])=>['float','spin','bottom','sea'].includes(k)).sort((a,b)=>b[1]-a[1])[0]
 const profile='<form class="guide-form" onsubmit="return saveGuideIdentity(this)">'+guideInput('Ник','nick',p.nick,'maxlength="40"')+
  guideInput('Уровень','level',p.level,'inputmode="numeric" required')+guideInput('Серебро сейчас','silver',p.silver,'inputmode="decimal" required')+
  guideSelect('Что собираем','method',modes,p.method)+guideSubmit('Пересчитать')+
  '<p id="guide-identity-error" class="guide-error" role="status"></p></form><small>Профиль хранится на этом ПК. Логин и пароль от игры не нужны.</small>'+(Object.keys(p.skills).length?'<div class="guide-kit">'+Object.entries(p.skills).map(([k,v])=>'<small>'+e(MiniGuide.skills[k])+' · '+num(v)+'%</small>').join('')+'</div>':'')
 return '<div class="guide-grid">'+box('Мой профиль',profile)+
  box('Чего не хватает', '<p>'+e(MiniGuide.methods[p.method].why)+'</p>'+(trained?'<small>По введённым навыкам сильнее всего сейчас: '+e(MiniGuide.skills[trained[0]])+' · '+num(trained[1])+'%.</small>':'')+'<div class="guide-kit">'+
    Object.entries(MiniGuide.roles).map(([k,v])=>{
     const list=kit.have.filter(x=>x.role===k)
     return '<span class="'+(list.length?'up':'gold')+'">'+e(v)+': '+e(list.length?list.map(x=>x.name+(x.qty>1?' ×'+x.qty:'')).join(', '):'не отмечено')+'</span>'
    }).join('')+'</div><small>Совместимость отмечаешь при добавлении. Сверяй крепление катушки, тест и прочность в самой игре.</small>')+
  box('Что купить',guideShopping(kit,p))+box('Где и сколько копить',guideFarms(kit,p))+'</div>'+box('Сборки для сравнения',guideReferenceView())+
  box('Мои данные',guideEditorView())
}
