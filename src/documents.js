// PDF.js is loaded only for PDFs. The same verified parts are embedded in the offline build.
let pdfRuntime
async function loadPdf(signal){
 if(pdfRuntime)return pdfRuntime
 let storage
 if(!window.packed)try{storage=await caches.open('yingxu-pdf-v1')}catch{}
 const parts=[]
 for(const part of pdfParts){
   $('importStatus').textContent='加载 PDF 组件 · '+(parts.length+1)+' / '+pdfParts.length
   parts.push(await getPart(part,storage,signal,()=>{}))
 }
 check(signal)
 const files=fflate.unzipSync(new Uint8Array(await new Blob(parts).arrayBuffer()))
 const moduleUrl=blobURL(files['pdf.min.mjs'],'text/javascript')
 let api
 try{api=await import(moduleUrl)}finally{URL.revokeObjectURL(moduleUrl)}
 api.GlobalWorkerOptions.workerSrc=blobURL(files['pdf.worker.min.mjs'],'text/javascript')
 class LocalData {
   async fetch({filename}){
     if(!Object.hasOwn(files,filename))throw Error('PDF 组件缺失')
     return files[filename].slice()
   }
 }
 return pdfRuntime={api,LocalData}
}

async function pageRange(count,room,signal){
 if(count<=room)return [1,count]
 const form=$('rangeForm'),first=$('rangeStart'),last=$('rangeEnd')
 $('importStatus').textContent='文档共 '+count+' 页，本批还可导入 '+room+' 页'
 first.max=last.max=count
 first.value=1;last.value=room
 first.oninput=()=>{last.value=Math.min(count,Number(first.value)+room-1)}
 form.hidden=false
 try{
   return await new Promise((resolve,reject)=>{
     const cancel=()=>reject(abortError())
     signal.addEventListener('abort',cancel,{once:true})
     form.onsubmit=e=>{
       e.preventDefault()
       const a=first.valueAsNumber,b=last.valueAsNumber
       if(b<a||b-a+1>room){
         $('importStatus').textContent='请选择连续的 1 至 '+room+' 页，结束页不能小于起始页'
         return
       }
       signal.removeEventListener('abort',cancel)
       resolve([a,b])
     }
   })
 }finally{form.hidden=true;form.onsubmit=first.oninput=null}
}

async function renderPdf(file,room,signal){
 let lib
 try{lib=await loadPdf(signal)}
 catch{throw Error('PDF 组件加载失败，请检查网络或下载离线版')}
 check(signal)
 $('importStatus').textContent='正在读取 PDF…'
 const task=lib.api.getDocument({
   data:new Uint8Array(await file.arrayBuffer()),BinaryDataFactory:lib.LocalData,
   useWorkerFetch:false,disableWorkerRendering:true,isEvalSupported:false,
   enableXfa:false,maxImageSize:32000000,stopAtErrors:true
 })
 const stop=()=>task.destroy().catch(()=>{})
 signal.addEventListener('abort',stop,{once:true})
 const canvas=document.createElement('canvas'),images=[]
 try{
   check(signal)
   const pdf=await task.promise
   const [first,last]=await pageRange(pdf.numPages,room,signal)
   for(let i=first;i<=last;i++){
     check(signal)
     $('importStatus').textContent='正在转换 PDF 第 '+i+' 页 · '+(i-first+1)+' / '+(last-first+1)
     const page=await pdf.getPage(i)
     const base=page.getViewport({scale:1})
     const scale=1920/Math.max(base.width,base.height)
     if(!Number.isFinite(scale)||scale<=0)throw Error()
     const viewport=page.getViewport({scale})
     canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height)
     const render=page.render({canvas,viewport,background:'#fff'})
     const cancel=()=>render.cancel()
     signal.addEventListener('abort',cancel,{once:true})
     try{await render.promise}finally{signal.removeEventListener('abort',cancel)}
     check(signal)
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
     if(!blob)throw Error()
     const name=file.name.replace(/\.pdf$/i,'')+'-第'+String(i).padStart(3,'0')+'页.png'
     images.push(new File([blob],name,{type:blob.type}))
     page.cleanup()
   }
   return images
 }catch(e){
   if(e.name==='PasswordException')throw Error('PDF 已加密，请先在本机解除密码保护')
   throw Error('PDF 无法读取，请检查文件是否完整或另存为标准 PDF')
 }finally{
   canvas.width=canvas.height=0
   signal.removeEventListener('abort',stop)
   await task.destroy().catch(()=>{})
 }
}

const imageType=name=>({
 png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',jpe:'image/jpeg',jfif:'image/jpeg',
 bmp:'image/bmp',webp:'image/webp'
})[name.split('.').pop().toLowerCase()]
async function readCbz(file,room,signal){
 $('importStatus').textContent='正在读取 CBZ 图片目录…'
 const bytes=new Uint8Array(await file.arrayBuffer())
 const entries=[]
 let count=0
 fflate.unzipSync(bytes,{filter:entry=>{
   if(++count>5000)throw Error('CBZ 文件条目过多')
   if(!/(^|\/)(?:__MACOSX|\.)/.test(entry.name)&&/\.(?:png|jpe?g|jpe|jfif|bmp|webp)$/i.test(entry.name))entries.push(entry)
   return false
 }})
 if(!entries.length)throw Error('CBZ 中没有支持的图片')
 entries.sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))
 check(signal)
 const [first,last]=await pageRange(entries.length,room,signal)
 const chosen=entries.slice(first-1,last),names=new Set(chosen.map(e=>e.name))
 if(names.size!==chosen.length)throw Error('CBZ 内有重复路径，请整理后再试')
 let total=0
 const images=fflate.unzipSync(bytes,{filter:entry=>{
   if(!names.delete(entry.name))return false
   const size=Math.max(entry.size,entry.originalSize)
   if(!Number.isSafeInteger(size)||size<1||size>20*1024**2||(total+=size)>100*1024**2)
     throw Error('CBZ 图片过大，请拆分后再试')
   return true
 }})
 return chosen.map(({name})=>new File([images[name]],name.split(/[\\/]/).pop(),{type:imageType(name)}))
}
