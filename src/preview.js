// The image and all OCR/ignore boxes share a single, scrollable coordinate system.
const viewer=(()=>{
 const stage=$('stage'),canvas=$('canvas'),sheet=$('sheet')
 const review=$('review'),widthButton=$('fitWidth'),pageButton=$('fitPage')
 let page=null,mode='auto',scale=1,pan=null,scrollBeforeReview=0
 const defaultMode=()=>page.h>page.w?'width':'page'
 const activeMode=()=>mode==='auto'?defaultMode():mode
 const inReview=()=>document.body.classList.contains('review')

 function center(){
   const doc=canvas.getBoundingClientRect(),frame=stage.getBoundingClientRect()
   return {x:(frame.left+stage.clientWidth/2-doc.left)/doc.width,
           y:(frame.top+stage.clientHeight/2-doc.top)/doc.height}
 }
 function locate(point){
   const doc=canvas.getBoundingClientRect(),frame=stage.getBoundingClientRect()
   // On an oversized line, keep the beginning visible instead of clipping both ends.
   const x=point.r===undefined?point.x*doc.width:
     Math.min((point.x+point.r)*doc.width/2,point.x*doc.width+stage.clientWidth/2-22)
   const y=(point.b===undefined?point.y:(point.y+point.b)/2)*doc.height
   stage.scrollBy(doc.left-frame.left+x-stage.clientWidth/2,doc.top-frame.top+y-stage.clientHeight/2)
 }
 function layout(anchor){
   if(!page||!stage.clientWidth||!stage.clientHeight)return
   const pad=2*parseFloat(getComputedStyle(sheet).paddingLeft)
   const width=(stage.clientWidth-pad)/page.w
   const full=Math.min(width,(stage.clientHeight-pad)/page.h)
   const view=activeMode()
   scale=view==='width'?width:view==='page'?full:view
   canvas.style.width=Math.max(1,Math.floor(page.w*scale))+'px'
   canvas.style.height=Math.max(1,Math.floor(page.h*scale))+'px'
   widthButton.setAttribute('aria-pressed',view==='width')
   pageButton.setAttribute('aria-pressed',view==='page')
   $('actualSize').textContent=Math.round(scale*100)+'%'
   $('zoomIn').disabled=scale>=4
   $('zoomOut').disabled=scale<=Math.min(.1,full)
   stage.classList.toggle('scrollable',stage.scrollHeight>stage.clientHeight||stage.scrollWidth>stage.clientWidth)
   if(anchor)locate(anchor)
 }
 function change(next,anchor){
   mode=next
   layout(anchor||hit||center())
 }
 widthButton.onclick=()=>change('width')
 pageButton.onclick=()=>change('page')
 $('actualSize').onclick=()=>change(1)
 $('zoomIn').onclick=()=>change(Math.min(4,scale*1.25))
 $('zoomOut').onclick=()=>change(scale/1.25)
 stage.ondblclick=e=>{
   if(drawing||e.target!==$('layers'))return
   change(typeof mode==='number'?'auto':Math.min(4,Math.max(1,scale*1.5)),point(e))
 }

 // Touch uses native scrolling. Only capture the mouse when not drawing a mask.
 stage.onpointerdown=e=>{
   if(drawing||e.target!==$('layers')||e.pointerType!=='mouse'||e.button!==0||
      !stage.classList.contains('scrollable'))return
   pan={x:e.clientX+stage.scrollLeft,y:e.clientY+stage.scrollTop}
   stage.classList.add('panning')
   $('layers').setPointerCapture(e.pointerId)
 }
 stage.onpointermove=e=>{if(pan)stage.scrollTo(pan.x-e.clientX,pan.y-e.clientY)}
 stage.onlostpointercapture=()=>{pan=null;stage.classList.remove('panning')}

 function setReview(enabled){
   const anchor=center()
   if(enabled)scrollBeforeReview=window.scrollY
   document.body.classList.toggle('review',enabled)
   review.setAttribute('aria-pressed',enabled)
   review.querySelector('span').textContent=enabled?'退出校对':'大屏校对'
   review.querySelector('i').innerHTML=icon(enabled?'shrink':'expand')
   layout(hit||anchor)
   const row=$('result').querySelector('.line.active')
   if(row)row.scrollIntoView({block:'nearest'})
   if(!enabled)window.scrollTo(0,scrollBeforeReview)
 }
 review.onclick=()=>setReview(!inReview())
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&inReview()&&!document.querySelector('dialog[open]'))setReview(false)
 })
 new ResizeObserver(()=>layout(hit)).observe(stage)

 return {
   show(next,line){
     const changed=next!==page
     if(changed){
       if(page&&(page.h>page.w)!==(next.h>next.w))mode='auto'
       page=next
       $('photo').src=page.url
       stage.classList.toggle('portrait',page.h>page.w)
     }
     if(line&&page.h>page.w&&activeMode()==='page')mode='width'
     layout(line)
     // A whole page on a narrow screen can make a text line only a few pixels high.
     if(line&&typeof mode!=='number'){
       const height=(line.b-line.y)*page.h
       if(height>0&&height*scale<13)change(Math.min(4,18/height),line)
     }
     if(changed&&!line)stage.scrollTo(0,0)
     if(line&&!inReview()&&matchMedia('(max-width:950px)').matches)
       stage.scrollIntoView({block:'center'})
   },
   reset(){
     if(inReview())setReview(false)
     page=null;mode='auto'
   }
 }
})()
