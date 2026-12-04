'use client'
import { Input as UiInput } from "@/components/ui/input"
import { Button as UiButton } from "@/components/ui/button"
import {useState,useRef} from 'react'
import type {ReportRow} from '@/lib/school/inventory'
import {submitReport} from './actions'
export function Editor({month,version,person,subject,initial,rows,levels}:{month:string,version:number,person:number,subject:string,initial:string,rows:ReportRow[],levels:string[]}){
  const blank=(id:string)=>({id,level:initial,result:'',qty:null,note:''})
  const [entries,setEntries]=useState<(Omit<ReportRow,'qty'>&{qty:number|null})[]>(rows.length?rows:[blank('base')])
  const form=useRef<HTMLFormElement>(null)
  function markDirty(){if(form.current)form.current.dataset.dirty='yes'}
  return <form action={submitReport} ref={form} data-editor onChange={markDirty}>
    {Object.entries({month,version,person,subject,task:'save'}).map(([key,value])=><input type="hidden" key={key} name={key} value={value}/>)}
    {entries.map((r,i)=><fieldset key={r.id}><legend>บรรทัด {i+1}</legend>
      <input type="hidden" name="row" value={r.id}/>
      <label>ระดับเริ่มต้น<select name={'level-'+r.id} defaultValue={r.level}><option value="">เลือกระดับ</option>{levels.map(l=><option key={l}>{l}</option>)}</select></label>
      <label>ผลการเรียน / ชุดสุดท้าย<UiInput name={'result-'+r.id} defaultValue={r.result} maxLength={300}/></label>
      <label>จำนวนชุด<UiInput type="number" min="0" max="20" required name={'qty-'+r.id} defaultValue={r.qty??''}/></label>
      <label>หมายเหตุ<UiInput name={'note-'+r.id} defaultValue={r.note} maxLength={2000}/></label>
      {entries.length>1&&<UiButton variant="outline" type="button" onClick={()=>{markDirty();setEntries(entries.filter(e=>e.id!==r.id))}}>ลบบรรทัด</UiButton>}
    </fieldset>)}
    <UiButton variant="outline" type="button" onClick={()=>{markDirty();setEntries([...entries,blank(crypto.randomUUID())])}}>เพิ่มบรรทัด</UiButton>
    <UiButton>บันทึกร่างรายวิชา</UiButton>
  </form>
}
