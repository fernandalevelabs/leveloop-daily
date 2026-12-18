import {createIcons, LayoutDashboard,ListChecks,Layers,Users,Plus,Search,SlidersHorizontal,CalendarDays,ChevronDown,Ellipsis,X,Check,Copy,Flower,Orbit,Mountain,Waves,Sun,ArrowRight} from 'lucide'
const icons={LayoutDashboard,ListChecks,Layers,Users,Plus,Search,SlidersHorizontal,CalendarDays,ChevronDown,Ellipsis,X,Check,Copy,Flower,Orbit,Mountain,Waves,Sun,ArrowRight}
const draw=()=>createIcons({icons,nameAttr:'data-icon',attrs:{'stroke-width':1.8}})
const $=s=>document.querySelector(s)
const icon=name=>'<i data-icon="'+name+'"></i>'
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const dateKey=n=>{
 const d=new Date()
 d.setDate(d.getDate()+n)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
let today=dateKey(0)
const fmt=(d,opts)=>new Date(d+'T12:00').toLocaleDateString('es-MX',opts)
const short=d=>d===today?'Hoy':d===dateKey(1)?'Mañana':d===dateKey(-1)?'Ayer':fmt(d,{day:'numeric',month:'short'})
const brandKey='leveloop-brands-v1'
const brands=JSON.parse(localStorage.getItem(brandKey))||['Flora','Órbita','Norte','Marea','Solana']
const team=['Fernanda','Andrés','Valeria','Diego','Mariana']
const status=['Por hacer','En proceso','En revisión','Completado']
const seed=[
 ['Diseñar carrusel de lanzamiento',0,2,0,1],
 ['Revisar pauta de Meta Ads',1,1,0,2],
 ['Enviar propuesta de contenido',2,0,-1,0],
 ['Editar reel de producto',3,3,0,1],
 ['Programar historias de Instagram',4,4,0,3],
 ['Ajustar calendario editorial',1,0,0,0],
 ['Entregar reporte de métricas',2,1,0,3],
 ['Validar guion de campaña',4,0,0,2],
 ['Preparar artes para stories',3,2,0,3],
 ['Actualizar enlaces de campaña',0,3,0,3],
 ['Redactar copies para anuncios',1,4,0,3],
 ['Coordinar sesión de fotos',0,0,1,0],
 ['Preparar brief de video',2,3,2,0]
]
const storage='leveloop-demo-v1'
const demoTimes=['10:30','12:00','17:00','15:30','09:00','18:00']
let tasks=JSON.parse(localStorage.getItem(storage))||seed.map(([name,b,p,n,s],id)=>({name,b,p,d:dateKey(n),time:demoTimes[id]||"",s,id,done:s===3?today:''}))
let page=0,tab=0,filters={}
const overdue=t=>t.s!==3 && (t.d<today ||
 (t.d===today && !!t.time && Date.now()>=new Date(t.d+'T'+t.time).getTime()))
const lateIds=()=>tasks.filter(overdue).map(t=>t.id).join(',')
let lastLate
function refreshDeadlines(){
 if(today!==dateKey(0)||lastLate!==lateIds())render()
}
document.addEventListener('visibilitychange',refreshDeadlines)
setInterval(refreshDeadlines,1000)
const views=['Dashboard','Pendientes','Marcas','Equipo']
const names=['Todos','Hoy','Atrasados','Completados']
const tests=[()=>true,t=>t.d===today,overdue,t=>t.s===3]
function brand(b){
 const symbol=['Flower','Orbit','Mountain','Waves','Sun'][b]
 const badge=symbol?icon(symbol):safe(Array.from(brands[b])[0].toUpperCase())
 return '<span aria-hidden="true" class="brand b'+(b%5)+'">'+badge+'</span><span class="brand-label">'+safe(brands[b])+'</span>'
}
const person=p=>'<span class="avatar a'+p+'">'+['FE','AN','VA','DI','MA'][p]+'</span>'+team[p]
const pill=s=>'<span class="pill s'+s+'">'+status[s]+icon('ChevronDown')+'</span>'
const fields=['Pendiente','Marca','Responsable','Fecha','Estatus']
const modal=$('dialog'),form=$('form')
function go(i){
 page=i;tab=0;filters={};$('#query').value='';render()
}
function render(){
 today=dateKey(0)
 lastLate=lateIds()
 $('nav').innerHTML=views.map((v,i)=>'<button class="'+(page===i?'active':'')+'">'+icon(Object.keys(icons)[i])+v+'</button>').join('')
 document.querySelectorAll('nav button').forEach((el,i)=>el.onclick=()=>go(i))
 $('#new-brand').hidden=page!==2
 $('#slack').hidden=page===2
 $('#new').classList.toggle('primary',page!==2)
 $('#hero').hidden=!!page
 $('#toolbar').hidden=page>1
 $('h2').textContent=page<2?'Pendientes':views[page]
 const daily=tasks.filter(t=>t.d===today)
 const done=daily.filter(t=>t.s===3).length
 const percent=Math.round(100*done/(daily.length||1))
 $('#date').innerHTML=icon('CalendarDays')+fmt(today,{weekday:'long',day:'numeric',month:'long'}).replace(/^./,c=>c.toUpperCase())
 $('#progress').innerHTML='<div><strong>Progreso de hoy</strong><b>'+percent+'%</b></div><div class="track"><div style="width:'+percent+'%"></div></div>'+done+' de '+daily.length+' pendientes completados'
 const out=$('#results')
 if(page>1){
 const group=page===2?'b':'p'
 out.innerHTML=(page===2?brands:team).map((v,i)=>{
 const list=tasks.filter(t=>t[group]===i)
 return '<button class="group">'+(page===2?brand(i):person(i))+'<small>'+list.filter(t=>t.s===3).length+' de '+list.length+' completados</small>'+icon('ArrowRight')+'</button>'
 }).join('')
 document.querySelectorAll('.group').forEach((el,i)=>el.onclick=()=>{go(1);filters[group]=String(i);render()})
 draw();return
 }
 const q=$('#query').value.toLowerCase().trim()
 const base=tasks.filter(t=>Object.entries(filters).every(([k,v])=>String(t[k])===v)&&[t.name,brands[t.b],team[t.p]].join(' ').toLowerCase().includes(q))
 $('#filter').innerHTML=icon('SlidersHorizontal')+'Filtros'+(Object.keys(filters).length?' ('+Object.keys(filters).length+')':'')
 $('#tabs').innerHTML=names.map((n,i)=>'<button class="'+(tab===i?'selected':'')+'">'+n+' <span>'+base.filter(tests[i]).length+'</span></button>').join('')
 document.querySelectorAll('#tabs button').forEach((el,i)=>el.onclick=()=>{tab=i;render()})
 const rows=base.filter(tests[tab])
 out.innerHTML='<div class="row head">'+fields.map(f=>'<span>'+(f==='Fecha'?'Entrega':f)+'</span>').join('')+'</div>'+rows.map(t=>`
 <div class="row ${t.s===3?'complete':''}">
 <div class="title"><input type="checkbox" aria-label="Completar ${safe(t.name)}" ${t.s===3?'checked':''}><button>${safe(t.name)}</button></div>
 <div>${brand(t.b)}</div><div>${person(t.p)}</div>
 <div class="due ${overdue(t)?'late':''}" title="${t.d}">${icon('CalendarDays')}<span>${short(t.d)}${t.time?'<time>'+safe(t.time)+'</time>':''}</span></div>
 <button class="state">${pill(t.s)}</button><button class="more" aria-label="Editar pendiente">${icon('Ellipsis')}</button></div>`).join('')+(rows.length?'':'<p>Sin pendientes para esta selección.</p>')
 document.querySelectorAll('.row:not(.head)').forEach((el,i)=>{
 const t=rows[i]
 el.querySelector('input').onchange=e=>setStatus(t,e.target.checked?3:0)
 el.querySelector('.title button').onclick=el.querySelector('.more').onclick=()=>edit(t)
 el.querySelector('.state').onclick=()=>{
 openModal('Cambiar estatus','<p>'+safe(t.name)+'</p>'+status.map((s,j)=>'<button type="button" class="choice">'+pill(j)+(t.s===j?icon('Check'):'')+'</button>').join(''))
 form.querySelectorAll('.choice').forEach((btn,j)=>btn.onclick=()=>setStatus(t,j))
 }
 })
 draw()
}
function save(){
 localStorage.setItem(storage,JSON.stringify(tasks));modal.close();render()
}
function setStatus(t,s){
 t.s=s;t.done=s===3?t.done||dateKey(0):'';save()
}
function openModal(title,body,submit){
 form.innerHTML='<div class="heading"><h2>'+title+'</h2><button type="button" aria-label="Cerrar" id="close">'+icon('X')+'</button></div>'+body
 $('#close').onclick=()=>modal.close()
 form.onsubmit=e=>{e.preventDefault();submit?.(Object.fromEntries(new FormData(form)))}
 draw();modal.showModal()
}
function selectors(t,all=false){
 function select(k,label,opts){
  const options=opts.map((v,j)=>'<option value="'+j+'" '+(String(j)===String(t[k])?'selected':'')+'>'+safe(v)+'</option>').join('')
  return '<label>'+label+'<select name="'+k+'">'+(all?'<option value="">Cualquiera</option>':'')+options+'</select></label>'
 }
 const date='<label>Fecha de entrega<input type="date" name="d" value="'+safe(t.d||'')+'" '+(all?'':'required')+'></label>'
 const time='<label>Hora de entrega<input type="time" name="time" value="'+safe(t.time||'')+'"></label>'
 const deadline=all?date:'<div class="deadline">'+date+time+'</div><small class="hint">Hora local. Si la dejas en blanco, tienes hasta el final del día.</small>'
 return select('b','Marca',brands)+select('p','Responsable',team)+deadline+select('s','Estatus',status)
}
function edit(item){
 const t=item||{b:filters.b??0,d:today,name:'',id:Date.now()}
 openModal(item?'Editar pendiente':'Nuevo pendiente','<label>Pendiente<input name="name" maxlength="150" required pattern=".*\\S.*" placeholder="¿Qué hay que hacer?" value="'+safe(t.name)+'"></label>'+selectors(t)+'<button class="primary">Guardar pendiente</button>',data=>{
 Object.assign(t,{name:data.name.trim(),b:+data.b,p:+data.p,d:data.d,time:data.time})
 if(!item)tasks.unshift(t)
 setStatus(t,+data.s)
 if(!item)go(1)
 })
 const select=form.elements.b
 select.parentElement.insertAdjacentHTML('afterend','<button id="inline-brand" type="button">'+icon('Plus')+'Nueva marca</button>')
 $('#inline-brand').onclick=()=>openBrand(select)
 draw()
}
const brandDialog=$('#brand-modal')
const brandName=$('#brand-name')
const cleanName=value=>value.trim().replace(/\s+/g,' ').normalize('NFC')
function openBrand(select){
 brandName.value=''
 brandName.setCustomValidity('')
 brandName.oninput=()=>brandName.setCustomValidity('')
 brandDialog.querySelector('form').onsubmit=event=>{
  event.preventDefault()
  const name=cleanName(brandName.value)
  const duplicate=brands.some(v=>cleanName(v).toLowerCase()===name.toLowerCase())
  if(!name||duplicate){
   brandName.setCustomValidity(duplicate?'Esta marca ya existe.':'Escribe el nombre de la marca.')
   brandName.reportValidity()
   return
  }
  const id=brands.length
  localStorage.setItem(brandKey,JSON.stringify([...brands,name]))
  brands.push(name)
  if(select)select.add(new Option(name,String(id),true,true))
  brandDialog.close()
  render()
  if(select)select.focus()
  else $('.group:last-child').focus()
 }
 brandDialog.showModal()
}
$('#cancel-brand').onclick=()=>brandDialog.close()
$('#new-brand').onclick=()=>openBrand()
$('#new').onclick=()=>edit()
$('#filter').onclick=()=>{
 openModal('Filtros',selectors(filters,true)+'<div class="actions"><button type="button" id="clear">Limpiar</button><button class="primary">Aplicar filtros</button></div>',data=>{
 filters=Object.fromEntries(Object.entries(data).filter(([,v])=>v!==''));modal.close();render()
 })
 $('#clear').onclick=()=>{filters={};modal.close();render()}
}
$('#query').oninput=render
$('#slack').onclick=()=>{
 refreshDeadlines()
 const lines=['*Avance diario · '+fmt(today,{day:'numeric',month:'long'})+'*']
 for(const [title,test] of [['Completados',t=>t.done===today],['Para hoy',t=>t.d===today&&t.s!==3&&!overdue(t)],['Atrasados',overdue]]){
 const list=tasks.filter(test)
 lines.push('','*'+title+' ('+list.length+')*',...list.map(t=>'• '+brands[t.b]+' · '+t.name+' — '+team[t.p]+(t.time?' · Entrega '+(t.d===today?'':fmt(t.d,{day:'numeric',month:'short'})+' ')+t.time:'')+(t.s===3?'':' · '+status[t.s])))
 }
 openModal('Avance para Slack','<textarea aria-label="Avance editable"></textarea><button type="button" class="primary" id="copy">'+icon('Copy')+'Copiar avance</button>')
 const area=$('textarea');area.value=lines.join('\n')
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(area.value);$('#copy').textContent='¡Copiado!'}catch{area.select();$('#copy').textContent='Copia el texto seleccionado'}}
}
render()
