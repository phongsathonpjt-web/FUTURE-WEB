'use client'
import {useEffect,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Maximize2,Minimize2} from 'lucide-react'
export function ExpandStock(){
  const [expanded,setExpanded]=useState(false)
  useEffect(()=>{
    if(!expanded)return
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setExpanded(false)}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[expanded])
  return <Button type="button" variant="secondary" aria-pressed={expanded} data-stock-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?<Minimize2/>:<Maximize2/>}{expanded?'ออกจากเต็มจอ':'เต็มจอ'}</Button>
}
