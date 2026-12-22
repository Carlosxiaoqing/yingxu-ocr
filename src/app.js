'use strict'
const $=id=>document.getElementById(id)
const icons={
 minus:'M5 12h14',
 expand:'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
 shrink:'M4 9h5V4M20 9h-5V4M9 20v-5H4M15 20v-5h5',
 restart:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
 zip:'M5 3h14v18H5z M10 3v3h2v3h-2v3h2 M10 14h4v3h-4z',
 down:'m6 9 6 6 6-6',
 shield:'M12 3 4 6v6q0 5 8 9 8-4 8-9V6ZM8.5 12l2.5 2.5 5-5',
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9.5 9a2.5 2.5 0 1 1 4 2c-1 .8-1.5 1-1.5 2.5M12 17v.1',
 add:'M12 5v14M5 12h14',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',
 trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
 box:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 12h6M12 9v6',
 undo:'M4 12h10a5 5 0 0 1 0 10h-3M10 6l-6 6 6 6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 copy:'M8 8h12v13H8zM4 16V3h11',save:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
 scan:'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M3 12h18M9 8h6M9 16h4',
 doc:'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6M9 16h4'
}
function icon(name){
 return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="'+icons[name]+'"/></svg>'
}
for(const root of [document,$('resultTemplate').content]){
 for(const el of root.querySelectorAll('[data-i]'))el.innerHTML=icon(el.dataset.i)
}
if(navigator.platform.includes('Mac'))$('pasteKey').textContent='⌘'
const blobURL=(data,type)=>URL.createObjectURL(new Blob([data],{type}))
if(window.packed)$('engineInfo').textContent='已内置识别引擎和 PDF 组件，可离线使用。'
let pages=[],index=0,showAll=false,hit=null
let busy=false,adding=false,session=0,timing=null,noticeTimer
const progress=document.querySelector('progress')
const current=()=>pages[index]
const done=p=>Array.isArray(p.lines)
function notify(text){
 $('toast').textContent=text;$('toast').hidden=false;clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>$('toast').hidden=true,4200)
}
function download(blob,name){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
$('license').onclick=async()=>{
 try{download(new Blob([await load('licenses.txt')],{type:'text/plain'}),'licenses.txt')}
 catch{$('license').textContent='下载失败，点击重试'}
}
$('choose').onclick=$('add').onclick=()=>$('file').click()
$('drop').onclick=e=>{if(!e.target.closest('button'))$('file').click()}
$('file').onchange=e=>{addFiles([...e.target.files]);e.target.value=''}
window.addEventListener('paste',e=>{if(e.clipboardData.files.length)addFiles([...e.clipboardData.files])})
window.ondragover=e=>{e.preventDefault();document.body.classList.add('drag')}
window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')}
window.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');addFiles([...e.dataTransfer.files])}
async function imagePage(file){
 if(!/^image\/(png|jpeg|webp|bmp|x-ms-bmp)$/.test(file.type)){
   const type=imageType(file.name)
   if(typeof type!=='string')throw Error('不支持该格式，请选择图片、PDF 或 CBZ')
   file=new File([file],file.name,{type})
 }
 if(file.size>20*1024**2)throw Error('单张图片不能超过 20 MB')
 const image=await createImageBitmap(file)
 const {width:w,height:h}=image;image.close()
 if(!w||!h||w*h>16000000||w>16384||h>16384)throw Error('图片尺寸过大，请先裁切')
 return {file,w,h}
}
async function addFiles(files){
 if(adding||busy)return notify('请等待当前任务完成')
 adding=true;buttons()
 const pending=[],errors=[],dialog=$('importDialog'),ctrl=new AbortController()
 const cancel=()=>ctrl.abort()
 $('cancelImport').onclick=cancel
 dialog.oncancel=cancel
 try{
   for(const file of files.sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))){
     const room=30-pages.length-pending.length
     if(!room){errors.push('已达每批 30 页上限，剩余文件未导入');break}
     const pdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name)
     const cbz=/\.cbz$/i.test(file.name)
     try{
       let images=[file]
       if(pdf||cbz){
         if(file.size>50*1024**2)throw Error('单个文档不能超过 50 MB')
         $('importName').textContent=file.name
         if(!dialog.open)dialog.showModal()
         images=await (pdf?renderPdf:readCbz)(file,room,ctrl.signal)
       }
       const batch=[]
       for(const image of images){
         check(ctrl.signal)
         batch.push(await imagePage(image))
       }
       pending.push(...batch)
     }catch(e){
       if(ctrl.signal.aborted)break
       errors.push(file.name+' · '+(e.name==='Error'&&!e.code?e.message:'文件损坏或格式不支持'))
     }
   }
 }finally{
   adding=false;buttons()
   if(dialog.open)dialog.close()
   dialog.oncancel=$('cancelImport').onclick=null
 }
 if(ctrl.signal.aborted)return notify('已取消导入，原有内容已保留')
 if(errors.length)notify(errors[0]+(errors.length>1?'，另有 '+(errors.length-1)+' 个文件未导入':''))
 if(pending.length){
   for(const p of pending){p.url=URL.createObjectURL(p.file);pages.push(p)}
   timing=null;update()
   if(!assets&&!window.packed&&!navigator.connection?.saveData&&!loading)warmup()
 }
}
function buttons(){
 for(const name of ['choose','add','clear','remove','backward','forward'])$(name).disabled=busy||adding
 $('backward').disabled||=index===0
 $('forward').disabled||=index>=pages.length-1
 $('start').disabled=adding
 $('prev').disabled=index===0;$('next').disabled=index>=pages.length-1
}
function select(i,block=null,fromCard=false){
 index=i;hit=block
 for(const [j,btn] of [...$('thumbs').children].entries())btn.classList.toggle('selected',i===j)
 const strip=$('thumbs'), thumb=strip.children[i]
 if(thumb){
   const dx=thumb.getBoundingClientRect().left-strip.getBoundingClientRect().left
   if(dx<0)strip.scrollLeft+=dx-12
   else if(dx+thumb.offsetWidth>strip.clientWidth)strip.scrollLeft+=dx+thumb.offsetWidth-strip.clientWidth+12
 }
 $('position').textContent=(i+1)+' / '+pages.length
 $('filename').textContent=current().file.name
 $('dimensions').textContent=current().w+' × '+current().h
 buttons();overlay()
 viewer.show(current(),block)
 if(!fromCard)results()
}
function update(){
 if(!pages.length){viewer.reset();selection=null;$('toast').hidden=true}
 $('studio').hidden=!pages.length;$('home').hidden=!!pages.length
 if(!pages.length){cancelLoading();loadError="";index=0;resetRegions();hit=null;showAll=false;timing=null;$('search').value='';$('withPage').checked=false;$('result').replaceChildren();$('thumbs').replaceChildren();$('photo').removeAttribute('src');buttons();return}
 $('count').textContent=pages.length+' 张图片'
 $('thumbs').replaceChildren(...pages.map((p,i)=>{
  const btn=document.createElement('button'),image=new Image(),num=document.createElement('span')
  image.src=p.url;image.alt=p.file.name;num.textContent=(i+1)+(p.error?' !':'')
  num.className=done(p)?'done':p.error?'error':''
  btn.append(image,num);btn.title=p.file.name;btn.onclick=()=>revealPage(i)
  const wrap=document.createElement('div'),label=document.createElement('label')
  wrap.className='thumb'
  const box=document.createElement('input')
  box.type='checkbox';box.className='thumbPick'
  box.setAttribute('aria-label','勾选缩略图 '+(i+1)+' '+p.file.name)
  box.onchange=()=>pickPage(p,box.checked)
  label.hidden=!done(p);label.append(box)
  wrap.append(btn,label)
  return wrap
 }))
 select(index)
}
$('prev').onclick=()=>revealPage(index-1)
$('next').onclick=()=>revealPage(index+1)
for(const [id,d] of [['backward',-1],['forward',1]])$(id).onclick=()=>{
 pages.splice(index+d,0,...pages.splice(index,1));index+=d;update();scrollToCard()
}
$('remove').onclick=()=>{
 URL.revokeObjectURL(current().url);pages.splice(index,1);index=Math.max(0,Math.min(index,pages.length-1))
 historyOfAreas.length=0;areas=areas.filter(a=>pages.some(p=>matches(p,a)));timing=null;update()
}
$('clear').onclick=()=>{
 if(!confirm('开始新一轮识别？\n当前文件、识别结果、勾选和忽略区域将被清空。如需保存，请先取消并导出。'))return
 for(const p of pages)URL.revokeObjectURL(p.url)
 pages=[];update();$('choose').focus();window.scrollTo(0,0)
}
// Collapse state belongs to the image, even when filenames repeat or pages move.
const collapsed=new WeakSet()
let searchCollapsed=new WeakSet()
const queryText=()=>$('search').value.trim().toLowerCase()
const folded=()=>queryText()?searchCollapsed:collapsed
function revealPage(i){
 const p=pages[i]
 if(showAll&&queryText()&&!kept(p).some(t=>t.text.toLowerCase().includes(queryText()))){
   $('search').value=''
   notify('已清除搜索，显示所选图片')
 }
 folded().delete(p)
 select(i)
 scrollToCard()
}
function scrollToCard(){
 const area=$('result'),card=area.querySelector('.resultCard.current')
 if(!card){area.scrollTop=0;return}
 area.scrollTop+=card.getBoundingClientRect().top-area.getBoundingClientRect().top-4
}
$('one').onclick=()=>{showAll=false;$('search').value='';results();$('result').scrollTop=0}
$('all').onclick=()=>{showAll=true;revealPage(index)}
$('search').oninput=()=>{
 if(queryText())showAll=true
 searchCollapsed=new WeakSet()
 results()
 if(queryText())$('result').scrollTop=0
 else scrollToCard()
}
const scope=()=>showAll?pages:[current()]
// null follows the whole batch. A manual selection follows image objects, not names or positions.
let selection=null
const isSelected=p=>done(p)&&(!selection||selection.has(p))
const selectedPages=()=>pages.filter(isSelected)
const exportPages=()=>showAll?selectedPages():[current()]
function showBatch(){
 if(!showAll){showAll=true;results();scrollToCard()}
 else syncSelection()
}
function pickPage(p,checked){
 selection??=new WeakSet(pages.filter(done))
 if(checked)selection.add(p)
 else selection.delete(p)
 showBatch()
}
$('thumbSelection').onclick=()=>{
 selection=selectedPages().length?new WeakSet():null
 showBatch()
}
function syncSelection(){
 const total=pages.filter(done).length,n=selectedPages().length
 const all=$('selectAll')
 all.disabled=busy||!total
 all.checked=!!total&&n===total
 all.indeterminate=n>0&&n<total
 $('clearSelection').disabled=busy||!n
 $('thumbSelection').hidden=!total
 $('thumbSelection').disabled=busy
 $('thumbSelection').textContent=n?'已选 '+n+' · 清空选择':'全选'
 for(const [i,wrap] of [...$('thumbs').children].entries()){
   const box=wrap.querySelector('.thumbPick')
   box.disabled=busy||!done(pages[i])
   box.checked=isSelected(pages[i])
 }
 $('selectionCount').textContent='已选 '+n+'/'+total+' 张'
 for(const card of $('result').querySelectorAll('.resultCard')){
   const p=pages[Number(card.dataset.page)],box=card.querySelector('.pickPage')
   box.disabled=busy||!done(p)
   box.checked=isSelected(p)
 }
 $('copyLabel').textContent=showAll?(all.checked?'复制全部':'复制所选'):'复制'
 $('saveZip').disabled=busy||!n
 $('save').disabled=$('copy').disabled=busy||!output()
}
$('selectAll').onchange=()=>{selection=$('selectAll').checked?null:new WeakSet();syncSelection()}
$('clearSelection').onclick=()=>{selection=new WeakSet();syncSelection()}
$('withPage').onchange=syncSelection
function output(items=exportPages()){
 return items.filter(done).map(p=>{
  const text=kept(p).map(t=>t.text).join('\n')
  return $('withPage').checked?'【'+p.file.name+'】\n'+text:text
 }).filter(Boolean).join('\n\n')
}
async function copyPages(selection,label){
 try{await navigator.clipboard.writeText(output(selection));notify('已复制'+label+'文字')}
 catch{notify('浏览器限制了剪贴板，请导出 TXT')}
}
function syncFoldButton(){
 $('foldAll').textContent=$('result').querySelector('.fold[aria-expanded="true"]')?'全部收起':'全部展开'
}
function setFolded(card,p,closed){
 if(closed)folded().add(p)
 else folded().delete(p)
 const button=card.querySelector('.fold')
 button.setAttribute('aria-expanded',String(!closed))
 button.title=closed?'展开':'收起'
 button.setAttribute('aria-label',button.title+' '+p.file.name)
 card.querySelector('.cardBody').hidden=closed
}
$('foldAll').onclick=()=>{
 const close=!!$('result').querySelector('.fold[aria-expanded="true"]')
 for(const card of $('result').querySelectorAll('.resultCard')){
  setFolded(card,pages[Number(card.dataset.page)],close)
 }
 syncFoldButton()
 $('result').scrollTop=0
}
function renderCard(p,items,query){
 const i=pages.indexOf(p)
 const card=$('resultTemplate').content.firstElementChild.cloneNode(true)
 const label=card.querySelector('.pageLabel'),body=card.querySelector('.cardBody')
 const copy=card.querySelector('.copyPage'),fold=card.querySelector('.fold')
 card.dataset.page=i
 card.classList.toggle('current',p===current())
 const box=card.querySelector('.pickPage')
 box.parentElement.hidden=!showAll
 box.setAttribute('aria-label','选择第 '+(i+1)+' 张图片 '+p.file.name)
 box.onchange=()=>pickPage(p,box.checked)
 label.title='预览 '+p.file.name
 label.querySelector('.pageNumber').textContent=String(i+1).padStart(2,'0')
 label.querySelector('.pageName').textContent=p.file.name
 card.querySelector('.lineCount').textContent=p.error?'识别失败':(query?'匹配 ':'')+items.length+' 行'
 function preview(line=null){
   select(i,line,true)
   $('result').querySelector('.current')?.classList.remove('current')
   card.classList.add('current')
   $('result').querySelector('.line.active')?.classList.remove('active')
 }
 label.onclick=()=>{
   preview()
   if(showAll){setFolded(card,p,false);syncFoldButton()}
 }
 copy.disabled=!items.length
 copy.title='复制本图全文'
 copy.setAttribute('aria-label','复制第 '+(i+1)+' 张图片的全文')
 copy.onclick=()=>copyPages([p],'第 '+(i+1)+' 张图片的')
 body.id='cardBody-'+i
 fold.hidden=!showAll
 fold.setAttribute('aria-controls',body.id)
 fold.onclick=()=>{setFolded(card,p,!body.hidden);syncFoldButton()}
 if(showAll)setFolded(card,p,folded().has(p))
 for(const t of items){
   const row=document.createElement('div')
   row.className='line';row.textContent=t.text;row.tabIndex=0
   row.setAttribute('role','button')
   row.classList.toggle('active',t===hit)
   row.onclick=()=>{preview(t);row.classList.add('active')}
   row.onkeydown=e=>{
     if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}
   }
   body.append(row)
 }
 if(!items.length){
   const note=document.createElement('p')
   note.textContent=p.error||'当前页没有可见文字，请检查忽略区域。'
   body.append(note)
 }
 return card
}
function results(){
 const query=queryText(),area=$('result'),pos=area.scrollTop
 area.replaceChildren()
 $('one').setAttribute('aria-pressed',!showAll);$('all').setAttribute('aria-pressed',showAll)
 let lineCount=0
 for(const p of scope()){
   if(!done(p)&&!p.error)continue
   const items=kept(p).filter(t=>t.text.toLowerCase().includes(query))
   if(query&&!items.length)continue
   area.append(renderCard(p,items,query))
   lineCount+=items.length
 }
 const count=area.childElementCount
 $('groupTools').hidden=!showAll||!pages.some(done)
 $('groupCount').hidden=!showAll||!count
 $('groupCount').textContent=(query?'匹配 ':'')+count+' 张图片 · '+lineCount+' 行'
 $('foldAll').hidden=count<2
 syncFoldButton()
 $('saveLabel').textContent=showAll?'合并 TXT':'导出 TXT'
 $('saveZip').hidden=!showAll
 if(!area.childElementCount){
   const empty=document.createElement('div');empty.className='empty';empty.innerHTML=icon('doc')
   empty.append(query?'没有找到相关文字':loadError||(
     busy?(timing?.start?'正在本地识别，请稍候…':'正在准备识别引擎，进度见下方'):'点击「开始识别」查看文字'))
   area.append(empty)
 }
 area.scrollTop=pos
 syncSelection()
 const total=pages.filter(done).length,errors=pages.filter(p=>p.error).length
 const hidden=pages.reduce((v,p)=>v+(p.lines?.length||0)-kept(p).length,0)
 $('status').textContent=busy?(timing?.start?'正在识别 '+(total+errors)+' / '+pages.length:'正在加载本地识别引擎…'):
    total||errors?'已识别 '+total+' / '+pages.length+(errors?' · 失败 '+errors+' 张':''):'准备就绪'
 $('summary').textContent=(timing?.ms?'识别 '+(timing.ms/1000).toFixed(1)+' 秒 · ':'')+
   (total?'已过滤 '+hidden+' 行 · 点击文字可定位原图':'中英文自动识别 · 图片不上传')
 progress.hidden=!busy;progress.value=(total+errors)/pages.length
 $('start').innerHTML=busy?(timing?.start?'停止识别':'停止加载'):icon('scan')+(loadError?'重试加载':total||errors?'重新识别':'开始识别')
 paintLoading()
}
$('copy').onclick=()=>copyPages(exportPages(),showAll?'所选图片的':'当前页')
// Use the same UTF-8 BOM and Windows line endings for both download formats.
const txtBytes=text=>new TextEncoder().encode('\ufeff'+text.replaceAll('\n','\r\n'))
function txtName(name,used=new Set()){
 // Keep entries flat, including when a pasted file has a non-Windows name.
 let stem=name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'图片'
 if(/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(stem))stem='_'+stem
 for(let i=1;;i++){
   const suffix=(i===1?'':' ('+i+')')+'.txt'
   const base=stem.slice(0,255-suffix.length).replace(/[\uD800-\uDBFF]$/,'')
   const file=base+suffix,key=file.normalize('NFC').toUpperCase()
   if(!used.has(key)){used.add(key);return file}
 }
}
$('save').onclick=()=>{
 const name=showAll?'映序OCR-'+selectedPages().length+'张-'+Date.now()+'.txt':txtName(current().file.name)
 download(new Blob([txtBytes(output())],{type:'text/plain;charset=utf-8'}),name)
}
$('saveZip').onclick=()=>{
 const files=Object.create(null),used=new Set(),completed=selectedPages()
 try{
   for(const p of completed)files[txtName(p.file.name,used)]=txtBytes(output([p]))
   const zip=fflate.zipSync(files)
   download(new Blob([zip],{type:'application/zip'}),'映序OCR-'+completed.length+'张-'+Date.now()+'.zip')
   const skipped=pages.filter(p=>!done(p)).length
   notify('已打包 '+completed.length+' 个 TXT'+(skipped?'，跳过 '+skipped+' 张未完成或失败的图片':''))
 }catch{notify('打包失败，请重试或选择合并 TXT')}
}
let loading=null, pageTask=null, loadError='', statusFrame=0
function paintLoading(){
  $('pause').hidden=busy||!loading
  $('status').classList.toggle('failure',!!loadError)
  if(loadError){
    $('status').textContent='引擎未就绪'
    $('summary').textContent=loadError
    progress.hidden=true
    return
  }
  if(!loading||timing?.start&&busy)return
  const {received=0,total=0,retry=0,stage}=loading
  const mb=n=>(n/1048576).toFixed(1)
  progress.hidden=false
  if(stage||!total)progress.removeAttribute('value')
  else progress.value=received/total
  $('status').textContent=stage||((busy?'加载引擎':'预加载引擎')+
    (total?' · '+mb(received)+' / '+mb(total)+' MB':'…'))
  $('summary').textContent=retry?'连接中断，自动重试 '+retry+' / 2':
    busy?'首次准备可能需要一些时间，图片不上传':'可先框选，点击「开始识别」后自动继续'
}
function cancelLoading(){
  loading?.ctrl.abort()
  loading=null
}
function warmup(){
  if(loading)return loading.promise
  const job={ctrl:new AbortController()}
  loading=job;loadError=''
  job.promise=downloadEngine(job.ctrl.signal,info=>{
    if(loading!==job)return
    Object.assign(job,info)
    if(!statusFrame)statusFrame=requestAnimationFrame(()=>{statusFrame=0;paintLoading()})
  }).then(()=>{
    if(loading===job&&!busy){loading=null;results()}
  }).catch(e=>{
    if(loading!==job)return
    loadError=e.message
    cancelLoading()
    if(!busy)results()
  })
  paintLoading()
  return job.promise
}
$('pause').onclick=()=>{cancelLoading();results();notify('已停止下载，点击开始识别可继续')}
$('start').onclick=async()=>{
 if(busy){
   session++;pageTask.abort();cancelLoading();stopWorkers()
   busy=false;timing=null;update();notify('已停止，已完成的内容已保留');return
 }
 const id=++session
 const plan=pages.map(p=>$('maskFirst').checked?masks(p):[])
 pageTask=new AbortController()
 const {signal}=pageTask
 busy=true;loadError='';drawing=false;showAll=true;$('search').value='';timing={}
 update()
 try{
  if(!assets){
    await warmup()
    if(id!==session||loadError)return
    loading={ctrl:pageTask,stage:'正在解压本地引擎…'};paintLoading()
    await decodeEngine(signal)
    check(signal)
  }
  loading={ctrl:pageTask,stage:'正在启动本地识别引擎…'};paintLoading()
  const first=workers[0]||await createWorker(signal)
  check(signal)
  loading=null
  for(const p of pages){delete p.lines;delete p.error;delete p.masked}
  timing.start=performance.now();update()
  let cursor=0
  async function processPages(w){
    while(id===session&&cursor<pages.length){
      const regions=plan[cursor],p=pages[cursor++]
      try{
        const data=await run(w,{file:p.file,regions},signal)
        if(id!==session)return
        p.lines=data.lines;p.ms=data.ms;p.masked=regions.length>0
      }catch(e){if(id!==session)return;p.error='请检查图片或换一张较小的截图';console.error(e)}
      update()
    }
  }
  const tasks=[processPages(first)]
  const parallel=pages.length>1&&navigator.hardwareConcurrency>=4&&(navigator.deviceMemory||4)>=4&&!/Android|iPhone|iPad/.test(navigator.userAgent)
  if(parallel){
    // Keep the first worker running even if the second fails to start.
    tasks.push(workers[1]?processPages(workers[1]):createWorker(signal).then(processPages).catch(()=>{}))
  }
  await Promise.all(tasks)
  if(id===session)timing.ms=performance.now()-timing.start
 }catch(e){
   if(id!==session)return
   console.error(e)
   loadError=assets?e.message:'本地引擎解压失败，请刷新页面后重试。'
 }finally{
   if(session===id){loading=null;busy=false;update()}
 }
}
