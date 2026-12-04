import Link from 'next/link'
import {notFound} from 'next/navigation'
import {requireMenu} from '@/lib/auth'
import {Shell} from '@/app/school-shell'
import {schoolDb} from '@/lib/school/server'
import {enrollmentHistory,today} from '@/lib/school/billing'
import {saveSchool} from '../../actions'
export default async function Profile({params}:{params:Promise<{id:string}>}){
 const user=await requireMenu('students'),db=schoolDb(),id=Number((await params).id)
 const person=db.prepare('SELECT * FROM school_people WHERE id=?').get(id);if(!person)notFound()
 const history=enrollmentHistory(db,id)
 const fields=[['name','ชื่อ–นามสกุล'],['nickname','ชื่อเล่น'],['grade','ระดับชั้น'],['guardian','ผู้ปกครอง'],['phone','เบอร์ติดต่อ'],['notes','หมายเหตุ']]
 const lines=db.prepare('SELECT l.*,b.status FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE b.person=? ORDER BY l.id DESC').all(id)
 return <Shell user={user} title="นักเรียน"><h2>{String(person.name)}</h2><p>{person.student_no?String(person.student_no).padStart(3,'0'):'รอออกเลขนักเรียน'} · {history.at(-1)?.state??'รอชำระครบ'} · {String(person.registered||'ยังไม่ยืนยันการสมัคร')}</p>
 <details><summary>แก้ไขข้อมูลติดต่อ</summary><form action={saveSchool.bind(null,'students')}><input type="hidden" name="id" value={id}/><input type="hidden" name="state" value="auto"/>{fields.map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={String(person[key]||'')} required={['name','phone'].includes(key)}/></label>)}<button>บันทึก</button></form></details>
 <section><h2>ประวัติสถานะการเรียน</h2>{history.map(event=><p key={event.day}>{event.day} · {event.state}</p>)}</section>
 <section><h2>ประวัติคอร์สและชั่วโมง</h2>{lines.map(l=><p key={String(l.id)}>{String(l.name)} · {l.status==='paid'?(l.finish&&String(l.finish)<today()?'จบแล้ว':'กำลังเรียน'):l.status==='cancelled'?'ยกเลิก':'รอชำระ'} · {String(l.start||'รอเริ่ม')} – {String(l.finish||'รอเริ่ม')} · คงเหลือ {Number(l.hours)-Number(l.used)} / {String(l.hours)} ชั่วโมง</p>)}</section>
 {user.grants.includes('payments')&&<section><h2>บิลและใบเสร็จ</h2><Link href={'/payments?person='+id}>เปิดบิลใหม่</Link>{db.prepare('SELECT * FROM school_bills WHERE person=? ORDER BY id DESC').all(id).map(b=><p key={String(b.id)}><Link href={'/payments/invoice/'+b.id}>INV-{b.id}</Link> · {Number(b.total)/100} บาท</p>)}</section>}
 {user.grants.includes('appointments')&&<section><h2>ประวัตินัดทดสอบ</h2>{db.prepare('SELECT * FROM school_appointments WHERE person=? ORDER BY day DESC').all(id).map(a=><p key={String(a.id)}>{String(a.day)} · {String(a.subjects)} · {String(a.status)}</p>)}</section>}
 </Shell>
}
