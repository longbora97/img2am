// Keep uploads below Vercel's default request limit, including previews.
const threshold=4*1024*1024
let queue=Promise.resolve()
function local(file,settings,signal){
  const result=queue.then(()=>new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(signal.reason)
    const worker=new Worker('/convert-worker.js')
    function finish(error,blob){
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      worker.terminate()
      if(error)reject(new Error(error))
      else resolve(blob)
    }
    const abort=()=>finish('Cancelled')
    const timer=setTimeout(()=>finish('Conversion timed out. Try a smaller image.'),180000)
    signal?.addEventListener('abort',abort)
    worker.onmessage=({data})=>finish(data.error,data.blob)
    worker.onerror=()=>finish('Image tools unavailable. Refresh and retry.')
    worker.postMessage({file,settings})
  }))
  queue=result.catch(()=>{})
  return result
}

export async function processImage(file,settings,signal){
  if(file.size<=threshold){
    let response
    try{
      response=await fetch('/api/convert?'+settings,{method:'POST',body:file,signal})
      if(response.ok){
        const blob=await response.blob()
        const expected=Number(response.headers.get('x-image-size'))
        if(blob.size&&(!expected||blob.size===expected))return blob
      }
    }catch{
      if(signal?.aborted)throw signal.reason
    }
    if(response?.status===422)throw new Error('Unsupported or damaged image, or over 40 megapixels.')
  }
  const blob=await local(file,settings,signal)
  if(!new URLSearchParams(settings).has('preview')){
    fetch('/api/stats',{method:'POST',headers:{'X-Local-Conversion':'1'},keepalive:true}).catch(()=>{})
  }
  return blob
}