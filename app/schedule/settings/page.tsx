import Link from 'next/link'
import {Shell} from '../../school-shell'
import {schoolDb} from '@/lib/school/server'
import {requireMenu} from '@/lib/auth'
import {initLessons,endTime} from '@/lib/school/lessons'
import {changeCalendar} from '../actions'
const days=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์']
function remove(weekday:number,time:string,day=''){return <form action={changeCalendar}><input type="hidden" name="operation" value="remove"/><input type="hidden" name="weekday" value={weekday}/><input type="hidden" name="day" value={day}/><input type="hidden" name="time" value={time}/><button>นำรอบนี้ออก</button></form>}
const weekOptions=days.map((d,i)=><option value={i} key={i}>{d}</option>)
export default async function CalendarSettings({searchParams}:{searchParams:Promise<{saved?:string,error?:string}>}){
  const user=await requireMenu('settings'),db=schoolDb(),q=await searchParams
  initLessons(db)
  const slots=db.prepare('SELECT * FROM lesson_slots ORDER BY weekday,time').all()
  const hours=db.prepare('SELECT * FROM lesson_hours ORDER BY weekday').all()
  const extras=db.prepare('SELECT * FROM lesson_extras ORDER BY day,time').all()
  const holidays=db.prepare('SELECT * FROM lesson_holidays ORDER BY day DESC').all()
  return <Shell user={user} title="วันเปิดเรียนและรอบเวลา">
    {user.grants.includes('schedule')&&<Link href="/schedule">กลับตารางเรียน</Link>}
    {q.error&&<p role="alert">{q.error}</p>}{q.saved&&<p role="status">บันทึกแล้ว</p>}
    <div className="columns"><section><h2>เวลาเปิดโรงเรียน</h2>{hours.map(h=><p key={String(h.weekday)}>{days[Number(h.weekday)]} · {h.active?String(h.opens)+'–'+h.closes:'ปิด'}</p>)}
    <form action={changeCalendar}><input type="hidden" name="operation" value="hours"/><label>วัน<select name="weekday">{weekOptions}</select></label><label>เปิด<input name="opens" type="time" defaultValue="08:00" required/></label><label>ปิด<input name="closes" type="time" defaultValue="18:00" required/></label><label className="check"><input type="checkbox" name="active" defaultChecked/>เปิดเรียนวันนี้</label><button>บันทึกเวลาเปิด</button></form></section>
    <section><h2>รอบเรียนและนัดทดสอบ</h2>{slots.map(s=><details key={String(s.weekday)+s.time}><summary>{days[Number(s.weekday)]} {String(s.time)}–{endTime(String(s.time),Number(s.hours))} · {Number(s.capacity)} ที่เรียน</summary>{remove(Number(s.weekday),String(s.time))}</details>)}
    {extras.map(s=><details key={String(s.day)+s.time}><summary>รอบเสริม {String(s.day)} {String(s.time)} · {Number(s.capacity)} ที่เรียน</summary>{remove(new Date(String(s.day)).getUTCDay(),String(s.time),String(s.day))}</details>)}<form action={changeCalendar}><input type="hidden" name="operation" value="slot"/><label>วัน<select name="weekday">{weekOptions}</select></label><label>วันที่สำหรับรอบเสริม (เว้นว่างสำหรับรอบประจำ)<input name="day" type="date"/></label><label>เริ่มรอบ<input name="time" type="time" required/></label><label>ระยะเวลา (ชั่วโมง)<input type="number" name="hours" min="0.25" step="0.25" defaultValue="1" required/></label><label>ที่นั่งเรียน<input type="number" name="capacity" min="1" defaultValue="6" required/></label><button>เพิ่มหรือแก้ไขรอบ</button></form></section>
    <section><h2>วันหยุดโรงเรียน</h2><p>คาบที่จองจะเลื่อนไปวันเวลาเดิมในสัปดาห์ที่เปิด หากเต็มจะแสดงในรายการรอวันใหม่</p>{holidays.map(h=><details key={String(h.day)}><summary>{String(h.day)} · {String(h.reason)}</summary><form action={changeCalendar}><input type="hidden" name="operation" value="reopen"/><input type="hidden" name="day" value={String(h.day)}/><button>เปิดให้จองวันนี้อีกครั้ง</button></form></details>)}<form action={changeCalendar}><input type="hidden" name="operation" value="holiday"/><label>วันที่ปิด<input type="date" name="day" required/></label><label>เหตุผล<input name="reason" required/></label><button>เพิ่มวันหยุด</button></form></section></div>
  </Shell>
}
