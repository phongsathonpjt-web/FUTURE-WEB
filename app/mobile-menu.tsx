'use client'
import {useState} from 'react'
import { Dialog } from 'radix-ui'
import { Menu, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function MobileMenu({children}:{children:React.ReactNode}) {
  const [open,setOpen]=useState(false)
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild><Button variant="outline" size="icon" className="mobile-menu" aria-label="เปิดเมนูหลัก"><Menu/></Button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="drawer-overlay"/><Dialog.Content aria-describedby={undefined} className="drawer" onClick={e=>{if(e.target instanceof Element&&e.target.closest("nav a"))setOpen(false)}}>
      <div className="drawer-heading"><Dialog.Title>เมนูหลัก</Dialog.Title>
        <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="ปิดเมนู"><X/></Button></Dialog.Close>
      </div>{children}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>
}
