// PP-OCRv4 mobile. Horizontal text, normalized rectangles in the source image.
let detector, reader, labels
async function initialize({wasm, module, det, rec, keys}) {
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmPaths = {wasm: URL.createObjectURL(new Blob([wasm],{type:'application/wasm'})),mjs: URL.createObjectURL(new Blob([module], {type:'text/javascript'}))}
  ort.env.logLevel='error'
  const open = buf => ort.InferenceSession.create(new Uint8Array(buf),{executionProviders:['wasm']})
  detector=await open(det)
  reader=await open(rec)
  labels=['',...new TextDecoder().decode(keys).trimEnd().split('\n'),' ']
}
function input(image,x,y,w,h,width,height) {
  const c=new OffscreenCanvas(width,height)
  const ctx=c.getContext('2d')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,width,height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(image,x,y,w,h,0,0,width,height)
  const rgba=ctx.getImageData(0,0,width,height).data
  const n=width*height, data=new Float32Array(3*n)
  for(let i=0;i<n;i++) for(let k=0;k<3;k++) data[i+n*k]=rgba[i*4+2-k]/127.5-1
  return new ort.Tensor('float32',data,[1,3,height,width])
}
async function infer(session,tensor) {
  const outputs=await session.run({[session.inputNames[0]]:tensor})
  return outputs[session.outputNames[0]]
}
// Connected components of the text probability map, then merge fragments on a baseline.
function boxes(data,w,h){
  const q=new Int32Array(w*h), found=[]
  for(let i=0;i<data.length;i++){
    if(data[i]<.3) continue
    let count=1,sum=data[i],x=w,y=h,r=0,b=0
    data[i]=0
    q[0]=i
    for(let j=0;j<count;j++){
      const p=q[j],cx=p%w,cy=(p/w)|0
      x=Math.min(x,cx);y=Math.min(y,cy);r=Math.max(r,cx+1);b=Math.max(b,cy+1)
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
        const v=p+dy*w+dx
        if(cx+dx>=0 && cx+dx<w && data[v]>=.3){sum+=data[v];data[v]=0;q[count++]=v}
      }
    }
    if(b-y>=3 && r-x>=3 && sum/count>.5 && count>10)found.push({x,y,r,b})
  }
  const lines=[]
  for(const a of found.sort((a,b)=>a.x-b.x)){
    const t=lines.find(t=>Math.abs(t.b+t.y-a.b-a.y)<Math.max(t.b-t.y,a.b-a.y)*.85 &&
      a.x-t.r<1.45*Math.max(t.b-t.y,a.b-a.y))
    if(!t)lines.push(a)
    else {t.y=Math.min(t.y,a.y);t.b=Math.max(t.b,a.b);t.r=Math.max(t.r,a.r)}
  }
  for(const t of lines){
    const margin=.7*(t.r-t.x)*(t.b-t.y)/(t.r-t.x+t.b-t.y)
    t.x=Math.max(0,(t.x-margin)/w); t.y=Math.max(0,(t.y-margin)/h)
    t.r=Math.min(1,(t.r+margin)/w); t.b=Math.min(1,(t.b+margin)/h)
  }
  const rows=[]
  for(const t of lines.sort((a,b)=>a.y-b.y)){
    const row=rows.find(([u])=>Math.abs((t.y+t.b-u.y-u.b)/2)<.46*Math.max(t.b-t.y,u.b-u.y))
    if(row)row.push(t)
    else rows.push([t])
  }
  return rows.flatMap(row=>row.sort((a,b)=>a.x-b.x))
}
// Recover omitted spaces on high-contrast mixed-language lines. Map gaps to CTC
// token boundaries; keep original punctuation and never substitute characters.
function spaced(tokens, pixels, width) {
  if(!tokens.some(t=>/\p{Script=Han}/u.test(t.c)))return tokens.map(t=>t.c).join('')
  const h=48, left=new Uint8Array(width)
  for(let x=0;x<width;x++)for(let y=2;y<h-2;y++){
    const i=y*width+x
    if((pixels[i]+pixels[width*h+i]+pixels[2*width*h+i])/3<.05)left[x]++
  }
  // Ignore uniform dark or noisy backgrounds.
  if(left.filter(n=>n>h*.82).length>width*.1)return tokens.map(t=>t.c).join('')
  const gaps=[]
  for(let x=0;x<width;){
    if(left[x]){x++;continue}
    const a=x
    while(x<width && !left[x])x++
    if(a && x<width && x-a>=8)gaps.push({x:(a+x)/2,w:x-a})
  }
  for(const gap of gaps){
    const i=tokens.findIndex(t=>t.x>gap.x)
    if(i<=0)continue
    const a=tokens[i-1],b=tokens[i]
    if(!/[a-zA-Z0-9$]/.test(a.c+b.c)||!/[a-zA-Z0-9\u4e00-\u9fff]/.test(a.c)||
      !/[a-zA-Z0-9$\u4e00-\u9fff]/.test(b.c))continue
    if(gap.w>=(/[一-鿿]/u.test(a.c+b.c)?9:12) && b.x-a.x>=12 && gap.w<36)b.space=true
  }
  return tokens.map(t=>(t.space?' ':'')+t.c).join('')
}
async function recognize(image){
  const {width:W,height:H}=image
  const scale=Math.min(1024/Math.max(W,H),2)
  const size=x=>Math.max(32,Math.round(x*scale/32)*32)
  const map=await infer(detector,input(image,0,0,W,H,size(W),size(H)))
  const areas=boxes(map.data,map.dims[3],map.dims[2])
  if(areas.length>450) throw Error('文字过多，请分段截图')
  const result=[]
  for(const t of areas) {
    const w=(t.r-t.x)*W,h=(t.b-t.y)*H
    const width=Math.max(16,Math.min(2304,Math.round(48*w/h)))
    const tensor=input(image,t.x*W,t.y*H,w,h,width,48)
    const {dims,data}=await infer(reader,tensor)
    const n=dims[2]
    if(n!==labels.length)throw Error('模型与字典不匹配')
    const tokens=[]
    let score=0,count=0,last=0
    for(let offset=0;offset<data.length;offset+=n){
      let k=0
      for(let i=1;i<n;i++)if(data[offset+i]>data[offset+k])k=i
      if(k && k!==last){tokens.push({c:labels[k],x:(offset/n+.5)*width/dims[1]});score+=data[offset+k];count++}
      last=k
    }
    const text=spaced(tokens,tensor.data,width)
    if(text.trim() && score/count>=.5)result.push({...t,text:text.trim(),score:score/count})
  }
  return result
}
// Only the inference copy is masked. The preview still uses the original file.
function maskImage(bitmap,regions){
  if(!regions?.length)return bitmap
  const {width:w,height:h}=bitmap,copy=new OffscreenCanvas(w,h)
  const ctx=copy.getContext('2d')
  ctx.drawImage(bitmap,0,0)
  ctx.fillStyle='white'
  for(const a of regions){
    const x=Math.floor(a.x*w),y=Math.floor(a.y*h)
    ctx.fillRect(x,y,Math.ceil(a.r*w)-x,Math.ceil(a.b*h)-y)
  }
  return copy
}
self.onmessage=async({data})=>{
  const start=performance.now()
  try{
    if(data.init){await initialize(data.init);postMessage({ready:true});return}
    const bitmap=await createImageBitmap(data.file)
    try{postMessage({lines:await recognize(maskImage(bitmap,data.regions)),ms:performance.now()-start})}
    finally{bitmap.close()}
  }catch(e){postMessage({error:String(e.message||e)})}
}
