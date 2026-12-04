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
function Field({name,label,type='text',required=false,value}:{name:string,label:string,type?:string,required?:boolean,value?:string}){return <label>{label}<input name={name} type={type} required={required} defaultValue={value} step={type==='number'?'any':undefined}/></label>}
function PersonFields(){return <><Field name="name" label="ชื่อ–นามสกุล"/><Field name="nickname" label="ชื่อเล่น"/><Field name="grade" label="ระดับชั้น"/><Field name="guardian" label="ผู้ปกครอง"/><Field name="phone" label="เบอร์ติดต่อ" type="tel"/></>}
export default async function Operations({params,searchParams}:{params:Promise<{menu:string}>,searchParams:Promise<Record<string,string|undefined>>}){
 const {menu}=await params;if(!Object.hasOwn(labels,menu))notFound()
 const user=await requireMenu(menu)
 const q=await searchParams, db=schoolDb(), save=saveSchool.bind(null,menu)
 const people=db.prepare('SELECT * FROM school_people ORDER BY name').all()
 const courses=db.prepare('SELECT * FROM school_courses ORDER BY id DESC').all()
 const appointments=menu==='appointments'?db.prepare('SELECT a.*,p.name FROM school_appointments a JOIN school_people p ON p.id=a.person ORDER BY day DESC,id DESC').all():[]
  const selectedDay=q.day&&/^\d{4}-\d{2}-\d{2}$/.test(q.day)?q.day:today()
 const slots=menu==='appointments'?slotChoices(db,selectedDay):[]
 const personSelect=<label>นักเรียนหรือผู้สมัคร<select name="person" defaultValue={q.person||''} required={menu==='payments'}><option value="">{menu==='appointments'?'กรอกข้อมูลผู้สนใจใหม่':'เลือกผู้สมัคร'}</option>{people.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</select></label>
 return <Shell user={user} title={labels[menu]}><div className="school-ops">{q.error&&<p role="alert">{q.error}</p>}
 {menu==='students'&&<><details><summary>เพิ่มผู้สมัครโดยตรง</summary><form action={save}><PersonFields/><Field name="notes" label="หมายเหตุ"/><button>บันทึกผู้สมัคร</button></form></details><h2>ทะเบียนและผู้สมัครรอชำระครบ</h2>{people.map(p=><details key={String(p.id)}><summary>{p.student_no?String(p.student_no).padStart(3,'0'):'รอชำระครบ'} · {String(p.name)}</summary><Link href={'/students/'+p.id}>เปิดประวัตินักเรียน</Link><p>{String(p.nickname)} · {String(p.grade)} · ผู้ปกครอง {String(p.guardian)} · {String(p.phone)}</p><p>{String(p.notes)}</p><Link href={'/payments?person='+p.id}>เปิดบิลให้ผู้สมัคร</Link></details>)}</>}
 {menu==='courses'&&<><details><summary>เพิ่มคอร์สเรียน</summary><form action={save}><Field name="name" label="ชื่อคอร์ส" required/><label>วิชา<select name="subject">{subjectNames.map(s=><option key={s}>{s}</option>)}</select></label><Field name="hours" label="จำนวนชั่วโมง" type="number" required/><Field name="price" label="ค่าเรียน (บาท)" type="number" required/><Field name="days" label="อายุแพ็กเกจ (วัน)" type="number" value="60" required/><Field name="start" label="วันเริ่มสำหรับรอบตายตัว" type="date"/><Field name="finish" label="วันจบรอบตายตัว" type="date"/><button>บันทึกคอร์ส</button></form></details>{courses.map(c=><article key={String(c.id)}><strong>{String(c.name)}</strong><p>{String(c.subject)} · {String(c.hours)} ชั่วโมง · {baht(c.price)} บาท</p></article>)}</>}
 {menu==='appointments'&&<><form method='get'><Field name='day' label='ดูรอบเปิดของวันที่' type='date' value={selectedDay}/><button>แสดงรอบ</button></form><details open={Boolean(q.day)}><summary>สร้างนัดทดสอบ</summary><form action={save}>{personSelect}<PersonFields/><input type='hidden' name='day' value={selectedDay}/><label>รอบวันที่ {selectedDay}<select name='slot' required>{slots.map(r=><option key={r.time}>{r.time}</option>)}</select></label>{!slots.length&&<p>ไม่มีรอบเปิดสำหรับวันที่เลือก</p>}{subjectNames.map(s=><label key={s}><input type="checkbox" name="subject" value={s}/>{s}</label>)}<Field name="notes" label="หมายเหตุ"/><button>บันทึกนัด</button></form></details>{appointments.map(a=><details key={String(a.id)}><summary>{String(a.day)} · {String(a.slot)} · {String(a.name)} · {String(a.status)}</summary><p>{String(a.subjects)}</p><form action={save}><input type="hidden" name="id" value={String(a.id)}/><Field name="day" type="date" label="วันที่" value={String(a.day)}/><Field name="slot" label="รอบ" value={String(a.slot)}/><label>สถานะ<select name="status" defaultValue={String(a.status)}>{['รอนัดทดสอบ','ทดสอบแล้ว','ไม่มาตามนัด','ยกเลิก'].map(s=><option key={s}>{s}</option>)}</select></label><Field name="notes" label="หมายเหตุ" value={String(a.notes)}/><button>บันทึก</button></form>{a.status==='ทดสอบแล้ว'&&<Link href={'/payments?person='+a.person+'&appointment='+a.id}>ซื้อคอร์สจากนัดนี้</Link>}</details>)}</>}
 {menu==='payments'&&<Payments q={q} appointmentAccess={user.grants.includes('appointments')}/>}
 </div></Shell>
}
