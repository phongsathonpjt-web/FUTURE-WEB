import Link from 'next/link'
import {requireMenu} from '@/lib/auth'
import {Shell} from '@/app/school-shell'
import {schoolDb} from '@/lib/school/server'
import {today} from '@/lib/school/billing'
import {period,history,initInventory,stockView} from '@/lib/school/inventory'
import {WORKSHEET_SUBJECTS,WORKSHEET_LEVELS,worksheetCode,type WorksheetSubject} from '@/lib/school/inventory-catalog'
import {submitStock} from './actions'

export default async function Page({searchParams}:{searchParams:Promise<{month?:string,subject?:string,level?:string,error?:string,saved?:string}>}){
  const user=await requireMenu('stock'),q=await searchParams,db=schoolDb()
  initInventory(db)
  const month=q.month&&/^20\d\d-(0[1-9]|1[0-2])$/.test(q.month)?q.month:today().slice(0,7)
  const state=period(db,month),version=Number(state.version),closed=!!state.stock_closed
  const subject=WORKSHEET_SUBJECTS.includes(q.subject as WorksheetSubject)?q.subject as WorksheetSubject:WORKSHEET_SUBJECTS[0]
  const levels=WORKSHEET_LEVELS[subject],level=levels.includes(q.level??'')?q.level!:levels[0]
  const all=stockView(db,month),visible=all.filter(r=>r.subject===subject&&r.level===level),missing=all.filter(r=>r.issued>0&&r.counted===null)
  const fields=Object.entries({month,version,subject,level}).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)
  return <Shell user={user} title="สต็อกแบบฝึกหัด">
    <form><label>เดือน<input type="month" name="month" defaultValue={month} required/></label><label>วิชา<select name="subject" defaultValue={subject}>{WORKSHEET_SUBJECTS.map(s=><option key={s}>{s}</option>)}</select></label><label>ระดับ<select name="level" defaultValue={level}>{levels.map(l=><option key={l}>{l}</option>)}</select></label><button>แสดงสต็อก</button></form>
    {q.error&&<p role="alert">{q.error}</p>}{q.saved&&<p role="status">บันทึกแล้ว</p>}
    <Link href={'/stock/export?month='+month}>ดาวน์โหลดสต็อก Excel</Link>
    <p>{closed?'ปิดเดือนแล้ว':'เปิดตรวจนับ'} · เบิกจากรายงาน {all.reduce((n,r)=>n+r.issued,0)} เล่ม · รอนับ {missing.length} ชุด</p>
    {missing.length>0&&<details><summary>ชุดที่ต้องนับก่อนปิดเดือน</summary>{missing.map(r=><p key={r.key}>{r.subject} · {worksheetCode(r.subject,r.level,r.set_code)}</p>)}</details>}
    <div style={{overflowX:'auto'}}><table><thead><tr>{['ชุด','ยกมา','รับเข้ารวม','เบิกจากรายงาน','นับปลายเดือน','ใช้จริง','ผลต่างจากยอดเบิก','คงเหลือ'].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{visible.map(item=><tr key={item.key}><th>{worksheetCode(item.subject,item.level,item.set_code)}</th><td>{item.opening}</td>
      <td>{closed?item.received:<form action={submitStock}>{fields}<input type="hidden" name="task" value="received"/><input type="hidden" name="item" value={item.key}/><input aria-label={'ยอดรับเข้ารวม '+item.key} type="number" name="quantity" min="0" required defaultValue={item.received}/><button>บันทึก</button></form>}</td>
      <td>{item.issued}</td><td>{!closed&&item.issued>0?<form action={submitStock}>{fields}<input type="hidden" name="task" value="counted"/><input type="hidden" name="item" value={item.key}/><input aria-label={'นับปลายเดือน '+item.key} type="number" name="quantity" min="0" required defaultValue={item.counted??''}/><button>บันทึก</button></form>:item.counted??'—'}</td>
      <td>{item.actual??'—'}</td><td>{item.difference??'—'}</td><td>{item.closing}</td></tr>)}</tbody></table></div>
    <form action={submitStock}>{fields}<input type="hidden" name="task" value={closed?'reopen':'close'}/>{closed&&<label>เหตุผลเปิดรอบ<input name="reason" required/></label>}<button>{closed?'เปิดรอบเพื่อแก้ไข':'ปิดเดือนสต็อก'}</button></form>
    <details><summary>ประวัติการแก้ไข</summary>{history(db,month,'stock').map(a=><details key={String(a.id)}><summary>{String(a.time)} UTC · {String(a.actor)} · {({received:'รับเข้า',counted:'ตรวจนับ',close:'ปิดเดือน',reopen:'เปิดรอบ'})[String(a.action)]} {String(a.reason)}</summary><p>ก่อนแก้</p><pre>{String(a.prior)}</pre><p>หลังแก้</p><pre>{String(a.updated)}</pre></details>)}</details>
  </Shell>
}
