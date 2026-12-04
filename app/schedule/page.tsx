import {FormDialog} from '@/components/ui/form-dialog'
import { Input as UiInput } from "@/components/ui/input"
import { Button as UiButton } from "@/components/ui/button"
import Link from 'next/link'
import {Shell} from '../school-shell'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {today,validDate} from '@/lib/school/billing'
import {addDays,endTime,initLessons,movePreview,slotChoices} from '@/lib/school/lessons'
import {changeLesson} from './actions'
const states:Record<string,string>={planned:'จองแล้ว',attended:'เข้าเรียนแล้ว',waiting:'รอวันใหม่',review:'ต้องตรวจสอบ',cancelled:'ยกเลิก',forfeit:'หมดสิทธิ์ชดเชย'}
const scopes=[['one','เฉพาะนัดนี้'],['slot','ทั้งรอบของวันนี้'],['remaining','นัดที่เหลือของคอร์สนี้']]
type Query=Record<string,string|undefined>
function safeDay(value?:string){try{return validDate(value||'')}catch{return today()}}
function hidden(name:string,value:string|number){return <input type="hidden" name={name} value={value}/>}
function displayDay(day:string){return new Date(day).toLocaleDateString('th-TH',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}
export default async function Schedule({searchParams}:{searchParams:Promise<Query>}){
  const user=await requireMenu('schedule'),db=schoolDb(),q=await searchParams
  initLessons(db)
  const selected=safeDay(q.day||q.week),week=addDays(selected,-((new Date(selected).getUTCDay()+6)%7))
  const dates=Array.from({length:7},(_,i)=>addDays(week,i))
  const lines=db.prepare(`SELECT l.*,b.person,p.name student,p.nickname,p.grade,b.status,coalesce((SELECT sum(e.hours) FROM lessons e WHERE e.line=l.id AND e.state='planned'),0) held FROM school_lines l JOIN school_bills b ON b.id=l.bill JOIN school_people p ON p.id=b.person WHERE b.status IN ('open','paid') ORDER BY p.name,l.id`).all()
  const query=`SELECT e.*,p.nickname,p.name,p.grade,b.person,l.subject,b.status FROM lessons e JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill JOIN school_people p ON p.id=b.person WHERE b.status IN ('paid','open') AND `
  const entries=db.prepare(query+"e.day BETWEEN ? AND ? AND e.state IN ('planned','attended') ORDER BY e.day,e.time,p.name").all(week,dates[6])
  const pending=db.prepare(query+"e.state IN ('waiting','review') ORDER BY e.day,e.time").all()
  const unplanned=lines.filter(l=>Number(l.hours)-Number(l.used)-Number(l.held)>1e-8)
  const people=Array.from(new Map(lines.map(l=>[Number(l.person),String(l.student)])).entries())
  const counts=dates.map(d=>new Set(entries.filter(e=>e.day===d).map(e=>e.person)).size),peak=Math.max(...counts)
  const slots=slotChoices(db,selected)
  const subjectLines=lines.filter(l=>l.person===Number(q.person))
  const history=q.person?db.prepare(query+'b.person=? ORDER BY e.day DESC,e.time DESC').all(Number(q.person)):[]
  const activity=q.person?db.prepare(`SELECT h.*,e.line FROM lesson_history h JOIN lessons e ON e.id=h.lesson JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill WHERE b.person=? ORDER BY h.id DESC`).all(Number(q.person)):[]
  const personLink=(person:number)=>'/schedule?week='+week+'&person='+person+'#person'
  let preview:ReturnType<typeof movePreview>=[],previewError=''
  if(q.preview){try{preview=movePreview(db,Number(q.preview),(q.scope||'one') as 'one',q.target||null,q.time||'')}catch(e){previewError=e instanceof Error?e.message:'ข้อมูลไม่ถูกต้อง'}}
  return <Shell user={user} title="ตารางเรียน" subtitle="ปฏิทินแผนเรียนรายสัปดาห์และตารางรายคน" headingAction={<FormDialog title="วางแผนนักเรียน" trigger="＋ วางแผนนักเรียน" primary initialOpen={q.plan==='1'}><form><input type="hidden" name="plan" value="1"/><label>เลือกวัน<UiInput type="date" name="day" defaultValue={selected} required/></label><UiButton>ดูรอบของวัน</UiButton></form>
    {slots.length>0&&unplanned.length>0&&<form action={changeLesson}>{hidden('operation','book')}{hidden('day',selected)}{hidden('week',selected)}
    <label>นักเรียนและคอร์ส<select name="line" required>{unplanned.map(l=><option key={Number(l.id)} value={Number(l.id)}>{String(l.student)} · {String(l.name)} #{Number(l.id)} · ต้องจัด {Number(l.hours)-Number(l.used)-Number(l.held)} ชม. {l.status==='open'?'· ค้างชำระ':''}</option>)}</select></label>
    <label>เวลา {displayDay(selected)}<select name="time">{slots.map(s=><option key={s.time}>{s.time}</option>)}</select></label><label>จำนวนสัปดาห์ในวันและเวลาเดียวกัน<UiInput type="number" name="weeks" min="1" max="104" defaultValue="1" required/></label><UiButton>จองรอบ</UiButton></form>}
    </FormDialog>}>
    {user.grants.includes('settings')&&<Link href="/schedule/settings">ตั้งวันเปิดเรียน รอบเวลา และวันหยุด</Link>}
    {q.error&&<p role="alert">{q.error}</p>}{q.saved&&<p role="status">บันทึกตารางเรียนแล้ว</p>}
    <section><h2>สัปดาห์ {displayDay(week)} – {displayDay(dates[6])}</h2>
    <p><Link href={'/schedule?week='+addDays(week,-7)}>← สัปดาห์ก่อน</Link> · <Link href="/schedule">วันนี้</Link> · <Link href={'/schedule?week='+addDays(week,7)}>สัปดาห์ถัดไป →</Link></p>
    <p><a href={'/schedule/export?month='+selected.slice(0,7)}>ส่งออกตารางทั้งเดือน (Excel)</a></p>
    <p>จัดครบ {lines.length-unplanned.length} คอร์ส · ค้างจัด {unplanned.length} คอร์ส · รอวันใหม่หรือต้องตรวจ {pending.length} นัด</p>
    {peak>0&&<p>คนมากที่สุด {peak} คน ใน{dates.filter((_,i)=>counts[i]===peak).map(displayDay).join(', ')}</p>}
    <div className="week-scroll"><div className="weekly-calendar">{dates.map(day=><article key={day}><h3><Link href={'/schedule?day='+day}>{displayDay(day)}</Link></h3>
    {slotChoices(db,day).length===0&&<p>ปิดหรือยังไม่มีรอบ</p>}
    {slotChoices(db,day).map(s=>{const members=entries.filter(e=>e.day===day&&e.time===s.time);return <details key={s.time} open={members.length>0}><summary>{s.time}–{endTime(s.time,s.hours)} · {members.length}/{s.capacity} คน</summary>{members.map(e=><p key={Number(e.id)}><Link href={personLink(Number(e.person))}>{String(e.nickname||e.name)}</Link> · {String(e.grade)} · {String(e.subject)} {e.status==='open'?'· ค้างชำระ':''}</p>)}</details>})}
    </article>)}</div></div></section>
    <div className="columns"><section><h2>รอวันใหม่และต้องตรวจสอบ</h2>{!pending.length&&<p>ไม่มีนัดรอดำเนินการ</p>}{pending.map(e=><p key={Number(e.id)}><Link href={personLink(Number(e.person))}>{String(e.name)}</Link> · {String(e.subject)} · {String(e.day)} {String(e.time)} · {states[String(e.state)]}</p>)}</section></div>
    <section id="person"><h2>ตารางและประวัติรายคน</h2><form>{hidden('week',week)}<label>นักเรียน<select name="person" defaultValue={q.person||''} required><option value="">เลือกนักเรียน</option>{people.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><UiButton>เปิดประวัติ</UiButton></form>
    {subjectLines.map(l=><details key={Number(l.id)} open><summary>{String(l.name)} · #{Number(l.id)} · เหลือจริง {Number(l.hours)-Number(l.used)} ชม. · จอง {Number(l.held)} ชม.</summary>
    {history.filter(e=>e.line===l.id).map(e=><details key={Number(e.id)}><summary>{displayDay(String(e.day))} {String(e.time)} · {states[String(e.state)]}</summary>
    {['planned','waiting'].includes(String(e.state))&&<form action="/schedule#preview">{hidden('person',Number(l.person))}{hidden('week',week)}{hidden('preview',Number(e.id))}
      <label>เลื่อนนัด<select name="scope">{scopes.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>วันใหม่ (เว้นว่างเพื่อรอวันใหม่)<UiInput name="target" type="date"/></label><label>เวลาใหม่ (เว้นว่างเพื่อใช้เวลาเดิม)<UiInput name="time" type="time"/></label><UiButton>ดูตารางก่อนและหลังเลื่อน</UiButton></form>}
    <form action={changeLesson}>{hidden('operation','correct')}{hidden('id',Number(e.id))}{hidden('person',Number(l.person))}{hidden('week',week)}
      <label>แก้เฉพาะนัด<select name="state"><option value="cancelled">ยกเลิกและคืนชั่วโมงที่ตัด</option><option value="attended">เข้าเรียน</option><option value="waiting">รอวันใหม่</option></select></label><label>เหตุผล<UiInput name="reason" required/></label><UiButton>บันทึกการแก้ไข</UiButton></form></details>)}
    {activity.filter(h=>h.line===l.id).map(h=><p key={Number(h.id)}>{String(h.previous)||'เริ่มต้น'} → {String(h.current)} · {String(h.reason)} · {String(h.edited)} UTC</p>)}</details>)}</section>
    {(preview.length>0||previewError)&&<section id="preview"><h2>ตรวจตารางก่อนและหลังเลื่อน</h2>{previewError&&<p role="alert">{previewError}</p>}
    {preview.map(({row,nextDay,nextTime})=><p key={row.id}>{String(lines.find(l=>l.id===row.line)?.student)} · {row.day} {row.time} → {q.target?nextDay+' '+nextTime:'รอวันใหม่'}</p>)}
    {preview.length>0&&<form action={changeLesson}>{hidden('operation','move')}{hidden('id',q.preview!)}{hidden('expected',JSON.stringify(preview))}{hidden('scope',q.scope||'one')}{hidden('week',week)}{hidden('person',q.person||'')}{hidden('target',q.target||'')}{hidden('time',q.time||'')}<label>เหตุผล<UiInput name="reason" required/></label><UiButton>ยืนยันเลื่อน {preview.length} นัด</UiButton></form>}</section>}
  </Shell>
}
