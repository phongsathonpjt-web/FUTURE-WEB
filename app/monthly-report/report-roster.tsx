'use client'
import {useState,type ReactNode} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Card,CardContent} from '@/components/ui/card'

export type StudentPanel={id:number,name:string,number:number,state:string,panel:ReactNode}
export function ReportRoster({people,initial}:{people:StudentPanel[],initial:number}){
  const [id,select]=useState(initial)
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('')
  const [warning,setWarning]=useState('')
  const selected=people.find(person=>person.id===id)
  const visible=people.filter(p=>(!status||p.state===status)&&(p.name+' '+String(p.number).padStart(3,'0')).includes(search.trim()))
  function choose(next:number){
    if(next!==id&&document.querySelector('form[data-dirty="yes"]')){
      setWarning('กรุณาบันทึกร่างรายวิชาก่อนเปลี่ยนนักเรียน')
      return
    }
    setWarning('');select(next)
  }
  return <div className="report-grid"><aside><Card><CardContent className="grid gap-3">
    <Input aria-label="ค้นหานักเรียน" placeholder="ค้นชื่อ หรือรหัสนักเรียน" value={search} onChange={e=>setSearch(e.target.value)}/>
    <select aria-label="สถานะข้อมูล" value={status} onChange={e=>setStatus(e.target.value)}><option value="">ทุกสถานะ</option>{['ยังไม่กรอก','กรอกไม่ครบ','กรอกแล้ว'].map(text=><option key={text}>{text}</option>)}</select>
    <div className="report-list">{visible.map(p=><Button type="button" key={p.id} aria-pressed={p.id===id} variant={p.id===id?'secondary':'outline'} onClick={()=>choose(p.id)}><span>{String(p.number).padStart(3,'0')} · {p.name}<small className="block text-muted-foreground">{p.state}</small></span></Button>)}{!visible.length&&<small>ไม่มีรายชื่อที่ตรงกับตัวกรอง</small>}</div>
  </CardContent></Card></aside>
  <Card className="report-editor"><CardContent>{warning&&<p role="alert">{warning}</p>}{selected?<><h2>{selected.name}</h2>{selected.panel}</>:<p>เลือกนักเรียนเพื่อกรอกทุกวิชา</p>}</CardContent></Card></div>
}
