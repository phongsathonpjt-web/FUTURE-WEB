import {ReportRoster} from './report-roster'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Download } from 'lucide-react'
import { Input as UiInput } from "@/components/ui/input"
import { Button as UiButton } from "@/components/ui/button"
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

export default async function Page({searchParams}:{searchParams:Promise<{person?:string,month?:string,error?:string,saved?:string}>}){
  const user=await requireMenu('monthly-report'),q=await searchParams,db=schoolDb()
  initInventory(db)
  const month=q.month&&/^20\d\d-(0[1-9]|1[0-2])$/.test(q.month)?q.month:today().slice(0,7)
  const state=period(db,month),version=Number(state.version),closed=!!state.report_closed,groups=reportView(db,month),missing=groups.filter(g=>!g.rows.length),issues=gpIssues(db,month)
    const monthLabel=new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01'))
  const grouped=new Map<number,typeof groups>()
  for(const group of groups)grouped.set(group.person,[...(grouped.get(group.person)??[]),group])
  const people=Array.from(grouped.values(),subjects=>{
    const first=subjects[0],filled=subjects.filter(s=>s.rows.length).length
    return {id:first.person,name:first.name,number:first.number,state:filled===subjects.length?'กรอกแล้ว':filled?'กรอกไม่ครบ':'ยังไม่กรอก',
      panel:subjects.map(g=><section key={g.subject}><h3>{g.subject}</h3>{closed?g.rows.map(r=><p key={r.id}>{r.level} · {r.result||'ไม่มีผล'} · {r.qty} ชุด · {r.note}</p>):<Editor key={version} {...g} initial={inheritedLevel(db,month,g.person,g.subject)} levels={WORKSHEET_LEVELS[g.subject as WorksheetSubject]??[]} month={month} version={version}/>}</section>)}
  })
  return <Shell user={user} title="รายงานประจำเดือน" heading={'รายงานประจำเดือน — '+monthLabel} subtitle="กรอกผลและจำนวนชุด ดาวน์โหลด Excel เพื่อตรวจ แล้วจึงยืนยันรายงาน"><DraftGuard key={month+version}>
    <Card className="mb-4"><CardContent><div className="flex flex-wrap items-end justify-between gap-3">
      <form className="sheet-toolbar m-0"><label>เดือนรายงาน<UiInput type="month" name="month" defaultValue={month} required/></label><UiButton variant="outline">แสดงเดือน</UiButton></form>
      <strong>กรอกแล้ว {people.filter(p=>p.state==='กรอกแล้ว').length} / {people.length} คน</strong>
      <div className="report-actions"><form action={submitReport} className="m-0"><input type="hidden" name="month" value={month}/><input type="hidden" name="version" value={version}/><input type="hidden" name="task" value={closed?'reopen':'close'}/>
      {closed&&<label>เหตุผลเปิดแก้ไข<UiInput name="reason" required/></label>}<UiButton>{closed?'เปิดแก้ไขรายงาน':'ยืนยันรายงานเดือนนี้'}</UiButton></form>
      <UiButton asChild><Link href={'/monthly-report/export?month='+month}><Download/>{closed?'ดาวน์โหลด Excel':'ดาวน์โหลด Excel เพื่อตรวจ'}</Link></UiButton></div>
    </div><p><Badge variant="secondary">{closed?'ยืนยันแล้ว':'ฉบับร่าง'}</Badge> · {groups.length} รายการนักเรียน–วิชา</p>
    {missing.length>0&&<details><summary>รอกรอก {missing.length} รายการ</summary>{missing.map(g=><p key={g.person+g.subject}>{g.name} · {g.subject}</p>)}</details>}
    {q.error&&<p role="alert">{q.error}</p>}{q.saved&&<p role="status">บันทึกแล้ว</p>}{issues.map((i,n)=><p role="alert" key={n}>ตรวจหลักฐาน GP · {String(i.name)} · {String(i.subject??'ไม่มีวิชาในบิล')}</p>)}
    {closed&&<Link href={'/monthly-report?month='+adjacent(month,1)}>ไปรายงานเดือนถัดไป</Link>}</CardContent></Card>
    <ReportRoster people={people} initial={Number(q.person)||0}/>
<details><summary>ประวัติและฉบับที่ยืนยัน</summary>{history(db,month,'report').map(a=><details key={String(a.id)}><summary>{String(a.time)} UTC · {String(a.actor)} · {a.action==='close'?'ยืนยัน':a.action==='reopen'?'เปิดแก้ไข':'บันทึกร่าง'} {String(a.reason)}</summary><pre>{JSON.stringify(JSON.parse(String(a.updated)),null,2)}</pre></details>)}</details>
  </DraftGuard></Shell>
}
