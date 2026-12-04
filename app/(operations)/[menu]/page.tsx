import {LedgerTable} from '@/components/ui/ledger-table'
import {SummaryStrip} from '@/components/ui/summary-strip'
import {FormDialog} from '@/components/ui/form-dialog'
import { Input as UiInput } from "@/components/ui/input"
import { Button as UiButton } from "@/components/ui/button"
import {Payments} from '../payments/Payments'
import {Shell} from '@/app/school-shell'
import {slotChoices} from '@/lib/school/lessons'
import Link from 'next/link'
import {notFound} from 'next/navigation'

import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {today} from '@/lib/school/billing'
import {saveSchool} from '../actions'
import './operations.css'

const labels:Record<string,string>={students:'นักเรียน',appointments:'นัดทดสอบ',courses:'คอร์สเรียน',payments:'รับชำระเงิน'}
const subjectNames=['คณิตศาสตร์','ภาษาอังกฤษ','ภาษาไทย','วิทยาศาสตร์']
const baht=(n:unknown)=>new Intl.NumberFormat('th-TH',{minimumFractionDigits:2}).format(Number(n)/100)
function Field({name,label,type='text',required=false,value}:{name:string,label:string,type?:string,required?:boolean,value?:string}){return <label>{label}<UiInput name={name} type={type} required={required} defaultValue={value} step={type==='number'?'any':undefined}/></label>}
function PersonFields(){return <><Field name="name" label="ชื่อ–นามสกุล"/><Field name="nickname" label="ชื่อเล่น"/><Field name="grade" label="ระดับชั้น"/><Field name="guardian" label="ผู้ปกครอง"/><Field name="phone" label="เบอร์ติดต่อ" type="tel"/></>}
export default async function Operations({params,searchParams}:{params:Promise<{menu:string}>,searchParams:Promise<Record<string,string|undefined>>}){
 const {menu}=await params;if(!Object.hasOwn(labels,menu))notFound()
 const user=await requireMenu(menu)
 const q=await searchParams, db=schoolDb(), save=saveSchool.bind(null,menu)
 if(menu==='payments')return <Payments user={user} q={q}/>
 const people=db.prepare('SELECT * FROM school_people ORDER BY name').all()
 const search=(q.search||'').trim().toLowerCase()
 const filteredPeople=people.filter(p=>[p.name,p.nickname,p.phone,String(p.student_no??'').padStart(3,'0')].some(value=>String(value).toLowerCase().includes(search)))
 const courses=db.prepare('SELECT * FROM school_courses ORDER BY id DESC').all().filter(c=>!search||[c.name,c.subject].some(v=>String(v).toLowerCase().includes(search)))
 const appointments=menu==='appointments'?db.prepare('SELECT a.*,p.name,p.phone FROM school_appointments a JOIN school_people p ON p.id=a.person ORDER BY day DESC,id DESC').all():[]
  const selectedDay=q.day&&/^\d{4}-\d{2}-\d{2}$/.test(q.day)?q.day:today()
 const filteredAppointments=appointments.filter(a=>(!q.status||a.status===q.status)&&(!q.month||String(a.day).startsWith(q.month))&&(!search||[a.name,a.phone,a.subjects].some(v=>String(v).toLowerCase().includes(search))))
 const slots=menu==='appointments'?slotChoices(db,selectedDay):[]
 const personSelect=<label>นักเรียนหรือผู้สมัคร<select name="person" defaultValue={q.person||''} required={menu==='payments'}><option value="">{menu==='appointments'?'กรอกข้อมูลผู้สนใจใหม่':'เลือกผู้สมัคร'}</option>{people.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</select></label>
 const actions:Record<string,React.ReactNode>={students:<FormDialog wide primary title="เพิ่มผู้สมัครโดยตรง" trigger="＋ เพิ่มผู้สมัครโดยตรง" ><form action={save}><PersonFields/><Field name="notes" label="หมายเหตุ"/><UiButton>บันทึกผู้สมัคร</UiButton></form></FormDialog>,
courses:<FormDialog wide primary title="เพิ่มคอร์สเรียน" trigger="＋ เพิ่มคอร์สเรียน" ><form action={save}><Field name="name" label="ชื่อคอร์ส" required/><label>วิชา<select name="subject">{subjectNames.map(s=><option key={s}>{s}</option>)}</select></label><Field name="hours" label="จำนวนชั่วโมง" type="number" required/><Field name="price" label="ค่าเรียน (บาท)" type="number" required/><Field name="days" label="อายุแพ็กเกจ (วัน)" type="number" value="60" required/><Field name="start" label="วันเริ่มสำหรับรอบตายตัว" type="date"/><Field name="finish" label="วันจบรอบตายตัว" type="date"/><UiButton>บันทึกคอร์ส</UiButton></form></FormDialog>,
appointments:<FormDialog wide primary title="สร้างนัดทดสอบ" trigger="＋ สร้างนัดทดสอบ" initialOpen={Boolean(q.day)}><form action={save}>{personSelect}<PersonFields/><input type='hidden' name='day' value={selectedDay}/><label>รอบวันที่ {selectedDay}<select name='slot' required>{slots.map(r=><option key={r.time}>{r.time}</option>)}</select></label>{!slots.length&&<p>ไม่มีรอบเปิดสำหรับวันที่เลือก</p>}{subjectNames.map(s=><label key={s}><input type="checkbox" name="subject" value={s}/>{s}</label>)}<Field name="notes" label="หมายเหตุ"/><UiButton>บันทึกนัด</UiButton></form></FormDialog>}
 const descriptions:Record<string,string>={students:"ทะเบียนนักเรียน คอร์สเรียน ชั่วโมงคงเหลือ และประวัติใบเสร็จรับเงิน",courses:"จัดการวิชาหลักและคอร์สเรียน",appointments:"บันทึกและติดตามวันนัดทดสอบระดับก่อนสมัครเรียน พร้อมเบอร์ติดต่อผู้ปกครอง"}
 return <Shell user={user} title={labels[menu]} subtitle={descriptions[menu]} headingAction={actions[menu]}><div className="school-ops">{q.error&&<p role="alert">{q.error}</p>}
 {menu==='students'&&<><form className="payment-filters" method="get"><Field name="search" label="ค้นหานักเรียน" value={q.search}/><UiButton variant="outline">ค้นหา</UiButton></form><h2>ทะเบียนและผู้สมัครรอชำระครบ</h2><div className="ledger-wrap"><LedgerTable><thead><tr>{["รหัสนักเรียน","ชื่อ–นามสกุล","ชื่อเล่น","ระดับชั้น","ผู้ปกครอง","โทรศัพท์","จัดการ"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{filteredPeople.map(p=><tr key={String(p.id)}><td>{p.student_no?String(p.student_no).padStart(3,"0"):"รอชำระครบ"}</td><td><Link href={"/students/"+p.id}>{String(p.name)}</Link></td><td>{String(p.nickname)}</td><td>{String(p.grade)}</td><td>{String(p.guardian)}</td><td>{String(p.phone)}</td><td><Link href={"/students/"+p.id}>เปิดประวัติ</Link> {user.grants.includes("payments")&&<Link href={"/payments?person="+p.id}>เปิดบิล</Link>}</td></tr>)}{!filteredPeople.length&&<tr><td colSpan={7}>ไม่พบรายชื่อนักเรียน</td></tr>}</tbody></LedgerTable></div></>}
 {menu==='courses'&&<><form method="get" className="payment-filters"><Field name="search" label="ค้นหาคอร์สเรียน" value={q.search}/><UiButton variant="outline">ค้นหา</UiButton></form><div className="ledger-wrap"><LedgerTable><thead><tr>{["รหัสคอร์ส","ชื่อคอร์สเรียน","วิชา","จำนวนชั่วโมง","ราคาเริ่มต้น","จัดการ"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{courses.map(c=><tr key={String(c.id)}><td>{c.id}</td><td>{String(c.name)}</td><td>{String(c.subject)}</td><td>{c.hours}</td><td>{baht(c.price)}</td><td><FormDialog title={String(c.name)} trigger="รายละเอียด"><p>{String(c.subject)} · {c.hours} ชั่วโมง · {baht(c.price)} บาท</p><p>{c.finish?String(c.start)+" – "+String(c.finish):"อายุแพ็กเกจ "+c.days+" วัน"}</p></FormDialog></td></tr>)}{!courses.length&&<tr><td colSpan={6}>ยังไม่มีคอร์สเรียน</td></tr>}</tbody></LedgerTable></div></>}
 {menu==='appointments'&&<><SummaryStrip items={[["นัดวันนี้",appointments.filter(a=>a.day===today()).length+" นัด"],["รอนัดตั้งแต่วันนี้",appointments.filter(a=>a.status==='รอนัดทดสอบ'&&String(a.day)>=today()).length+" นัด"],["ทดสอบแล้ว",appointments.filter(a=>a.status==='ทดสอบแล้ว').length+" นัด"]]}/><form className="payment-filters" method="get"><Field name="search" label="ค้นหานัดทดสอบ" value={q.search}/><Field name="month" label="กรองเดือน" type="month" value={q.month}/><label>สถานะ<select name="status" defaultValue={q.status}><option value="">ทุกสถานะ</option>{['รอนัดทดสอบ','ทดสอบแล้ว','ไม่มาตามนัด','ยกเลิก'].map(text=><option key={text}>{text}</option>)}</select></label><UiButton>ค้นหา</UiButton></form><form method='get'><Field name='day' label='ดูรอบเปิดของวันที่' type='date' value={selectedDay}/><UiButton>แสดงรอบ</UiButton></form><div className="ledger-wrap"><LedgerTable><thead><tr>{["วันและเวลานัด","นักเรียน","วิชาที่ทดสอบ","เบอร์ผู้ปกครอง","สถานะ","จัดการ"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{filteredAppointments.map(a=><tr key={String(a.id)}><td>{String(a.day)} · {String(a.slot)}</td><td>{String(a.name)}</td><td>{String(a.subjects)}</td><td>{String(a.phone)}</td><td><span className="method-pill">{String(a.status)}</span></td><td><FormDialog title={"แก้ไขนัดทดสอบ · "+a.name} trigger="แก้ไข"><form action={save}><input type="hidden" name="id" value={String(a.id)}/><Field name="day" type="date" label="วันที่" value={String(a.day)}/><Field name="slot" label="รอบ" value={String(a.slot)}/><label>สถานะ<select name="status" defaultValue={String(a.status)}>{['รอนัดทดสอบ','ทดสอบแล้ว','ไม่มาตามนัด','ยกเลิก'].map(s=><option key={s}>{s}</option>)}</select></label><Field name="notes" label="หมายเหตุ" value={String(a.notes)}/><UiButton>บันทึก</UiButton></form></FormDialog>{a.status==="ทดสอบแล้ว"&&user.grants.includes("payments")&&<Link href={"/payments?person="+a.person+"&appointment="+a.id}>ซื้อคอร์ส</Link>}</td></tr>)}{!filteredAppointments.length&&<tr><td colSpan={6}>ยังไม่มีนัดทดสอบ</td></tr>}</tbody></LedgerTable></div></>}

 </div></Shell>
}
