'use client'
import {Dialog} from 'radix-ui'
import {X} from 'lucide-react'
import {Button} from './button'
import {useState,type ReactNode} from 'react'

export function FormDialog({title,trigger,children,initialOpen=false,primary=false,wide=false}:
  {title:string,trigger?:string,children:ReactNode,initialOpen?:boolean,primary?:boolean,wide?:boolean}){
  const [open,setOpen]=useState(initialOpen)
  return <Dialog.Root open={open} onOpenChange={setOpen}><Dialog.Trigger asChild>
    <Button type="button" variant={primary?'default':'outline'}>{trigger??title}</Button>
  </Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="form-overlay"/><Dialog.Content className={'form-dialog'+(wide?' wide':'')} aria-describedby={undefined}>
    <header><Dialog.Title>{title}</Dialog.Title><Dialog.Close asChild><Button type="button" variant="ghost" size="icon" aria-label="ปิดหน้าต่าง"><X/></Button></Dialog.Close></header>
    <div className="form-dialog-body" onSubmit={event=>{if(!event.defaultPrevented)setTimeout(()=>setOpen(false),0)}}>{children}</div>
  </Dialog.Content></Dialog.Portal></Dialog.Root>
}
