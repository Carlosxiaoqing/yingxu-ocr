'use strict'
// Coordinates are fractions of the full page, including when zoomed or scrolled.
let areas=[],drawing=false,drag=null
const historyOfAreas=[]
const matches=(p,a)=>Math.abs(p.w/p.h/a.ratio-1)<.005
const masks=p=>areas.filter(a=>matches(p,a))
function kept(p){
 const selected=masks(p)
 return (p.lines||[]).filter(t=>!selected.some(a=>{
   // A near miss on one edge is common on tiny print. A grazing edge should
   // never remove the next line, nor should a small box hide an entire row.
   const w=Math.max(0,Math.min(t.r,a.r)-Math.max(t.x,a.x))
   const h=Math.max(0,Math.min(t.b,a.b)-Math.max(t.y,a.y))
   return w*h>=.5*(t.r-t.x)*(t.b-t.y)
 }))
}
function resetRegions(){
 areas=[];historyOfAreas.length=0;drawing=false;drag=null
 $('maskFirst').checked=false
 $('layers').replaceChildren()
}
function positionRect(node,a){
 Object.assign(node.style,{left:a.x*100+'%',top:a.y*100+'%',width:(a.r-a.x)*100+'%',height:(a.b-a.y)*100+'%'})
}
function rect(a,kind){
 const node=document.createElement('div');node.className=kind
 positionRect(node,a)
 $('layers').append(node);return node
}
function applyAreas(next){
 historyOfAreas.push(areas)
 if(historyOfAreas.length>50)historyOfAreas.shift()
 areas=next;changed()
}
function changed(){hit=null;overlay();results();scrollToCard()}
const margins=['header','footer']
const percent=a=>((a.b-a.y)*100).toFixed(1).replace(/\.0$/,'')
function showRegion(a){
 const node=rect(a,'region')
 node.region=a
 if(a.preset)node.classList.add(a.preset)
 else {node.dataset.handle='move';node.title='拖动移动，拖动圆点调整大小'}
 for(const edge of a.preset?[a.preset]:['nw','se']){
   const grip=document.createElement('span')
   grip.dataset.handle=edge;grip.title=a.preset?'上下拖动调整范围':'拖动调整大小'
   node.append(grip)
 }
 const btn=document.createElement('button');btn.textContent='×';btn.title='移除此区域'
 btn.setAttribute('aria-label',btn.title)
 btn.onclick=()=>applyAreas(areas.filter(item=>item!==a))
 node.append(btn)
}
function overlay(){
 if(drag&&drag.page===current())return
 drag=null
 layer.replaceChildren()
 layer.classList.toggle('active',drawing)
 $('draw').setAttribute('aria-pressed',drawing)
 $('draw').innerHTML=icon('box')+(drawing?'完成框选':'框选忽略区域')
 $('undo').disabled=!historyOfAreas.length
 $('reset').disabled=!areas.length
 $('maskFirst').disabled=busy
 if(hit)rect(hit,'hit')
 const selected=masks(current())
 selected.forEach(showRegion)
 const active=selected.some(a=>a.preset)
 $('edgeTools').hidden=!active
 $('preset').setAttribute('aria-pressed',active)
 $('preset').textContent=active?'取消页眉页脚忽略':'忽略页眉页脚'
 for(const edge of margins){
   const a=selected.find(a=>a.preset===edge)
   $(edge+'Size').value=a?percent(a):0
 }
 const count=pages.filter(p=>matches(p,{ratio:current().w/current().h})).length
 const hint=drawing?'拖动框选，可连续画多个框。':'右键拖框忽略，拖动圆点调整。'
 $('hint').textContent=hint+'适用 '+count+' 张相同比例图片。'+
   (done(current())?'本页已过滤 '+(current().lines.length-kept(current()).length)+' 行。':'')
 const masked=pages.some(p=>p.masked)
 $('maskNote').hidden=!$('maskFirst').checked&&!masked
 $('maskNote').textContent=masked?
   '本轮已遮挡识别。缩小或删除区域后，需重新识别才能恢复原文。':
   '开始识别时先遮住框内像素。修改后需重新识别。'
}
$('maskFirst').onchange=overlay
$('draw').onclick=()=>{drawing=!drawing;changed()}
$('undo').onclick=()=>{areas=historyOfAreas.pop();changed()}
$('reset').onclick=()=>{drawing=false;applyAreas([])}
const limit=(v,min=0,max=1)=>Math.min(max,Math.max(min,v))
function band(edge,size){
 return {x:0,r:1,y:edge==='header'?0:1-size,b:edge==='header'?size:1,
         ratio:current().w/current().h,preset:edge}
}
function jumpTo(edge){
 const stage=$('stage')
 const a=masks(current()).find(item=>item.preset===edge)
 const y=edge==='header'?(a?.b||0):(a?.y??1)
 stage.scrollTop+=layer.getBoundingClientRect().top-stage.getBoundingClientRect().top+
   y*layer.clientHeight-stage.clientHeight/2
 stage.scrollIntoView({block:'nearest'})
}
$('preset').onclick=()=>{
 if(!$('edgeTools').hidden)return applyAreas(areas.filter(a=>!a.preset||!matches(current(),a)))
 const size=current().h>current().w ? .06 : .139
 drawing=false
 applyAreas([...areas,...margins.map(edge=>band(edge,size))])
 jumpTo('header')
}
for(const edge of margins){
 const field=$(edge+'Size')
 $('jump'+edge).onclick=()=>jumpTo(edge)
 field.onchange=()=>{
   if(!Number.isFinite(field.valueAsNumber)){overlay();return}
   const size=limit(Math.round(field.valueAsNumber*10)/1000,0,.45)
   const next=areas.filter(a=>a.preset!==edge||!matches(current(),a))
   if(size)next.push(band(edge,size))
   applyAreas(next);jumpTo(edge)
 }
}
function point(e){
 const t=$('layers').getBoundingClientRect()
 return [limit((e.clientX-t.x)/t.width),limit((e.clientY-t.y)/t.height)]
}
const layer=$('layers')
layer.oncontextmenu=e=>e.preventDefault()
layer.onpointerdown=e=>{
 if(!e.isPrimary||drag||e.target.closest('button'))return
 const mode=e.button===2?'draw':e.target.dataset.handle||(drawing?'draw':null)
 if(!mode||(e.button!==0&&e.button!==2))return
 e.preventDefault();e.stopPropagation()
 layer.setPointerCapture(e.pointerId)
 const [x,y]=point(e)
 const node=mode==='draw'?rect({x,y,r:x,b:y},'region draft'):e.target.closest('.region')
 drag={page:current(),id:e.pointerId,x,y,mode,node,a:node.region}
}
function range(e){
 const [x,y]=point(e),{x:u,y:v,a,mode}=drag
 const dx=x-u,dy=y-v
 if(mode==='draw')return {x:Math.min(x,u),y:Math.min(y,v),r:Math.max(x,u),b:Math.max(y,v),ratio:current().w/current().h}
 if(mode==='move'){
   const mx=limit(dx,-a.x,1-a.r),my=limit(dy,-a.y,1-a.b)
   return {...a,x:a.x+mx,r:a.r+mx,y:a.y+my,b:a.b+my}
 }
 const w=Math.min(a.r-a.x,3/layer.clientWidth),h=Math.min(a.b-a.y,3/layer.clientHeight)
 if(mode==='nw')return {...a,x:limit(a.x+dx,0,a.r-w),y:limit(a.y+dy,0,a.b-h)}
 if(mode==='se')return {...a,r:limit(a.r+dx,a.x+w),b:limit(a.b+dy,a.y+h)}
 const size=mode==='header'?a.b+dy:1-a.y-dy
 return band(mode,limit(Math.round(size*1000)/1000,.001,.45))
}
layer.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 const a=range(e)
 positionRect(drag.node,a)
 if(a.preset)$(a.preset+'Size').value=percent(a)
}
layer.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return
 const a=range(e),prev=drag.a
 drag=null
 if(prev){
   if(['x','y','r','b'].every(key=>Math.abs(a[key]-prev[key])<1e-8))return overlay()
   applyAreas(areas.map(item=>item===prev?a:item))
 }else if((a.r-a.x)*layer.clientWidth>=3&&(a.b-a.y)*layer.clientHeight>=3){
   applyAreas([...areas,a])
 }else overlay()
}
layer.onpointercancel=layer.onlostpointercapture=e=>{
 if(drag?.id===e.pointerId){drag=null;overlay()}
}
