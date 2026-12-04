'use client'
import {LedgerTable} from '@/components/ui/ledger-table'
import {useCallback,useEffect,useRef,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {feeForPreview,saveSchool} from '../actions'

const save=saveSchool.bind(null,'payments')
const money=(amount:number)=>(amount/100).toLocaleString('th-TH',{minimumFractionDigits:2})
const modes=[['full','ชำระเต็มจำนวน'],['deposit','จ่ายมัดจำ / จองตาราง'],['open','ลงคอร์สไว้ก่อน']]
const methods=[['transfer','โอนเงิน'],['cash','เงินสด'],['card','บัตร +3%']]

function readFields(form:HTMLFormElement){
  const data=new FormData(form)
  const text=(key:string)=>String(data.get(key)??'')
  const cents=(key:string)=>Math.round(Number(text(key))*100)
  const lines=data.getAll('course').map(value=>{
    const id=String(value)
    const input=form.querySelector<HTMLInputElement>('input[name="course"][value="'+id+'"]')
    return {id,name:input?.dataset.courseName||id,hours:text('hours'+id),price:cents('price'+id),discount:cents('discount'+id)}
  })
  const promo=form.querySelector<HTMLSelectElement>('select[name=promotion]')?.selectedOptions[0]
  return {student:form.querySelector<HTMLSelectElement>('select[name=person]')?.selectedOptions[0]?.text??'',
    person:Number(text('person')),date:text('date'),lines,mode:text('mode'),method:text('method'),
    books:cents('books'),discount:cents('discount')+Number(promo?.dataset.value||0),deposit:cents('deposit')}
}

function calculate(fields:ReturnType<typeof readFields>,fee:number){
  const tuition=fields.lines.reduce((n,line)=>n+line.price,0)
  const lineDiscount=fields.lines.reduce((n,line)=>n+line.discount,0)
  const total=tuition-lineDiscount-fields.discount+fields.books+fee
  const received=fields.mode==='open'?0:fields.mode==='deposit'?fields.deposit:total
  const card=fields.method==='card'?Math.round(received*.03):0
  return {...fields,fee,tuition,lineDiscount,total,received,card}
}
type Summary=ReturnType<typeof calculate>

function Totals({summary}:{summary:Summary|null}){
  const rows=[['ค่าเรียนรวม',summary?.tuition],['ส่วนลดรายวิชา',summary?.lineDiscount],['ส่วนลดเพิ่มเติม / โปรโมชั่น',summary?.discount],
    ['ค่าแรกเข้า',summary?.fee],['ค่าหนังสือ',summary?.books],['ค่าชาร์จบัตรเครดิต',summary?.card]] as const
  return <div className="bill-totals"><dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value===undefined?'—':money(value)}</dd></div>)}</dl>
    <div className="bill-received" aria-live="polite"><span>ยอดรับชำระ</span><strong>{summary?'฿'+money(summary.received+summary.card):'—'}</strong></div></div>
}

export function BillForm({children,initialDate}:{children:React.ReactNode,initialDate:string}){
  const form=useRef<HTMLFormElement>(null)
  const feeCache=useRef<{key:string,value:Promise<number>}|null>(null)
  const revision=useRef(0)
  const [mode,setMode]=useState('full'),[method,setMethod]=useState('transfer')
  const [summary,setSummary]=useState<Summary|null>(null),[review,setReview]=useState<Summary|null>(null)
  const [error,fail]=useState(''),[busy,setBusy]=useState(false)
  const refresh=useCallback(async()=>{
    if(!form.current)return
    const current=++revision.current,fields=readFields(form.current)
    if(!fields.person||!fields.date||!fields.lines.length){setSummary(null);return}
    const key=fields.person+'|'+fields.date
    try{
      if(feeCache.current?.key!==key)feeCache.current={key,value:feeForPreview(fields.person,fields.date)}
      const fee=await feeCache.current.value
      if(revision.current===current)setSummary(calculate(fields,fee))
    }catch{
      if(revision.current===current){feeCache.current=null;setSummary(null)}
    }
  },[])
  useEffect(()=>{const frame=requestAnimationFrame(()=>void refresh());return ()=>cancelAnimationFrame(frame)},[refresh])
  async function inspect(){
    const el=form.current
    if(!el||!el.reportValidity())return
    const fields=readFields(el)
    if(!fields.lines.length){fail('กรุณาเลือกคอร์สอย่างน้อยหนึ่งรายการ');return}
    setBusy(true)
    try{
      const verified=calculate(fields,await feeForPreview(fields.person,fields.date))
      if(verified.total<=0||fields.lines.some(line=>line.discount>line.price)||fields.mode==='deposit'&&(verified.received<=0||verified.received>=verified.total))throw Error('ตรวจสอบค่าเรียน ส่วนลด และยอดมัดจำ')
      fail('');setReview(verified)
    }catch(e){fail(e instanceof Error?e.message:'ตรวจยอดไม่ได้ กรุณาลองอีกครั้ง')}finally{setBusy(false)}
  }
  return <form ref={form} action={save} onClick={()=>requestAnimationFrame(()=>void refresh())} onChange={()=>requestAnimationFrame(()=>void refresh())} onSubmit={e=>{if(!review){e.preventDefault();void inspect()}}}>
    <div hidden={!!review}><div className="bill-layout"><div className="bill-fields">{children}</div>
      <aside className="settlement-panel"><h3>สรุปยอดชำระ</h3><Totals summary={summary}/>
        <fieldset><legend>รูปแบบการรับชำระ</legend><div className="dialog-actions">{modes.map(([key,title])=><label key={key}><span><input type="radio" name="mode" value={key} checked={mode===key} onChange={()=>setMode(key)}/> {title}</span></label>)}</div></fieldset>
        {mode==='deposit'&&<label>ยอดมัดจำ (บาท)<Input name="deposit" type="number" min=".01" step=".01" required/></label>}
        {mode!=='open'&&<fieldset><legend>วิธีชำระเงิน *</legend><div className="method-options">{methods.map(([key,title])=><label key={key}><input className="sr-only" type="radio" name="method" checked={key===method} value={key} onChange={()=>setMethod(key)}/>{title}</label>)}</div></fieldset>}
        <label>วันที่ลงคอร์ส / รับเงิน *<Input type="date" name="date" required defaultValue={initialDate}/></label>
        {error&&<p role="alert">{error}</p>}<Button disabled={busy}>{busy?'กำลังตรวจยอด…':'ตรวจบิลก่อนยืนยัน'}</Button>
      </aside></div></div>
    {review&&<><h2>ตรวจบิลก่อนยืนยัน</h2><p>{review.student} · {review.date}</p>
      <LedgerTable><thead><tr><th>คอร์ส</th><th>ชั่วโมง</th><th>ค่าเรียนหลังส่วนลด</th></tr></thead><tbody>{review.lines.map(line=><tr key={line.id}><td>{line.name}</td><td>{line.hours}</td><td>{money(line.price-line.discount)}</td></tr>)}</tbody></LedgerTable>
      <Totals summary={review}/><p>ยอดสุทธิ {money(review.total)} บาท · คงเหลือ {money(review.total-review.received)} บาท</p>
      <input type="hidden" name="reviewTotal" value={review.total/100}/>
      <div className="dialog-actions"><Button type="button" variant="outline" onClick={()=>setReview(null)}>กลับไปแก้ไข</Button><Button>ยืนยันรายการ</Button></div></>}
  </form>
}
