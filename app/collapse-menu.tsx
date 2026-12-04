'use client'
import {useState} from 'react'
import {ChevronLeft, ChevronRight} from 'lucide-react'
import {Button} from '@/components/ui/button'

export function CollapseMenu(){
  const [collapsed,setCollapsed]=useState(false)
  return <Button className="collapse-menu" type="button" size="icon-sm" variant="ghost" data-collapsed={collapsed} aria-expanded={!collapsed} aria-label={collapsed?'ขยายเมนู':'ย่อเมนู'} onClick={()=>setCollapsed(!collapsed)}>{collapsed?<ChevronRight/>:<ChevronLeft/>}</Button>
}
