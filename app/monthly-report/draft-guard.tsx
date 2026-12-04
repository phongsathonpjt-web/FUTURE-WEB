'use client'
import {useEffect,useState,type ReactNode} from 'react'

export function DraftGuard({children}:{children:ReactNode}){
  const [warning,setWarning]=useState('')
  useEffect(()=>{
    function leave(event:BeforeUnloadEvent){
      if(document.querySelector('form[data-dirty="yes"]'))event.preventDefault()
    }
    window.addEventListener('beforeunload',leave)
    return ()=>window.removeEventListener('beforeunload',leave)
  },[])
  return <div onFocusCapture={event=>{
    const dirty=event.currentTarget.querySelector<HTMLFormElement>('form[data-dirty="yes"]')
    const next=event.target.closest('form[data-editor]')
    if(dirty && next && dirty!==next){
      setWarning('กรุณาบันทึกรายวิชาที่กำลังแก้ไขก่อนเริ่มแก้รายวิชาถัดไป')
      dirty.closest('details')?.setAttribute('open','')
      dirty.querySelector<HTMLElement>('button:last-child')?.focus()
    }
  }} onSubmitCapture={event=>{
    const form=event.target
    if(!(form instanceof HTMLFormElement))return
    const other=Array.from(event.currentTarget.querySelectorAll('form[data-dirty="yes"]')).find(f=>f!==form)
    if(other){
      event.preventDefault()
      setWarning('มีรายวิชาที่แก้ไขค้างอยู่ กรุณาบันทึกร่างทีละรายวิชาก่อนยืนยันหรือเปลี่ยนเดือน')
      other.scrollIntoView({block:'center'})
    }else{
      setWarning('')
    }
  }}>{warning&&<p role="alert">{warning}</p>}{children}</div>
}
