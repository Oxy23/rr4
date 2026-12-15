let guideProfile=MiniGuide.normalize(read('miniGuide',{}))
let guideEditor='',guideAdvanced=false,guideManual=false,guideIdentityDraft=null
let guideGearQuery='',guideGearLimit=12
let guideGearFacets={role:'',kind:'',size:''}
const guideFoldState={}
let guidePrefill=null,guideCatalogFilter={q:'',role:'',kind:'',size:'',limit:32}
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
  guideIdentityDraft=null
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
 guideCatalogFilter.q=guideValues(form).q.trim().slice(0,90)
 guideCatalogFilter.limit=32
 render()
 return false
}
function guideCatalogFacet(field,control){
 const draft=control.form?.elements.q?.value
 if(typeof draft==='string')guideCatalogFilter.q=draft.trim().slice(0,90)
 guideCatalogFilter=changeGuideFacets(guideCatalogFilter,field,control.value)
 guideCatalogFilter.limit=32
 render()
 $(control.id)?.focus({preventScroll:true})
}
function guideCatalogUse(i,part){
 const item=guideCatalogItems[i]
 if(!item||!MiniGuide.roles[item.role])return
 if(part==='offers'&&(MiniGuide.number(item.price)===null||item.unavailable))return
 if(part==='gear'){guideQuickAdd(i);$('guide-gear-search')?.scrollIntoView({block:'center'});return}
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
   '<p>'+(c.unknown.length?'По известным ценам: '+guideMoney(c.subtotal)+'; полная сумма неизвестна':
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
 const found=guideCatalogItems.map((r,i)=>({...r,i})).filter(x=>guideMatchesFacets(x,guideCatalogFilter)&&(!query||
   MiniGuide.key([x.name,x.kind,guideReelSize(x),...(Array.isArray(x.aliases)?x.aliases:[])].join(' ')).includes(query)))
 const coverage=(GuideCatalog.coverage||[]).map(x=>'<small>'+e(x.label)+' · '+e(x.count)+' · '+e(x.note||'')+'</small>').join('')
 const result=found.slice(0,limit).map(x=>'<div class="item line"><div><b>'+e(x.name)+'</b><small>'+e(guideGearDetail(x))+
   ' · '+(x.level==null?'Уровень не указан':'от '+e(x.level)+' ур.')+' · '+(x.unavailable?'Снято с продажи':guideMoney(MiniGuide.number(x.price)))+'</small></div>'+
   (MiniGuide.roles[x.role]?'<div class="cmds">'+btn('Есть у меня','guideCatalogUse('+x.i+','+JSON.stringify('gear')+')')+
    (x.price!=null&&!x.unavailable?btn('В покупки','guideCatalogUse('+x.i+','+JSON.stringify('offers')+')'):'')+'</div>':'')+'</div>').join('')
 return '<p>Открытый каталог, не полный ассортимент игры. '+(GuideCatalog.checked?'Снимок на '+e(GuideCatalog.checked)+'. ':'')+'Пропуск цены не означает бесплатный товар.</p>'+
  '<details><summary>Покрытие каталога</summary><div class="guide-kit">'+(coverage||'<small>Нет загруженных категорий.</small>')+'</div></details>'+
  '<form class="guide-form guide-catalog-filters" onsubmit="return guideReferenceFilter(this)">'+guideInput('Поиск модели','q',q,'maxlength="90"')+
  guideFacetSelect('Тип снасти','catalog','role',[['','Все типы'],...guideRoleLabels.slice(1),['other','Остальное']],role)+
  guideSubtypeSelects(guideCatalogFilter,'catalog')+guideSubmit('Найти')+'</form>'+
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
 if((v.level.trim()&&level===null)||(v.silver.trim()&&silver===null)){
  $('guide-identity-error').textContent='Уровень должен быть целым числом, серебро — числом не меньше нуля.'
  return false
 }
 Object.assign(guideProfile,{nick:v.nick,level,silver})
 guideIdentityDraft=null
 save('miniGuide',guideProfile=MiniGuide.normalize(guideProfile))
 guideProfileLabel()
 guideRefreshAdvice()
 $('guide-identity-error').textContent='Сохранено'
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
  else{
   guideWriteGear({name,method,role:v.role},qty,true,'guide-manual-error')
   if(!$('guide-manual-error').textContent){form.elements.name.value='';form.elements.qty.value='1';form.elements.name.focus()}
   return false
  }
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
 if(msg){$(part==='gear'?'guide-manual-error':'guide-editor-error').textContent=msg;return false}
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
 const menu=[['offers','Покупки'],['waters','Доступные водоёмы'],['sessions','Мои сессии'],['skills','Навыки'],['transfer','Импорт профиля'],['catalog','Каталог'],['comparisons','Сборка знакомого']]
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
 if(active==='offers')controls+=guideSelect('Компонент','role',roles,pre.role)+guideInput('Цена или ориентир, серебро','price',pre.price,'inputmode="decimal" required')+
   guideInput('Минимальный уровень','level',pre.level,'inputmode="numeric" placeholder="Если известен"')
 if(active==='waters')controls+=guideInput('Свои расходы за час','cost','','inputmode="decimal" placeholder="0 или не знаю"')
 if(active==='sessions')controls+=guideInput('Минут в реальном времени','minutes','','inputmode="numeric" required')+
   guideInput('Вся выручка','gross','','inputmode="decimal" required')+guideInput('Расходы за сессию','cost','','inputmode="decimal" required')
 const help={
  offers:'Перепиши цену и требования из игрового магазина. Кнопка «Добавить» здесь сохраняет цель, а не покупает.',
  waters:'Добавь только водоёмы, куда у тебя сейчас есть доступ. Расходы за час нужны, чтобы пересчитать чужую выручку в твою оценку прибыли.',
  sessions:'Записывай свои выходы даже с нулевой выручкой. Для оценки нужны хотя бы три сессии на одном водоёме с одним способом ловли.'
 }
 const lines=p[active].map((x,i)=>{
  const mode=MiniGuide.methods[x.method].label
  const text=active==='offers'?guideMoney(x.price)+' · '+(x.level===null?'Уровень неизвестен':'С уровня '+x.level)+' · '+mode:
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
// Use the source's explicit subtype and reel size, not digits in model names.
const guideRoleLabels=[['','Все типы'],['rod','Удилища'],['reel','Катушки'],['line','Лески и шнуры'],['end','Крючки и поводки'],['rig','Оснастки и наживки']]
const guideKindSort=new Intl.Collator('ru',{numeric:true})
const guideBottomRods=new Set(['Фидер','Пикер','Карповое'])
const guideReelSize=item=>item.role==='reel'&&typeof item.size==='string'&&item.size?item.size:''
function guideMatchKind(item,kind){
 return !kind||(kind==='@bottom'&&item.role==='rod'?guideBottomRods.has(item.kind):item.kind===kind)
}
function guideMatchesFacets(item,{role='',kind='',size=''}){
 return (!role||item.role===role)&&guideMatchKind(item,kind)&&
  (!size||(item.role==='reel'&&(guideReelSize(item)||'@unknown')===size))
}
function changeGuideFacets(state,field,value){
 if(field==='role')return {...state,role:value,kind:'',size:''}
 if(field==='kind')return {...state,kind:value,size:''}
 if(field==='size')return {...state,size:value}
 return state
}
function guideGearDetail(item){
 const kind=item.kind||MiniGuide.roles[item.role]||'Другое'
 return item.role==='reel'?kind+' · '+(guideReelSize(item)?'размер '+guideReelSize(item):'размер не указан'):kind
}
function guideFacetSelect(label,where,field,options,selected){
 const fn=where==='catalog'?'guideCatalogFacet':'guideQuickFacet'
 return '<label>'+e(label)+'<select id="guide-'+where+'-'+field+'" onchange="'+e(fn+'('+JSON.stringify(field)+',this)')+'">'+
  options.map(([value,name])=>'<option value="'+e(value)+'" '+(value===selected?'selected':'')+'>'+e(name)+'</option>').join('')+'</select></label>'
}
function guideSubtypeSelects({role,kind,size},where){
 if(!role)return ''
 const rows=guideCatalogItems.filter(x=>x.role===role)
 const kinds=[...new Set(rows.map(x=>x.kind).filter(Boolean))].sort(guideKindSort.compare)
 const all=[['','Все подтипы']]
 if(role==='rod'&&kinds.some(k=>guideBottomRods.has(k)))all.push(['@bottom','Донные (фидеры, пикеры, карповые)'])
 const label=role==='rod'?'Тип удилища':role==='reel'?'Тип катушки':'Подтип снасти'
 const kindsHTML=kinds.length>1?guideFacetSelect(label,where,'kind',[...all,...kinds.map(k=>[k,k])],kind):''
 if(role!=='reel')return kindsHTML
 const matching=rows.filter(x=>guideMatchKind(x,kind))
 const sizes=[...new Set(matching.map(guideReelSize).filter(Boolean))].sort(guideKindSort.compare)
 const options=[['','Все размеры'],...sizes.map(v=>[v,v])]
 if(matching.some(x=>!guideReelSize(x)))options.push(['@unknown','Не указан'])
 return kindsHTML+(options.length>1?guideFacetSelect('Размер катушки',where,'size',options,size):'')
}
// Keep search and quantity editing in place without rebuilding the profile form.
const guideGearIndex=guideCatalogItems.map((item,i)=>({
 item,i,search:MiniGuide.key([item.name,item.kind,guideReelSize(item),...(Array.isArray(item.aliases)?item.aliases:[])].join(' ')),
 name:MiniGuide.key(item.name),model:MiniGuide.modelKey(item.name)
})).filter(x=>Object.hasOwn(MiniGuide.roles,x.item.role))
function guideGearResults(){
 const tokens=guideGearQuery.trim().split(/\s+/).map(MiniGuide.key).filter(Boolean)
 if(!tokens.length&&!guideGearFacets.role)return []
 const exact=MiniGuide.key(guideGearQuery)
 return guideGearIndex.filter(x=>guideMatchesFacets(x.item,guideGearFacets)&&tokens.every(t=>x.search.includes(t)))
  .sort((a,b)=>(b.name===exact||b.model===exact)-(a.name===exact||a.model===exact))
}
function guideSearchInput(value){
 guideGearQuery=value
 guideGearLimit=12
 guideRefreshGear(false)
}
function guideQuickFacet(field,control){
 guideGearFacets=changeGuideFacets(guideGearFacets,field,control.value)
 guideGearLimit=12
 if(field!=='size'){
  $('guide-quick-subtypes').innerHTML=guideSubtypeSelects(guideGearFacets,'quick')
  if(field==='kind')$(control.id)?.focus({preventScroll:true})
 }
 guideRefreshGear(false)
}
function guideSearchEnter(event){
 if(event.key!=='Enter'||event.isComposing)return
 event.preventDefault()
 const rows=guideGearResults(), q=MiniGuide.key(guideGearQuery)
 const exact=q?rows.filter(x=>x.name===q||x.model===q):[]
 if(rows.length===1||exact.length===1)guideQuickAdd((exact[0]??rows[0]).i)
}
function guideGearMatchesHTML(){
 const rows=guideGearResults()
 if(!rows.length)return (guideGearQuery.trim()||guideGearFacets.role)?'<p class="guide-muted">Ничего не найдено. Проверь название или добавь снасть вручную ниже.</p>':''
 const owned=new Map(guideProfile.gear.map(x=>[MiniGuide.sku(x),x.qty]))
 return '<div class="guide-results">'+rows.slice(0,guideGearLimit).map(({item,i})=>{
  const count=owned.get(MiniGuide.sku({...item,method:guideProfile.method}))||0
  return '<div class="guide-gear-row"><div><strong>'+e(item.name)+'</strong><small>'+
   e(guideGearDetail(item))+(count?' · в списке: '+count:'')+'</small></div>'+
   '<button type="button" class="guide-add" onclick="guideQuickAdd('+i+')" aria-label="'+e('Добавить '+item.name)+'">+ Добавить</button></div>'
 }).join('')+'</div><small class="guide-muted">Показано '+Math.min(rows.length,guideGearLimit)+' из '+rows.length+'</small>'+
 (rows.length>guideGearLimit?btn('Ещё модели','guideGearLimit+=12;guideRefreshGear(false);document.querySelectorAll(".guide-add")[guideGearLimit-12]?.focus()'):'')
}
function guideGearOwnedHTML(){
 const gear=guideProfile.gear.map((item,i)=>({item,i})).filter(({item})=>item.method===guideProfile.method)
 const count=gear.reduce((n,{item})=>n+item.qty,0)
 return '<h3>В списке <span>'+gear.length+' моделей · '+count+' шт.</span></h3>'+
 (!gear.length?'<p class="guide-muted">Список пока пуст. Найди модель выше и нажми «Добавить».</p>':
 '<div class="guide-owned-list">'+gear.map(({item,i})=>
  '<div class="guide-gear-row"><div><strong>'+e(item.name)+'</strong><small>'+e(MiniGuide.roles[item.role])+'</small></div>'+
  '<div class="guide-qty">'+
   '<button type="button" aria-label="'+e('Уменьшить количество: '+item.name)+'" id="guide-less-'+i+'" onclick="guideAdjustGear('+i+',-1,this.id)" '+(item.qty===1?'disabled':'')+'>−</button>'+
   '<input type="number" min="1" max="99" step="1" inputmode="numeric" id="guide-qty-'+i+'" aria-label="'+e('Количество: '+item.name)+
   '" value="'+item.qty+'" onchange="guideSetGear('+i+',this)" onkeydown="if(event.key===&quot;Enter&quot;){event.preventDefault();this.blur()}">'+
   '<button type="button" aria-label="'+e('Увеличить количество: '+item.name)+'" id="guide-more-'+i+'" onclick="guideAdjustGear('+i+',1,this.id)" '+(item.qty===99?'disabled':'')+'>+</button>'+
   '<button type="button" class="guide-remove" title="Убрать из списка" aria-label="'+e('Убрать '+item.name)+'" onclick="guideDeleteGear('+i+')">×</button></div></div>'
 ).join('')+'</div>')
}
function guideRefreshGear(includeOwned=true){
 if($('guide-gear-matches'))$('guide-gear-matches').innerHTML=guideGearMatchesHTML()
 if(includeOwned&&$('guide-gear-owned'))$('guide-gear-owned').innerHTML=guideGearOwnedHTML()
}
function guideRefreshAdvice(){
 const advice=$('guide-advice')
 if(advice){for(const node of advice.querySelectorAll('details[data-guide-fold]'))guideFoldState[node.dataset.guideFold]=node.open
  advice.innerHTML=guideAdviceHTML()}
}
function guideGearStatus(message){
 const el=$('guide-gear-status')
 if(el)el.textContent=message
}
function guideWriteGear(item,value,add,errorId){
 const existing=guideProfile.gear.find(x=>MiniGuide.sku(x)===MiniGuide.sku(item))
 const limit=(message)=>{
  const error=errorId&&$(errorId)
  if(error)error.textContent=message
  else guideGearStatus(message)
  return false
 }
 if(!existing&&guideProfile.gear.length>=120)return limit('В профиле уже 120 позиций. Убери ненужную, чтобы добавить новую.')
 const qty=(add?existing?.qty||0:0)+value
 if(!MiniGuide.integer(qty,1,99))return limit('Для одной модели можно указать от 1 до 99 штук.')
 if(existing)existing.qty=qty
 else guideProfile.gear.unshift({...item,qty})
 guideProfile=MiniGuide.normalize(guideProfile)
 save('miniGuide',guideProfile)
 guideRefreshGear()
 guideRefreshAdvice()
 if(errorId&&$(errorId))$(errorId).textContent=''
 guideGearStatus(item.name+' · '+qty+' шт. сохранено')
 return false
}
function guideQuickAdd(i){
 const item=guideCatalogItems[i]
 if(!item||!Object.hasOwn(MiniGuide.roles,item.role))return
 guideWriteGear({name:item.name,role:item.role,method:guideProfile.method},1,true)
 const q=$('guide-gear-search')
 if(q){q.focus({preventScroll:true});q.select()}
}
function guideSetGear(i,input){
 const item=guideProfile.gear[i],qty=MiniGuide.integer(input.value,1,99)
 if(!item)return
 if(qty===null){input.value=item.qty;guideGearStatus('Укажи целое количество от 1 до 99.');return}
 if(qty!==item.qty){
  // Typing the quantity must not remove the next button before its click fires.
  item.qty=qty
  save('miniGuide',guideProfile)
  const less=$('guide-less-'+i),more=$('guide-more-'+i)
  if(less)less.disabled=qty===1
  if(more)more.disabled=qty===99
  const label=document.querySelector('#guide-gear-owned h3 span')
  const rows=guideProfile.gear.filter(x=>x.method===guideProfile.method)
  if(label)label.textContent=rows.length+' моделей · '+rows.reduce((n,x)=>n+x.qty,0)+' шт.'
  guideRefreshGear(false)
  guideRefreshAdvice()
  guideGearStatus(item.name+' · '+qty+' шт. сохранено')
 }
 input.value=qty
}
function guideAdjustGear(i,delta,focusId){
 const item=guideProfile.gear[i]
 if(!item)return
 guideWriteGear(item,item.qty+delta,false)
 const target=$(focusId)
 if(target&&!target.disabled)target.focus({preventScroll:true})
 else $('guide-qty-'+i)?.focus({preventScroll:true})
}
function guideDeleteGear(i){
 const item=guideProfile.gear[i]
 if(!item||item.method!==guideProfile.method)return
 guideProfile.gear.splice(i,1)
 save('miniGuide',guideProfile)
 guideRefreshGear()
 guideRefreshAdvice()
 guideGearStatus(item.name+' убрано из списка')
 $('guide-gear-search')?.focus({preventScroll:true})
}
function guideChangeMethod(method){
 if(!Object.hasOwn(MiniGuide.methods,method))return
 guideProfile.method=method
 save('miniGuide',guideProfile)
 guideRefreshGear()
 guideRefreshAdvice()
 guideGearStatus('')
 const form=document.querySelector('.guide-manual-form')
 if(form)form.elements.method.value=method
}
function guideEditIdentity(form){
 guideIdentityDraft=guideValues(form)
 $('guide-identity-error').textContent=''
}
function guideManualForm(){
 const roles=Object.entries(MiniGuide.roles)
 return '<form class="guide-form guide-manual-form" onsubmit="return guideAdd(this,\'gear\')">'+
 '<input type="hidden" name="method" value="'+e(guideProfile.method)+'">'+
 guideInput('Название снасти','name','','required maxlength="96"')+
 guideSelect('Тип','role',roles)+
 guideInput('Сколько','qty','1','inputmode="numeric" required')+guideSubmit('Добавить вручную')+
 '<p id="guide-manual-error" class="guide-error" role="status"></p></form>'
}
function guideGearView(){
 const modes=Object.entries(MiniGuide.methods).map(([k,v])=>[k,v.label])
 return '<div class="guide-pickers"><label>Способ ловли<select id="guide-method" onchange="guideChangeMethod(this.value)">'+
 modes.map(([value,label])=>'<option value="'+e(value)+'" '+(guideProfile.method===value?'selected':'')+'>'+e(label)+'</option>').join('')+'</select></label>'+
 '<label class="guide-search-label">Найти снасть<input type="search" id="guide-gear-search" value="'+e(guideGearQuery)+'" maxlength="90" autocomplete="off" placeholder="Например, Fortuna FD420" oninput="guideSearchInput(this.value)" onkeydown="guideSearchEnter(event)"></label>'+
 guideFacetSelect('Тип снасти','quick','role',guideRoleLabels,guideGearFacets.role)+
 '<div id="guide-quick-subtypes">'+guideSubtypeSelects(guideGearFacets,'quick')+'</div></div>'+
 '<div id="guide-gear-matches">'+guideGearMatchesHTML()+'</div><p id="guide-gear-status" class="guide-muted" role="status"></p>'+
 '<details class="guide-manual" '+(guideManual?'open':'')+' ontoggle="guideManual=this.open"><summary>Нет в каталоге? Добавить вручную</summary>'+guideManualForm()+'</details>'+
 '<div id="guide-gear-owned">'+guideGearOwnedHTML()+'</div>'
}
function guideFoldBody(id){
 const p=guideProfile
 if(id==='reference')return guideReferenceView()
 if(id==='shopping')return guideShopping(MiniGuide.equipment(p),p)
 return guideFarms(MiniGuide.equipment(p),p)
}
function guideFoldToggle(node){
 if(!node.isConnected)return
 const id=node.dataset.guideFold
 guideFoldState[id]=node.open
 const body=node.lastElementChild
 if(node.open&&!body.hasChildNodes())body.innerHTML=guideFoldBody(id)
}
function guideFold(id,label){
 return '<details class="guide-fold" data-guide-fold="'+id+'" '+(guideFoldState[id]?'open':'')+
  ' ontoggle="guideFoldToggle(this)"><summary>'+e(label)+'</summary><div>'+(guideFoldState[id]?guideFoldBody(id):'')+'</div></details>'
}
function guideAdviceHTML(){
 const p=guideProfile,kit=MiniGuide.equipment(p)
 return '<p>'+(kit.missing.length?'В списке не отмечено: '+e(kit.missing.map(k=>MiniGuide.roles[k]).join(', '))+'.':
  'Для этого способа все основные типы снастей отмечены.')+'</p>'+
 guideFold('reference','Сравнить с готовой сборкой')+
 guideFold('shopping','Что купить')+
 guideFold('farms','Где и сколько копить')
}
function miniGuideScreen(){
 const p=guideIdentityDraft||guideProfile
 const profile='<form class="guide-form guide-identity" oninput="guideEditIdentity(this)" onsubmit="return saveGuideIdentity(this)">'+
  guideInput('Ник','nick',p.nick,'maxlength="40" placeholder="Как тебя называть"')+
  guideInput('Уровень','level',p.level,'inputmode="numeric" placeholder="Не указан"')+
  guideInput('Серебро сейчас','silver',p.silver,'inputmode="decimal" placeholder="Не указано"')+guideSubmit('Сохранить')+
  '<p id="guide-identity-error" class="guide-error" role="status"></p></form>'
 return '<div class="guide-profile-page">'+box('Мой профиль',profile)+
  '<div class="guide-dashboard">'+box('Мои снасти',guideGearView())+
  '<div class="guide-secondary">'+box('Подсказки по снастям','<div id="guide-advice">'+guideAdviceHTML()+'</div>')+
  '<details class="box guide-settings" '+(guideAdvanced?'open':'')+' ontoggle="guideAdvanced=this.open"><summary>Ещё настройки</summary>'+guideEditorView()+'</details></div></div></div>'
}
