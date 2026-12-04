'use client'
import {Tabs} from 'radix-ui'
import type {ReactNode} from 'react'

export function WorkspaceTabs({label,items}:{label:string,items:{id:string,title:string,body:ReactNode}[]}){
  return <Tabs.Root defaultValue={items[0]?.id} className="workspace-tabs"><Tabs.List aria-label={label}>
    {items.map(item=><Tabs.Trigger key={item.id} value={item.id}>{item.title}</Tabs.Trigger>)}
  </Tabs.List>{items.map(item=><Tabs.Content key={item.id} value={item.id}>{item.body}</Tabs.Content>)}</Tabs.Root>
}
