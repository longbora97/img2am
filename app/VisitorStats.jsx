'use client'

import {useEffect, useState} from 'react'
import {Users, Images} from 'lucide-react'

export default function VisitorStats(){
  const [stats,setStats]=useState(null)
  useEffect(()=>{
    let pending=false
    const controller=new AbortController()
    async function refresh(){
      if(document.hidden || pending)return
      pending=true
      try {
        const res=await fetch('/api/stats',{method:'POST',signal:controller.signal})
        if(res.status===204) clearInterval(timer)
        setStats(res.status===200?await res.json():null)
      } catch {
        if(!controller.signal.aborted)setStats(null)
      } finally {pending=false}
    }
    const timer=setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    refresh()
    return ()=>{
      clearInterval(timer)
      controller.abort()
      document.removeEventListener('visibilitychange',refresh)
    }
  },[])
  if(!stats)return null
  return <div className="visitors">
    <div><Users/><b>{stats.total.toLocaleString()}</b> Visitors</div>
    <div title="Active in the last two minutes"><i/><b>{stats.online.toLocaleString()}</b> Online</div>
    <div><Images/><b>{stats.converted.toLocaleString()}</b> Images converted</div>
  </div>
}
