'use client'
import { useState, useRef, useEffect } from 'react'
import { Moon,Sun,CircleHelp,Upload,ChevronDown,Sparkles,Minimize2,ArrowRightLeft,ShieldCheck,Layers,UserRoundCheck,X,Download,FileArchive,LoaderCircle,Image as Picture,Plus } from 'lucide-react'
import {formats,maxSize} from './formats'
import {processImage} from './processImage'
import {Check,ZoomIn} from 'lucide-react'
import VisitorStats from './VisitorStats'

const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B'
function FormatPicker({value,onChange,disabled}){
  const [open,setOpen]=useState(false)
  const [above,setAbove]=useState(false)
  const root=useRef(),trigger=useRef(),options=useRef([])
  useEffect(()=>{
    if(!open)return
    options.current[formats.indexOf(value)].focus()
    function outside(e){if(!root.current.contains(e.target))setOpen(false)}
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[open,value])
  function toggle(){
    const box=trigger.current.getBoundingClientRect()
    setAbove(innerHeight-box.bottom<200&&box.top>200)
    setOpen(!open)
  }
  function close(){
    setOpen(false)
    trigger.current.focus()
  }
  function navigate(e,i){
    if(e.key==='Escape')return close()
    const target={ArrowDown:i+3,ArrowUp:i-3,ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:formats.length-1}[e.key]
    if(target===undefined)return
    e.preventDefault()
    options.current[target]?.focus()
  }
  return <div className="picker" ref={root} onBlur={e=>{if(!root.current.contains(e.relatedTarget))setOpen(false)}}>
    <button className="control" disabled={disabled} ref={trigger} aria-haspopup="listbox" aria-expanded={open}
      aria-controls={open?'formats':undefined} onClick={toggle}
      onKeyDown={e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();toggle()}}}>
      Convert to <span>{value}<ChevronDown/></span>
    </button>
    {open&&<div id="formats" role="listbox" aria-label="Output format" className={above?'above':''}>
      {formats.map((fmt,i)=><button type="button" role="option" aria-selected={value===fmt} key={fmt}
        ref={el=>{options.current[i]=el}} tabIndex={-1} onKeyDown={e=>navigate(e,i)}
        onClick={()=>{onChange(fmt);close()}}>{fmt}{value===fmt&&<Check/>}</button>)}
    </div>}
  </div>
}

function Thumbnail({item}){
  const dialog=useRef()
  const [open,setOpen]=useState(false)
  const [fallback,setFallback]=useState(false)
  const [src,setSrc]=useState(item.url)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    if(!fallback)return
    const controller=new AbortController()
    let preview
    async function load(){
      try{
        const blob=await processImage(item.file,'format=PNG&preview=1',controller.signal)
        if(controller.signal.aborted)return
        preview=URL.createObjectURL(blob)
        setSrc(preview)
      }catch{if(!controller.signal.aborted)setFailed(true)}
    }
    load()
    return ()=>{controller.abort();if(preview)URL.revokeObjectURL(preview)}
  },[fallback,item.file])
  return <>
    <button type="button" className="thumb" aria-label={'Preview '+item.file.name} disabled={!src||failed}
      onClick={()=>{setOpen(true);dialog.current.showModal()}}>
    {failed?<Picture aria-label="Preview unavailable"/>:src?
      <img alt={item.file.name} loading="lazy" src={src} onError={()=>{
        if(fallback)setFailed(true)
        else {setSrc(null);setFallback(true)}
      }}/>:
      <LoaderCircle className="spin"/>}
    {src&&!failed&&<span><ZoomIn/></span>}
    </button>
    <dialog ref={dialog} className="preview" aria-label="Image preview" onClose={()=>setOpen(false)}
      onClick={e=>{if(e.target===e.currentTarget)dialog.current.close()}}>
      {open&&<>
        <div className="previewBar">
          <div className="name">{item.file.name}<small>{size(item.file.size)}</small></div>
          <button autoFocus aria-label="Close preview" onClick={()=>dialog.current.close()}><X/></button>
        </div>
        <img src={src} alt={item.file.name}/>
      </>}
    </dialog>
  </>
}

function Savings({item}){
  const delta=(item.file.size-item.blob.size)/item.file.size*100
  const amount=Math.abs(delta)
  const percent=amount<0.1?'<0.1':amount>99.9&&amount<100?'>99.9':Number(amount.toFixed(1))
  return <span className={'change '+(delta>0?'saved':'')}>
    {delta===0?'Same size':percent+'% '+(delta>0?'smaller':'larger')}
  </span>
}
function save(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function Toggle({icon,label,value,set,disabled}){
  return <button className="control" role="switch" aria-checked={value} disabled={disabled} onClick={()=>set(!value)}>
    {icon}{label}<span className="switch"/>
  </button>
}

export default function Page(){
  const [dark,setDark]=useState(false),[drag,setDrag]=useState(false)
  const [files,setFiles]=useState([]),[format,setFormat]=useState('WebP')
  const [compress,setCompress]=useState(false),[enhance,setEnhance]=useState(false),[level,setLevel]=useState(20)
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState('')
  const input=useRef(),help=useRef()
  useEffect(()=>{setDark(localStorage.getItem('theme')==='dark')},[])
  const fixed=['ICO','BMP'].includes(format)
  const settings=new URLSearchParams({format,enhance,quality:compress&&!fixed?101-level:0}).toString()
  const results=files.filter(f=>f.settings===settings&&f.blob)
  const done=files.length>0&&results.length===files.length
  function add(list){
    if(busy||!list.length)return
    const next=[...files]
    let message=''
    for(const file of list){
      if(next.length>=50){message='Up to 50 images per batch.';break}
      if(file.size>maxSize||!file.size){message='Skipped empty files or files over 25 MB.';continue}
      const base=file.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')||'image'
      let name=base,i=1
      while(next.some(f=>f.name.toLowerCase()===name.toLowerCase()))name=base+' ('+(i++)+')'
      next.push({file,name,url:URL.createObjectURL(file)})
    }
    setFiles(next);setNotice(message)
  }
  function remove(item){
    setFiles(files.filter(f=>{
      if(item&&f!==item)return true
      URL.revokeObjectURL(f.url)
      return false
    }))
    setNotice('')
  }
  async function convert(){
    if(!files.length){input.current.click();return}
    setBusy(true);setNotice('')
    for(const f of files){
      if(results.includes(f))continue
      const update=values=>setFiles(old=>old.map(x=>x.name===f.name?{...x,...values}:x))
      update({loading:true,error:'',blob:null})
      try {
        const blob=await processImage(f.file,settings)
        update({blob,settings,output:f.name+'.'+format.toLowerCase(),loading:false})
      } catch (error){update({loading:false,error:error.message||'Conversion failed. Please retry.'})}
    }
    setBusy(false)
  }
  async function zip(){
    setBusy(true)
    try{
      const JSZip=(await import('jszip')).default
      const archive=new JSZip()
      results.forEach(f=>archive.file(f.output,f.blob))
      save(await archive.generateAsync({type:'blob'}),'Img2am.zip')
    }catch{setNotice('Could not create ZIP. Try downloading individually.')}
    finally{setBusy(false)}
  }
  return <div className={dark?'site dark':'site'} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true)}} onDragLeave={e=>{if(!e.relatedTarget)setDrag(false)}} onDrop={e=>{e.preventDefault();setDrag(false);add(e.dataTransfer.files)}}>
    <header><nav>
      <strong><img src="/icon.svg" alt=""/>Img<span>2am</span></strong>
      <button className="help" onClick={()=>help.current.showModal()}><CircleHelp/>How it works</button>
      <button className="theme" aria-label={dark?'Light mode':'Dark mode'} onClick={()=>{localStorage.setItem('theme',dark?'light':'dark');setDark(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
    </nav></header>
    <main>
      <h1>Image <span>Converter</span></h1>
      <p>Convert, compress, and enhance your images in seconds.</p>
      <section>
        <input ref={input} type="file" hidden multiple accept="image/*,.heic,.heif,.tif,.tiff,.avif,.ico" onChange={e=>{add(e.target.files);e.target.value=''}}/>
        {!files.length?<div className={'drop '+(drag?'over':'')} onClick={()=>input.current.click()}>
          <img className="art" src="/photos.svg" alt="" draggable="false"/>
          <h2>{drag?'Release to add images':'Drag & drop images here'}</h2>
          <div className="or">or</div>
          <button className="primary"><Upload/>Choose Images</button>
          <small>JPG, PNG, WebP, HEIC, AVIF, GIF & more <b>•</b> 25 MB per file</small>
        </div>:<div className={'queue '+(drag?'over':'')}>
          <div className="bar"><h2>{files.length} image{files.length!==1?'s':''}</h2><button disabled={busy} onClick={()=>remove()}>Clear all</button><button disabled={busy} onClick={()=>input.current.click()}><Plus/>Add more</button></div>
          <div className="list">{files.map(f=><div className="row" key={f.url}>
            <Thumbnail item={f}/>
            <div className="name">{results.includes(f)?f.output:f.file.name}
              <small>{size(f.file.size)} {results.includes(f)&&' → '+size(f.blob.size)} <em>{f.error}</em></small>
              {compress&&!fixed&&results.includes(f)&&<Savings item={f}/>}
            </div>
            {f.loading?<LoaderCircle className="spin"/>:results.includes(f)&&<button aria-label={'Download '+f.output} onClick={()=>save(f.blob,f.output)}><Download/></button>}
            <button aria-label={'Remove '+f.name} disabled={busy} onClick={()=>remove(f)}><X/></button>
          </div>)}</div>
        </div>}
        {notice&&<p role="alert">{notice}</p>}
        <div className="controls">
          <FormatPicker disabled={busy} value={format} onChange={setFormat}/>
          <Toggle icon={<Minimize2/>} label="Compress" value={!fixed&&compress} set={setCompress} disabled={busy||fixed}/>
          <Toggle icon={<Sparkles/>} label="Enhance" value={enhance} set={setEnhance} disabled={busy}/>
        </div>
        {fixed&&<small>{format} uses fixed encoding. Compression is unavailable.</small>}
        {compress&&!fixed&&<div className="compression">
          <label htmlFor="level">Compression strength <span>{level}%</span></label>
          <input id="level" disabled={busy} type="range" min="1" max="100" value={level}
            aria-valuetext={level+' percent'} onChange={e=>setLevel(Number(e.target.value))}/>
          <small>Higher strength reduces quality. Actual size changes appear after conversion.</small>
        </div>}
        {enhance&&<small>Enhance adjusts contrast, sharpness, and color saturation.</small>}
        <div className="actions" aria-live="polite">
          {!done&&<button disabled={busy} className="primary" onClick={convert}>{busy?<LoaderCircle className="spin"/>:<ArrowRightLeft/>}{busy?'Processing…':results.length?'Retry failed':'Convert Images'}</button>}
          {!!results.length&&!busy&&<button className="primary" onClick={done&&files.length===1?()=>save(results[0].blob,results[0].output):zip}>{done&&files.length===1?<><Download/>Download Image</>:<><FileArchive/>Download {done?'All':results.length} as ZIP</>}</button>}
          {done&&busy&&<span>Creating ZIP…</span>}
        </div>
      </section>
      <footer><div><ShieldCheck/>Private & secure</div><div><Layers/>Batch conversion</div><div><UserRoundCheck/>No sign-up required</div><VisitorStats/></footer>
    </main>
    <dialog ref={help}><button aria-label="Close" onClick={()=>help.current.close()}><X/></button><h2>How it works</h2>
      <p>1. Drop up to 50 images, each up to 25 MB and 40 megapixels. Inputs include JPG, PNG, WebP, GIF, AVIF, TIFF, SVG, HEIC, uncompressed BMP and common ICO files.</p>
      <p>2. Select an output format. Compression trades quality for smaller files. Enhance adds contrast, sharpness and color. Animated or multipage files use the first frame or page. JPG and BMP use white for transparency.</p>
      <p>3. Click Convert Images, then download individual results or a ZIP. Click a thumbnail to preview the image. Files over 4 MB are processed in your browser. Smaller files are processed in server memory. The app does not save your images.</p>
      <p>When statistics are enabled, a one-year cookie identifies this browser. We store a hashed identifier and last activity time to estimate visitors. Online means active in the past two minutes.</p>
    </dialog>
  </div>
}
