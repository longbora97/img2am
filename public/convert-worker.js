// One dedicated worker per job releases WASM memory when the job finishes.
const limit = 40_000_000
function check(width,height){
  if(width*height>limit) throw new RangeError('pixel limit')
}

async function decodeHeic(bytes){
  importScripts('/codecs/heif.js')
  const codec=await self.libheif()
  await codec.ready
  const decoder=new codec.HeifDecoder()
  const image=decoder.decode(bytes)[0]
  const width=image.get_width(),height=image.get_height()
  check(width,height)
  const canvas=new OffscreenCanvas(width,height)
  const pixels=new ImageData(width,height)
  await new Promise((resolve,reject)=>image.display(pixels,result=>result?resolve():reject()))
  canvas.getContext('2d').putImageData(pixels,0,0)
  return new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())
}

self.onmessage=async ({data:{file,settings}})=>{
  let error='Could not load the image tools. Refresh and retry.'
  try{
    const m=await import('/codecs/magick.js')
    await m.initializeImageMagick(new URL('/codecs/magick.wasm',self.location.href))
    const params=new URLSearchParams(settings)
    const preview=params.has('preview')
    const format=params.get('format').toUpperCase().replace(/^JPG$/,'JPEG')
    const quality=Number(params.get('quality'))
    error='Could not decode this image. Check its format and dimensions.'
    let bytes=new Uint8Array(await file.arrayBuffer())
    if(['heic','heix','hevc','hevx','mif1','msf1'].includes(String.fromCharCode(...bytes.slice(8,12)))){
      bytes=await decodeHeic(bytes)
    }
    const info=m.MagickImageInfo.create(bytes)
    check(info.width,info.height)
    m.ImageMagick.read(bytes,img=>{
      check(img.width,img.height)
      error='Could not encode this image. Try a smaller image or another format.'
      img.autoOrient()
      img.strip()
      if(preview){
        if(Math.max(img.width,img.height)>1600)img.resize(1600,1600)
      }else{
        if(params.get('enhance')==='true'){
          img.normalize()
          img.sharpen(0,1)
          img.modulate(new m.Percentage(100),new m.Percentage(110))
        }
        if(format==='JPEG'||format==='BMP'){
          img.backgroundColor=m.MagickColors.White
          img.alpha(m.AlphaAction.Remove)
        }
        if(format==='ICO'){
          img.resize(256,256)
          img.extent(new m.MagickGeometry(256,256),m.Gravity.Center,m.MagickColors.Transparent)
        }
        img.quality=quality||(format==='AVIF'?70:95)
        if(quality&&(format==='PNG'||format==='GIF')){
          const options=new m.QuantizeSettings()
          options.colors=Math.max(4,Math.round(quality*2.56))
          img.quantize(options)
        }
        if(quality&&format==='TIFF')img.settings.compression=m.CompressionMethod.JPEG
      }
      img.write(format,output=>{
        const blob=new Blob([output],{type:preview?'image/png':'application/octet-stream'})
        self.postMessage({blob})
      })
    })
  }catch(e){
    if(e?.message==='pixel limit')error='Image exceeds 40 megapixels. Resize it first.'
    self.postMessage({error})
  }
}