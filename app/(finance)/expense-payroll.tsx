import {LedgerTable} from '@/components/ui/ledger-table'
import {SummaryStrip} from '@/components/ui/summary-strip'
import {FormDialog} from '@/components/ui/form-dialog'
import { Button as UiButton } from "@/components/ui/button"
import { Input as UiInput } from "@/components/ui/input"
import Link from 'next/link'
import {randomUUID} from 'node:crypto'
import type {ReactNode} from 'react'
import type {DatabaseSync as Db} from 'node:sqlite'
import {today} from '@/lib/school/billing'
import {expenseRows} from '@/lib/school/finance'
import {saveFinance} from './actions'

export const money=(n:unknown)=>(Number(n)/100).toLocaleString('th-TH',{minimumFractionDigits:2})
function Entry({menu,action,title,children}:{menu:string,action:string,title:string,children:ReactNode}){
 return <FormDialog title={title} primary={["new","create","draft","person"].includes(action)}><form action={saveFinance.bind(null,menu)}>
  <input type="hidden" name="action" value={action}/><input type="hidden" name="request" value={randomUUID()}/>
  {children}<UiButton>{title}</UiButton></form></FormDialog>
}
function Input({name,label,type='text',value,optional=false}:{name:string,label:string,type?:string,value?:string,optional?:boolean}){
 return <label>{label}<UiInput name={name} type={type} step={type==='number'?'0.01':undefined} defaultValue={value} required={!optional}/></label>
}
const account=<label>แหล่งเงิน<select name="account"><option value="bank">โอนเงิน</option><option value="cash">เงินสด</option></select></label>
const cost=<label>ประเภทต้นทุน<select name="cost_type"><option value="fixed">คงที่</option><option value="variable">ผันแปร</option></select></label>
const sources:Record<string,string>={expense:'ค่าใช้จ่ายทั่วไป',assets:'ทรัพย์สิน',loans:'สินเชื่อ',payroll:'เงินเดือน'}
type Query={from?:string,to?:string,status?:string,source?:string}
export function Expenses({db,query}:{db:Db,query:Query}){
 const now=today(),month=now.slice(0,7)
 const shared=<><Input name="name" label="ชื่อรายการ"/><Input name="amount" label="ยอดแผน (บาท)" type="number"/>{cost}</>
 const monthField=<Input name="month" label="งวด" type="month" value={month}/>
 const paymentDay=<Input name="day" label="วันที่จ่ายจริง" type="date" value={now}/>
 const exportQuery=new URLSearchParams()
 for(const key of ['from','to','status','source'] as const){if(query[key])exportQuery.set(key,query[key])}
 let rows:ReturnType<typeof expenseRows>=[],filterError=''
 try{rows=expenseRows(db,query)}catch{filterError='ตรวจสอบวันที่ในตัวกรอง'}
 return <><Entry menu="expenses" action="create" title="บันทึกค่าใช้จ่ายใหม่">{shared}{monthField}<Input name="planned_day" label="วันที่ตั้งรายการ" type="date" value={now}/>
 <label>สถานะ<select name="state"><option value="pending">รอจ่าย</option><option value="paid">จ่ายทันที</option></select></label>{paymentDay}{account}<Input name="actual" label="ยอดจริงเมื่อจ่ายทันที (เว้นว่างเพื่อใช้ยอดแผน)" type="number" optional/></Entry>
 <Entry menu="expenses" action="template" title="เพิ่มแม่แบบรายเดือน">{shared}<Input name="month_day" label="วันที่ตั้งรายการประจำเดือน" type="number" value="1"/></Entry>
 {db.prepare('SELECT * FROM expense_templates ORDER BY name').all().map(t=><Entry key={String(t.id)} menu="expenses" action="generate" title={'สร้างรายการจากแม่แบบ '+t.name}><input type="hidden" name="template" value={String(t.id)}/>{monthField}<p>ยอดแผน {money(t.amount)} บาท · วันที่ {String(t.month_day)} ของเดือน</p></Entry>)}
 <h2>ใบสำคัญจ่าย</h2><form method="get"><Input name="from" label="ตั้งแต่" type="date" value={query.from} optional/><Input name="to" label="ถึง" type="date" value={query.to} optional/>
 <label>สถานะ<select name="status" defaultValue={query.status}><option value="">ทุกสถานะ</option><option value="pending">รอจ่าย</option><option value="paid">จ่ายแล้ว</option></select></label>
 <label>ต้นทาง<select name="source" defaultValue={query.source}><option value="">ทั้งหมด</option>{Object.entries(sources).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label><UiButton>กรองรายการ</UiButton></form>
 {filterError?<p role="alert">{filterError}</p>:<a href={'/expenses/export?'+exportQuery}>ดาวน์โหลด Excel</a>}
 <div className="receipt-metrics"><div><small>รายการตามตัวกรอง</small><strong>{rows.length}</strong></div><div><small>จ่ายแล้ว</small><strong>{money(rows.reduce((n,r)=>n+Number(r.actual||0),0))} บาท</strong></div><div><small>รอจ่าย</small><strong>{money(rows.reduce((n,r)=>r.day?n:n+Number(r.planned||0),0))} บาท</strong></div></div>
 <div className="ledger-wrap"><LedgerTable><thead><tr>{['เลขที่ใบสำคัญจ่าย','รายการค่าใช้จ่าย','งวด','จำนวนเงิน (บาท)','สถานะ','จัดการ'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(v=><tr key={String(v.id)}><td>PV-{v.id}</td><td>{String(v.title)}<small className="block text-muted-foreground">{sources[String(v.source)]}</small></td><td>{String(v.period)}</td><td>{money(v.day?v.actual:v.planned)}</td><td>{v.day?'จ่ายแล้ว':'รอจ่าย'}</td><td>{v.day?<p>จ่าย {String(v.day)} · {money(v.actual)} บาท · <Link href={'/expenses/voucher/'+v.id}>พิมพ์ PV</Link></p>:<Entry menu="expenses" action="pay" title="ยืนยันการจ่าย"><input type="hidden" name="pv" value={String(v.id)}/>{paymentDay}{account}<Input name="amount" label="ยอดจ่ายจริง" type="number" value={String(Number(v.planned)/100)}/></Entry>}</td></tr>)}</tbody></LedgerTable></div>
 {!rows.length&&<p>ไม่มีรายการตามตัวกรอง</p>}</>
}
export function Payroll({db}:{db:Db}){
 const people=db.prepare('SELECT * FROM personnel ORDER BY name').all()
 const wages=db.prepare('SELECT w.*,p.name FROM wages w JOIN personnel p ON p.id=w.person ORDER BY period DESC,w.id DESC').all()
 const current=wages.filter(w=>w.period===today().slice(0,7))
 const net=(row:typeof wages[number])=>Number(row.base)+Number(row.extra)-Number(row.deduction)
 return <><SummaryStrip items={[["ค่าจ้างสุทธิงวดนี้",money(current.reduce((n,w)=>n+net(w),0))+" บาท"],["ออก PV แล้ว",money(current.reduce((n,w)=>w.pv?n+net(w):n,0))+" บาท"],["ฉบับร่าง",current.filter(w=>!w.pv).length+" รายการ"]]}/><Entry menu="payroll" action="person" title="เพิ่มครูหรือบุคลากร"><Input name="name" label="ชื่อบุคลากร"/><label>ประเภทค่าจ้าง<select name="paytype"><option>รายเดือน</option><option>รายวัน</option></select></label><Input name="amount" label="อัตราต่อเดือนหรือต่อวัน (บาท)" type="number"/></Entry>
 <h2>ทะเบียนบุคลากร</h2>{people.map(p=><p key={String(p.id)}>{String(p.name)} · {String(p.paytype)} · {money(p.rate)} บาท</p>)}
 {people.length>0&&<Entry menu="payroll" action="draft" title="สร้างหรือปรับร่างเงินเดือน"><label>บุคลากร<select name="person">{people.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</select></label><Input name="month" label="งวด" type="month" value={today().slice(0,7)}/>
 <Input name="base" label="ฐานรายเดือนที่ตรวจแล้ว (เว้นว่างเพื่อใช้อัตราทะเบียน)" type="number" optional/>
 <Input name="days" label="วันทำงานที่ยืนยันสำหรับรายวัน" type="number" value="0"/><Input name="leave" label="วันลาที่บันทึก" type="number" value="0"/>
 <Input name="extra" label="รายการเพิ่มที่อนุมัติ" type="number" value="0"/><Input name="deduction" label="รายการหักที่อนุมัติ" type="number" value="0"/><Input name="notes" label="รายละเอียดรายการเพิ่มและหัก" optional/></Entry>}
 <h2>เงินเดือนรายงวด</h2><div className="ledger-wrap"><LedgerTable><thead><tr>{["ครู / บุคลากร","งวดเงินเดือน","ยอดสุทธิ (บาท)","สถานะ","จัดการ"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{wages.map(w=><tr key={String(w.id)}><td>{String(w.name)}</td><td>{String(w.period)}</td><td>{money(Number(w.base)+Number(w.extra)-Number(w.deduction))}</td><td>{w.pv?"จ่ายแล้ว":"ฉบับร่าง"}</td><td>{w.pv?<><Link href={'/payroll/slip/'+w.id}>พิมพ์สลิป</Link> · <Link href={'/payroll/slip/'+w.id+'?document=pv'}>พิมพ์ PV-{String(w.pv)}</Link><Entry menu="payroll" action="revise" title="บันทึกฉบับแก้ไขหลังจ่าย"><input type="hidden" name="wage" value={String(w.id)}/>
 {(['base','extra','deduction'] as const).map((k,i)=><Input key={k} name={k} label={['ฐานที่แก้ไข','รายการเพิ่มที่แก้ไข','รายการหักที่แก้ไข'][i]} type="number" value={String(Number(w[k])/100)}/>)}<Input name="reason" label="เหตุผล"/></Entry></>:<Entry menu="payroll" action="pay" title="อนุมัติจ่ายและออก PV"><input type="hidden" name="wage" value={String(w.id)}/><Input name="day" label="วันที่จ่ายจริง" type="date" value={today()}/>{account}</Entry>}</td></tr>)}{!wages.length&&<tr><td colSpan={5}>ยังไม่มีรายการเงินเดือน</td></tr>}</tbody></LedgerTable></div></>
}
