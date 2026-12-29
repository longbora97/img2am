import sharp from 'sharp'
import { after } from 'next/server'
import { configured, recordConversion } from '../../stats'
import bmp from 'bmp-js'
import toIcon from 'png-to-ico'
import { formats, maxSize } from '../../formats'

const pixels = 40000000
const checkSize = (w,h) => {
  if (!(w > 0 && h > 0 && w*h <= pixels)) throw Error('Invalid dimensions')
}

async function decode(buffer) {
  if (buffer.readUInt32LE() === 65536) {
    // Use the largest icon entry, either embedded PNG or 32-bit DIB.
    const count = buffer.readUInt16LE(4)
    if (!count || count > 256) throw Error()
    let best = 6
    for (let i=6; i<6+16*count; i+=16)
      if ((buffer[i] || 256) > (buffer[best] || 256)) best=i
    const start=buffer.readUInt32LE(best+12)
    buffer=buffer.subarray(start,start+buffer.readUInt32LE(best+8))
    if (buffer.readUInt32LE()===40 && buffer.readUInt16LE(14)===32) {
      const width=buffer.readUInt32LE(4), height=buffer.readUInt32LE(8)/2
      checkSize(width,height)
      const data=buffer.subarray(40,40+width*height*4)
      for(let i=0;i<data.length;i+=4) { const red=data[i+2]; data[i+2]=data[i]; data[i]=red }
      return sharp(data,{raw:{width,height,channels:4}}).flip()
    }
  }
  if (buffer.toString('ascii',0,2)==='BM') {
    checkSize(buffer.readUInt32LE(18),Math.abs(buffer.readInt32LE(22)))
    if(buffer.readUInt32LE(30)!==0 || ![1,4,8,16,24,32].includes(buffer.readUInt16LE(28))) throw Error()
    const {width,height,data}=bmp.decode(buffer)
    data.swap32()
    // bmp-js leaves the unused alpha byte at zero on opaque bitmaps.
    for(let i=3;i<data.length;i+=4) data[i]=255
    return sharp(data,{raw:{width,height,channels:4}}).removeAlpha()
  }
  if (/^(heic|heix|hevc|hevx|mif1)$/.test(buffer.toString('ascii',8,12))) {
    const heic=(await import('heic-decode')).default
    const images=await heic.all({buffer})
    try {
      checkSize(images[0].width,images[0].height)
      const {width,height,data}=await images[0].decode()
      return sharp(Buffer.from(data),{raw:{width,height,channels:4}})
    } finally {images.dispose()}
  }
  return sharp(buffer,{limitInputPixels:pixels}).autoOrient()
}

async function encode(img,fmt,q) {
  const quality=q || 95
  switch(fmt) {
    case 'JPEG': case 'JPG': return img.flatten({background:'white'}).jpeg({quality,mozjpeg:!!q}).toBuffer()
    case 'WebP': return img.webp({quality}).toBuffer()
    case 'PNG': return img.png({palette:!!q,quality,compressionLevel:9}).toBuffer()
    case 'GIF': return img.gif({colours:q?Math.max(4,Math.round(q*2.56)):256}).toBuffer()
    case 'AVIF': return img.avif({quality:q || 70}).toBuffer()
    case 'TIFF': return img.tiff({compression:q?'jpeg':'lzw',quality}).toBuffer()
    case 'ICO': return toIcon(await img.resize(256,256,{fit:'contain',background:'#0000'}).png().toBuffer())
    case 'BMP': {
      const {data,info}=await img.flatten({background:'white'}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
      return bmp.encode({...info,data:data.swap32()}).data
    }
  }
}

export async function POST(request) {
  const params=new URL(request.url).searchParams
  const fmt=params.get('format')
  const q=Number(params.get('quality'))
  if (!formats.includes(fmt) || !Number.isInteger(q) || q<0 || q>100) return new Response(null,{status:400})
  try {
    const chunks=[]
    let length=0
    for await(const chunk of request.body) {
      length+=chunk.length
      if(length>maxSize) return new Response(null,{status:413})
      chunks.push(chunk)
    }
    const img=await decode(Buffer.concat(chunks))
    if(params.get('preview')==='1'){
      const thumbnail=await img.resize(1600,1600,{fit:'inside',withoutEnlargement:true}).png().toBuffer()
      return imageResponse(thumbnail,'image/png')
    }
    if(params.get('enhance')==='true') img.normalise().sharpen({sigma:1}).modulate({saturation:1.1})
    const output=await encode(img,fmt,q)
    if(configured()) after(recordConversion)
    return imageResponse(output,'application/octet-stream')
  } catch {
    return new Response('Unsupported or damaged image, or over 40 megapixels.',{status:422})
  }
}

function imageResponse(output,type){
  // Stream large results, including files expanded by changing format.
  let offset=0
  const stream=new ReadableStream({
    pull(controller){
      const chunk=output.subarray(offset,offset+64*1024)
      controller.enqueue(chunk)
      offset+=chunk.length
      if(offset>=output.length)controller.close()
    }
  })
  return new Response(stream,{headers:{'Content-Type':type,'Cache-Control':'no-store','X-Image-Size':String(output.length)}})
}
