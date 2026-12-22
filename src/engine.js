// build.py prepends the manifest. Only public engine fragments go into Cache Storage.
function unpack64(text){
  const raw=atob(text), bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes.buffer
}
const cache=new Map()
function load(name){
  if(!cache.has(name)){
    const promise=window.packed ? Promise.resolve(unpack64(window.packed[name])) :
      fetch(new URL('data/'+name,location.href)).then(res=>{
        if(!res.ok)throw Error('无法加载 '+name)
        return res.arrayBuffer()
      })
    cache.set(name,promise.catch(e=>{cache.delete(name);throw e}))
  }
  return cache.get(name)
}

const fragments=new Map()
const workers=[]
const abortError=()=>new DOMException('已停止','AbortError')
function check(signal){if(signal.aborted)throw abortError()}
async function valid(bytes,digest,size){
  if(bytes.byteLength!==size)return false
  if(!globalThis.crypto?.subtle)return !!window.packed
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')===digest
}

// Abort a stalled transfer, but allow slow connections that keep making progress.
async function fetchPart(url,size,signal,report,attempt){
  const controller=new AbortController(), cancel=()=>controller.abort()
  let timer
  const touch=()=>{clearTimeout(timer);timer=setTimeout(cancel,12000)}
  signal.addEventListener('abort',cancel,{once:true})
  touch()
  try{
    const res=await fetch(url,{signal:controller.signal,cache:attempt?'reload':'default'})
    if(!res.ok)throw Error('HTTP '+res.status)
    const reader=res.body.getReader(),buf=new Uint8Array(size)
    let received=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      touch()
      if(received+value.length>size)throw Error('文件大小异常')
      buf.set(value,received);received+=value.length
      report(received)
    }
    if(received!==size)throw Error('下载不完整')
    return buf.buffer
  }catch(e){
    if(controller.signal.aborted)throw Error('连续 12 秒未收到数据')
    throw e
  }finally{
    clearTimeout(timer);signal.removeEventListener('abort',cancel)
  }
}
async function getPart([digest,size],storage,signal,report){
  if(fragments.has(digest))return fragments.get(digest)
  const name='parts/'+digest+'.bin'
  if(window.packed){
    const bytes=unpack64(window.packed[name])
    if(!await valid(bytes,digest,size))throw Error('离线包损坏，请重新下载')
    return bytes
  }
  const url=new URL('data/'+name,location.href).href
  if(storage){
    try{
      const cached=await storage.match(url)
      if(cached){
        const bytes=await cached.arrayBuffer()
        if(await valid(bytes,digest,size))return bytes
        await storage.delete(url)
      }
    }catch{} // Private browsing and low disk space can disable the optional cache.
  }
  for(let attempt=0;attempt<3;attempt++){
    check(signal)
    try{
      const bytes=await fetchPart(url,size,signal,n=>report(n,attempt),attempt)
      if(!await valid(bytes,digest,size))throw Error('文件校验失败')
      if(storage)storage.put(url,new Response(bytes)).catch(()=>{})
      return bytes
    }catch(e){
      check(signal)
      if(attempt===2||navigator.onLine===false){
        const why=navigator.onLine===false?'网络已断开':e instanceof TypeError?'网络连接失败':e.message
        throw Error(why)
      }
      report(0,attempt+1)
      await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)))
    }
  }
}
async function downloadEngine(signal,report){
  if(!globalThis.WebAssembly||!globalThis.Worker||!globalThis.OffscreenCanvas||
     !globalThis.createImageBitmap||!globalThis.DecompressionStream)
    throw Error('此浏览器缺少本地识别功能，请用新版 Edge 或 Chrome 打开')
  if(!window.packed&&!globalThis.crypto?.subtle)throw Error('请使用 HTTPS 或 localhost 打开页面')
  let storage
  if(!window.packed){try{storage=await caches.open('yingxu-ocr-parts-v1')}catch{}}
  const queue=Object.values(bundle).flat(),total=queue.reduce((n,[,size])=>n+size,0)
  const progress=new Map(), retries=new Map()
  const read=async()=>{
    while(queue.length){
      check(signal)
      const part=queue.shift(),[digest,size]=part
      const update=(n,attempt=0)=>{
        progress.set(digest,n);retries.set(digest,attempt)
        report({received:[...progress.values()].reduce((a,b)=>a+b,0),total,
          retry:Math.max(...retries.values()),left:queue.length})
      }
      try{
        const bytes=await getPart(part,storage,signal,update)
        check(signal)
        fragments.set(digest,bytes);update(size)
      }catch(e){
        check(signal)
        throw Error('引擎下载中断 · '+e.message+'。已完成的分块会保留，请重试。')
      }
    }
  }
  await Promise.all(Array.from({length:4},read))
}
let assets
async function decodeEngine(signal){
  if(assets)return assets
  const data={}
  for(const [name,parts] of Object.entries(bundle)){
    check(signal)
    const gzip=new Blob(parts.map(([id])=>fragments.get(id)))
    const stream=gzip.stream().pipeThrough(new DecompressionStream('gzip'))
    const bytes=await new Response(stream).arrayBuffer()
    if(name.endsWith('.onnx')){
      // Reverse the byte grouping in compact_weights.
      const source=new Uint8Array(bytes),raw=new Uint8Array(bytes.byteLength)
      let offset=0
      for(let k=0;k<4;k++)for(let i=k;i<raw.length;i+=4)raw[i]=source[offset++]
      data[name]=raw.buffer
    }else data[name]=bytes
  }
  check(signal)
  assets=data
  fragments.clear()
  return data
}

function run(worker,payload,signal){
  return new Promise((resolve,reject)=>{
    const finish=(fn,value)=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker.onmessage=worker.onerror=worker.onmessageerror=null
      fn(value)
    }
    const cancel=()=>finish(reject,abortError())
    const timer=setTimeout(()=>finish(reject,Error('处理超时')),payload.init?30000:90000)
    signal.addEventListener('abort',cancel,{once:true})
    worker.onmessage=({data})=>data.error?finish(reject,Error(data.error)):finish(resolve,data)
    worker.onerror=e=>finish(reject,Error(e.message||'无法启动后台线程'))
    worker.onmessageerror=()=>finish(reject,Error('读取后台结果失败'))
    try{worker.postMessage(payload)}catch(e){finish(reject,e)}
  })
}
async function createWorker(signal){
  check(signal)
  const url=URL.createObjectURL(new Blob([assets['ort.wasm.min.js'],'\n',assets['worker.js']],{type:'text/javascript'}))
  let worker
  try{
    worker=new Worker(url)
    await run(worker,{init:{wasm:assets['ort.wasm'],module:assets['ort.mjs'],det:assets['det.onnx'],
      rec:assets['rec.onnx'],keys:assets['keys.txt']}},signal)
    check(signal)
    workers.push(worker)
    return worker
  }catch(e){
    worker?.terminate()
    check(signal)
    console.error(e)
    const detail=/timeout|超时/i.test(e.message)?'启动超时':/simd|WebAssembly|wasm/i.test(e.message)?
      '浏览器未能启动 WebAssembly':'后台线程或模型初始化失败'
    throw Error('引擎已下载，'+detail+'。请关闭其他占用内存的页面后重试，或用新版 Edge / Chrome。')
  }finally{URL.revokeObjectURL(url)}
}
function stopWorkers(){for(const w of workers.splice(0))w.terminate()}
