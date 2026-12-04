'use client'
import {useState} from 'react'
import {Plus,Trash2} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'

export type CatalogCourse={id:number,name:string,subject:string,hours:number,price:number}
export type SelectedCourse={course:number,hours:number,price:number,discount:number}
type CourseLine={key:string,subject:string,course:number,initial?:SelectedCourse}
export function CoursePicker({courses,initial}:{courses:CatalogCourse[],initial:SelectedCourse[]}){
  const blank=(key:string):CourseLine=>({key,subject:'',course:0})
  const [lines,setLines]=useState<CourseLine[]>(()=>initial.length?initial.map(row=>({
    key:'old-'+row.course,subject:courses.find(c=>c.id===row.course)?.subject||'',course:row.course,initial:row
  })):[blank('first')])
  const subjects=[...new Set(courses.map(c=>c.subject))]
  function choose(key:string,subject:string,course:number){
    setLines(old=>old.map(row=>row.key!==key?row:{key,subject,course}))
  }
  return <div className="course-picker"><h3>รายการคอร์สที่สมัคร</h3>
    {lines.map((line,index)=>{
      const choices=courses.filter(c=>c.subject===line.subject&&!lines.some(other=>other.key!==line.key&&other.course===c.id))
      const selected=choices.find(c=>c.id===line.course)
      return <div className="course-box" key={line.key}><div className="pending-head"><strong>วิชาที่ {index+1}{line.subject?' · '+line.subject:''}</strong>
        {lines.length>1&&<Button type="button" variant="ghost" size="sm" onClick={()=>setLines(lines.filter(row=>row.key!==line.key))}><Trash2/>ลบออก</Button>}</div>
        <fieldset><legend>เลือกวิชา *</legend><div className="subject-options">{subjects.map(subject=>{
          const available=courses.filter(c=>c.subject===subject&&!lines.some(other=>other.key!==line.key&&other.course===c.id))
          return <Button key={subject} type="button" disabled={!available.length} variant="outline" data-subject={subject} aria-pressed={subject===line.subject}
            onClick={()=>choose(line.key,subject,available.length===1?available[0].id:0)}>{subject}</Button>
        })}</div></fieldset>
        {line.subject&&<label>คอร์สเรียน<select aria-label={'คอร์สเรียน วิชาที่ '+(index+1)} required value={line.course||''} onChange={e=>choose(line.key,line.subject,Number(e.target.value))}><option value="">เลือกคอร์สเรียน</option>{choices.map(c=><option key={c.id} value={c.id}>{c.name} · {c.hours} ชม.</option>)}</select></label>}
        {selected&&<div key={selected.id}><input type="hidden" name="course" data-course-name={selected.name} value={selected.id}/>
          <p>{selected.name} · {line.initial?.hours??selected.hours} ชม. · {((line.initial?.price??selected.price)/100).toLocaleString('th-TH')} บาท</p>
          <details><summary>ปรับชั่วโมง / ราคา / ส่วนลด</summary><div className="adjust-course">
            <label>จำนวนชั่วโมง<Input name={'hours'+selected.id} type="number" min=".01" step="any" required defaultValue={line.initial?.hours??selected.hours}/></label>
            <label>ค่าเรียน (บาท)<Input name={'price'+selected.id} type="number" min="0" step=".01" required defaultValue={(line.initial?.price??selected.price)/100}/></label>
            <label>ส่วนลดรายวิชา (บาท)<Input name={'discount'+selected.id} type="number" min="0" step=".01" defaultValue={(line.initial?.discount??0)/100}/></label>
          </div></details></div>}
      </div>
    })}
    {courses.length===0?<p>ยังไม่มีคอร์สในทะเบียนคอร์สเรียน</p>:<Button type="button" variant="outline" disabled={lines.some(l=>!l.course)||lines.length>=courses.length} onClick={()=>setLines([...lines,blank(crypto.randomUUID())])}><Plus/>เพิ่มวิชา</Button>}
  </div>
}
