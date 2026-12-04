import {DraftGuard} from './draft-guard'
import Link from 'next/link'
import {requireMenu} from '@/lib/auth'
import {Shell} from '@/app/school-shell'
import {schoolDb} from '@/lib/school/server'
import {today} from '@/lib/school/billing'
import {period,history,inheritedLevel,initInventory,reportView,adjacent,gpIssues} from '@/lib/school/inventory'
import {WORKSHEET_LEVELS,type WorksheetSubject} from '@/lib/school/inventory-catalog'
import {Editor} from './editor'
import {submitReport} from './actions'

export default async function Page({searchParams}:{searchParams:Promise<{month?:string,error?:string,saved?:string}>}){
  const user=await requireMenu('monthly-report'),q=await searchParams,db=schoolDb()
  initInventory(db)
  const month=q.month&&/^20\d\d-(0[1-9]|1[0-2])$/.test(q.month)?q.month:today().slice(0,7)
  const state=period(db,month),version=Number(state.version),closed=!!state.report_closed,groups=reportView(db,month),missing=groups.filter(g=>!g.rows.length),issues=gpIssues(db,month)
  return <Shell user={user} title="รายงานประจำเดือน"><DraftGuard key={month+version}>
    <form><label>เดือนรายงาน<input type="month" name="month" defaultValue={month} required/></label><button>แสดงเดือน</button></form>
    {q.error&&<p role="alert">{q.error}</p>}{q.saved&&<p role="status">บันทึกแล้ว</p>}
    <p>{closed?'ยืนยันแล้ว':'ฉบับร่าง'} · {groups.length} รายการนักเรียน–วิชา · รอกรอก {missing.length} รายการ</p>
    <Link href={'/monthly-report/export?month='+month}>ดาวน์โหลดรายงานสำหรับ Excel</Link>
    {missing.length>0&&<details><summary>ตรวจรายการที่ยังขาด</summary>{missing.map(g=><p key={g.person+g.subject}>{g.name} · {g.subject}</p>)}</details>}
    {issues.map((i,n)=><p role="alert" key={n}>ตรวจหลักฐาน GP · {String(i.name)} · {String(i.subject??'ไม่มีวิชาในบิล')}</p>)}
    {!groups.length&&<p>ไม่มีนักเรียนที่มีคอร์สชำระครบในเดือนนี้</p>}
    {groups.map(g=><details key={g.person+g.subject}><summary>{g.number} · {g.name} · {g.subject} · {g.rows.length?'บันทึกแล้ว':'รอกรอก'}</summary>
      {closed?g.rows.map(r=><p key={r.id}>{r.level} · {r.result||'ไม่มีผล'} · {r.qty} ชุด · {r.note}</p>):<Editor key={version} {...g} initial={inheritedLevel(db,month,g.person,g.subject)} levels={WORKSHEET_LEVELS[g.subject as WorksheetSubject]??[]} month={month} version={version}/>}
    </details>)}
    <form action={submitReport}><input type="hidden" name="month" value={month}/><input type="hidden" name="version" value={version}/><input type="hidden" name="task" value={closed?'reopen':'close'}/>
      {closed&&<label>เหตุผลเปิดแก้ไข<input name="reason" required/></label>}<button>{closed?'เปิดแก้ไขรายงาน':'ยืนยันรายงาน'}</button>
    </form>
    {closed&&<Link href={'/monthly-report?month='+adjacent(month,1)}>ไปรายงานเดือนถัดไป</Link>}
    <details><summary>ประวัติและฉบับที่ยืนยัน</summary>{history(db,month,'report').map(a=><details key={String(a.id)}><summary>{String(a.time)} UTC · {String(a.actor)} · {a.action==='close'?'ยืนยัน':a.action==='reopen'?'เปิดแก้ไข':'บันทึกร่าง'} {String(a.reason)}</summary><pre>{JSON.stringify(JSON.parse(String(a.updated)),null,2)}</pre></details>)}</details>
  </DraftGuard></Shell>
}
