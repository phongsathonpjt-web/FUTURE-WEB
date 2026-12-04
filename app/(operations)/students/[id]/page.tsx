import {LedgerTable} from '@/components/ui/ledger-table'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {FormDialog} from '@/components/ui/form-dialog'
import {WorkspaceTabs} from '@/components/ui/workspace-tabs'
import {requireMenu} from '@/lib/auth'
import {Shell} from '@/app/school-shell'
import {schoolDb} from '@/lib/school/server'
import {initLessons} from '@/lib/school/lessons'
import {enrollmentHistory,today} from '@/lib/school/billing'
import {saveSchool} from '../../actions'

export default async function Profile({params}:{params:Promise<{id:string}>}){
  const user=await requireMenu('students'),db=schoolDb(),id=Number((await params).id)
  const person=db.prepare('SELECT * FROM school_people WHERE id=?').get(id)
  if(!person)notFound()
  const history=enrollmentHistory(db,id)
  const fields=[['name','ชื่อ–นามสกุล'],['nickname','ชื่อเล่น'],['grade','ระดับชั้น'],['guardian','ผู้ปกครอง'],['phone','เบอร์ติดต่อ'],['notes','หมายเหตุ']]
  const lines=db.prepare('SELECT l.*,b.status FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE b.person=? ORDER BY l.id DESC').all(id)
  const panels=[{id:'info',title:'ข้อมูล',body:<dl className="profile-data">{fields.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{String(person[key]||'—')}</dd></div>)}</dl>},
    {id:'status',title:'สถานะการเรียน',body:<>{history.map(event=><p key={event.day}>{event.day} · {event.state}</p>)}{!history.length&&<p>ยังไม่มีประวัติเปลี่ยนสถานะ</p>}</>},
    {id:'courses',title:'คอร์ส',body:<div className="ledger-wrap"><LedgerTable><thead><tr>{['คอร์ส','สถานะ','วันเริ่ม','วันสิ้นสุด','ชั่วโมงคงเหลือ / ทั้งหมด'].map(text=><th key={text}>{text}</th>)}</tr></thead><tbody>{lines.map(l=><tr key={String(l.id)}><td>{String(l.name)}</td><td>{l.status==='paid'?(l.finish&&String(l.finish)<today()?'จบแล้ว':'กำลังเรียน'):l.status==='cancelled'?'ยกเลิก':'รอชำระ'}</td><td>{String(l.start||'รอเริ่ม')}</td><td>{String(l.finish||'รอเริ่ม')}</td><td>{Number(l.hours)-Number(l.used)} / {String(l.hours)}</td></tr>)}{!lines.length&&<tr><td colSpan={5}>ยังไม่มีคอร์ส</td></tr>}</tbody></LedgerTable></div>}]
  if(user.grants.includes('schedule')){
    initLessons(db)
    const lessons=db.prepare('SELECT e.*,l.subject FROM lessons e JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill WHERE b.person=? ORDER BY e.day,e.time').all(id)
    const statuses:Record<string,string>={attended:'เข้าเรียนแล้ว',cancelled:'ยกเลิก',review:'ต้องตรวจ',waiting:'รอวันใหม่',forfeit:'หมดสิทธิ์ชดเชย',planned:'จองแล้ว'}
    for(const [tab,title] of [['schedule','ตาราง'],['history','ประวัติเรียน']]){
      const subset=lessons.filter(e=>tab==='schedule'?e.state==='planned'&&String(e.day)>=today():e.state!=='planned'||String(e.day)<today())
      panels.push({id:tab,title,body:<><Button asChild variant="outline"><Link href={'/schedule?person='+id+'#person'}>เปิดตารางรายคน</Link></Button>{subset.map(e=><p key={String(e.id)}>{String(e.day)} · {String(e.time)} · {String(e.subject)} · {String(e.hours)} ชม. · {statuses[String(e.state)]||String(e.state)}</p>)}{!subset.length&&<p>ยังไม่มีรายการเรียนในส่วนนี้</p>}</>})
    }
  }
  if(user.grants.includes('payments')){
    const bills=db.prepare('SELECT * FROM school_bills WHERE person=? ORDER BY id DESC').all(id)
    const receipts=db.prepare('SELECT p.id,p.date,p.received FROM school_payments p JOIN school_bills b ON b.id=p.bill WHERE b.person=? ORDER BY p.id DESC').all(id)
    panels.push({id:'receipts',title:'ใบเสร็จ',body:<><Button asChild><Link href={'/payments?person='+id}>เปิดบิลใหม่</Link></Button><h3>บิลค่าเรียน</h3>{bills.map(b=><p key={String(b.id)}><Link href={'/payments/invoice/'+b.id}>INV-{b.id}</Link> · {Number(b.total)/100} บาท</p>)}<h3>ประวัติใบเสร็จรับเงิน</h3>{receipts.map(r=><p key={String(r.id)}><Link href={'/payments/receipt/'+r.id}>RC-{r.id}</Link> · {String(r.date)} · รับครั้งนี้ {Number(r.received)/100} บาท</p>)}{!receipts.length&&<p>ยังไม่มีใบเสร็จรับเงิน</p>}</>})
  }
  if(user.grants.includes('appointments')){
    const appointments=db.prepare('SELECT * FROM school_appointments WHERE person=? ORDER BY day DESC').all(id)
    panels.push({id:'appointments',title:'นัดทดสอบ',body:<>{appointments.map(a=><p key={String(a.id)}>{String(a.day)} · {String(a.subjects)} · {String(a.status)}</p>)}{!appointments.length&&<p>ยังไม่มีนัดทดสอบ</p>}</>})
  }
  return <Shell user={user} title="นักเรียน" heading={String(person.name)} subtitle={[person.student_no?String(person.student_no).padStart(3,'0'):'รอออกเลขนักเรียน',history.at(-1)?.state??'รอชำระครบ',person.registered].filter(Boolean).join(' · ')}
    headingAction={<div className="pay-toolbar"><Button asChild variant="outline"><Link href="/students">กลับทะเบียนนักเรียน</Link></Button><FormDialog title="แก้ไขข้อมูลติดต่อ" primary><form action={saveSchool.bind(null,'students')}><input type="hidden" name="id" value={id}/><input type="hidden" name="state" value="auto"/>{fields.map(([key,label])=><label key={key}>{label}<Input name={key} defaultValue={String(person[key]||'')} required={['name','phone'].includes(key)}/></label>)}<Button>บันทึก</Button></form></FormDialog></div>}>
    <section><WorkspaceTabs label="ประวัตินักเรียน" items={panels}/></section></Shell>
}
