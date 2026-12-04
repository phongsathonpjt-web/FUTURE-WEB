import {randomUUID} from 'node:crypto'
import Link from 'next/link'
import type {ReactNode} from 'react'
import {Shell} from '@/app/school-shell'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {FormDialog} from '@/components/ui/form-dialog'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {today,validDate} from '@/lib/school/billing'
import {balances,initFinance,profit} from '@/lib/school/finance'
import {dashboard} from '@/lib/school/dashboard'
import {saveFinance} from '../actions'
import {DashboardActions,MonthPicker,type ExportRow} from './controls'
import './overview.css'

const money=(value:number)=>new Intl.NumberFormat('th-TH',{style:'currency',currency:'THB'}).format(value/100)
const dateLabel=(date:string)=>new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(date))
const groups=[['finance','การเงิน'],['obligations','ภาระการเงิน'],['subject-sales','ยอดขายรายวิชา'],['students','นักเรียน'],['planning','เป้าหมายและเงินลงทุน']]
function Group({index,children}:{index:number,children:ReactNode}){
 const [id,label]=groups[index]
 return <section id={'overview-'+id} className={'report-group report-group-'+id}><h2 className="report-group-heading">{index===4?'เป้าหมายยอดขายและเงินลงทุน':label}</h2>{children}</section>
}
function Metric({label,value,note,tone='net'}:{label:string,value:string,note?:string,tone?:string}){
 return <div className={'finance-metric finance-'+tone} data-finance-kpi={label}><p className="finance-metric-label">{label}</p><strong>{value}</strong>{note&&<p className="finance-metric-note">{note}</p>}</div>
}
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const user=await requireMenu('dashboard'),db=schoolDb(),q=await searchParams
 initFinance(db)
 const now=today(),currentMonth=now.slice(0,7),week=new Date(now)
 week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7)
 const presets=[['วันนี้',now],['สัปดาห์นี้',week.toISOString().slice(0,10)],['เดือนนี้',currentMonth+'-01'],['ปีนี้',now.slice(0,4)+'-01-01']]
 let from=currentMonth+'-01',to=now,label='เดือนนี้'
 if(q.month&&/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month)&&q.month<=currentMonth){
   from=q.month+'-01';const end=new Date(from);end.setUTCMonth(end.getUTCMonth()+1,0)
   to=q.month===currentMonth?now:end.toISOString().slice(0,10);label='เดือนที่เลือก'
 }else if(q.from&&q.to){
   try{validDate(q.from);validDate(q.to);if(q.from<=q.to){from=q.from;to=q.to;label=presets.find(([name,start])=>start===from&&to===now&&name===q.period)?.[0]||'ช่วงที่เลือก'}}catch{}
 }
 const month=to.slice(0,7),range=dateLabel(from)+' – '+dateLabel(to)
 const total=(sql:string,...args:string[])=>Number(db.prepare(sql).get(...args)?.v||0)
 const receipts=total('SELECT COUNT(*) v FROM school_effective_payments WHERE date BETWEEN ? AND ?',from,to)
 const vouchers=total('SELECT COUNT(*) v FROM vouchers WHERE day BETWEEN ? AND ?',from,to)
 const income=total('SELECT SUM(received) v FROM school_effective_payments WHERE date BETWEEN ? AND ?',from,to)
 const expense=total('SELECT SUM(actual) v FROM vouchers WHERE day BETWEEN ? AND ?',from,to)
 const due=total("SELECT SUM(total-COALESCE((SELECT SUM(amount) FROM school_effective_payments WHERE bill=b.id AND date<=?),0)) v FROM school_bills b WHERE status!='cancelled' AND date<=? AND (paid_day IS NULL OR paid_day>?)",to,to,to)
 const stats=dashboard(db,from,to),balance=balances(db,to),periodProfit=profit(db,from,to)
 const cash=[['เงินรับจริง',income,'income','รวมมัดจำตามวันรับเงิน · ไม่รวมเติมทุน'],['เงินจ่ายจริง',expense,'expense','รวมซื้อทรัพย์สินและเงินต้นที่จ่ายในงวด'],['เงินรับ–จ่ายสุทธิ',income-expense,income<expense?'loss':'net','เงินรับจริง − เงินจ่ายจริงในช่วงที่เลือก'],['รายได้รอเรียกเก็บ',due,'waiting','บิลค้าง '+stats.bills+' บิล · หักมัดจำแล้ว']] as const
 const obligations=[['เงินต้นกู้คงเหลือ',stats.debt],['ดอกเบี้ยค้างจ่าย',stats.interest],['ค่าใช้จ่ายทั่วไปค้างจ่าย',stats.payable],['เงินเดือนค้างจ่าย',0]] as const
 const sales=db.prepare('SELECT subject, COUNT(*) courses,SUM(net) sales FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE paid_day BETWEEN ? AND ? GROUP BY subject ORDER BY sales DESC').all(from,to)
 const target=total('SELECT amount v FROM sales_targets WHERE month=?',month)
 const monthlySales=total('SELECT SUM(net) v FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE substr(paid_day,1,7)=?',month)
 const percentage=(n:number,d:number)=>d?(n/d*100).toLocaleString('th-TH',{maximumFractionDigits:1})+'%':'—'
 const accounts=[['bank','เงินในบัญชีธนาคาร',balance.bank],['cash','เงินสดในมือ',balance.cash]] as const
 const differences=accounts.map(([account,name])=>({name,row:db.prepare('SELECT actual-expected variance,day FROM account_counts WHERE account=? AND day<=? ORDER BY day DESC,id DESC LIMIT 1').get(account,to)}))
 const rows:ExportRow[]=[['ภาพรวมและรายงาน',from,to],['รายการ','ยอด (บาท)'],...cash.map(([name,n])=>[name,n/100]),['กำไรของงวด',periodProfit/100],['กำไรสะสมก่อนแบ่ง',stats.earned/100],['กำไรสะสมยังไม่ได้แบ่ง',stats.undistributed/100],...accounts.map(([,name,n])=>[name,n/100]),...differences.map(({name,row})=>['ผลต่างตรวจนับ '+name,row?Number(row.variance)/100:'ยังไม่ได้ตรวจนับ']),...obligations.map(([name,n])=>[name,n/100]),['ยอดรวมภาระคงค้าง',(stats.debt+stats.interest+stats.payable)/100],['รายวิชา','จำนวนคอร์ส','ยอดขาย (บาท)'],...sales.map(r=>[String(r.subject),Number(r.courses),Number(r.sales)/100]),['นักเรียนในช่วง',stats.active],['อัตราเรียนต่อเนื่อง',percentage(stats.continuous,stats.previous)],['อัตราต่อคอร์ส',percentage(stats.renewed,stats.cohort)],['เป้ารายเดือน',target/100],['ยอดขายของเดือน',monthlySales/100],['เงินลงทุนสะสม',stats.invested/100],['การคืนทุน',percentage(stats.earned,stats.invested)]]
 return <Shell user={user} title="ภาพรวมและรายงาน" headingAction={<DashboardActions rows={rows}/>}>
 <div className="finance-layout future-overview">
 {q.error&&<p role="alert">{q.error}</p>}
 <section className="finance-filter"><div className="finance-filter-range"><strong>{label} · {range}</strong><p>ใบเสร็จ {receipts} รายการ · ใบจ่าย {vouchers} รายการ</p></div><div className="finance-filter-controls"><div className="finance-filter-presets">{presets.map(([name,start])=><Button key={name} asChild variant={name===label?'default':'ghost'}><Link aria-current={name===label?'date':undefined} href={'/dashboard?'+new URLSearchParams({from:start,to:now,period:name})}>{name}</Link></Button>)}</div><MonthPicker key={month} month={month} max={currentMonth}/></div></section>
 <nav className="finance-page-nav" aria-label="ส่วนต่าง ๆ ในหน้าภาพรวม">{groups.map(([id,name])=><a key={id} href={'#overview-'+id}>{name}</a>)}</nav>
 <Group index={0}><div className="finance-summary"><section className="finance-panel"><div className="finance-section-heading"><div><span className="finance-eyebrow">เงินเข้าและเงินออก</span><h2>เงินรับ–จ่าย · {label}</h2><p>{range}</p></div><span className="finance-basis">ยอดเงินที่เคลื่อนไหวในช่วงนี้</span></div><div className="finance-metrics">{cash.map(([name,n,tone,note])=><Metric key={name} label={name} value={money(n)} tone={tone} note={note}/>)}</div></section>
 <section className="finance-balance"><div className="finance-balance-head"><h2>เงินคงเหลือ</h2><p>ณ {dateLabel(to)} · ยอดคงเหลือถึงวันสิ้นช่วง</p></div><dl className="finance-balance-grid">{[['เงินคงเหลือตามระบบ',balance.cash+balance.bank],...accounts.map(([,name,n])=>[name,n])].map(([name,n])=><div key={name}><dt>{name}</dt><dd>{money(Number(n))}</dd></div>)}</dl><div className="finance-balance-foot">{differences.map(({name,row})=><span key={name}>ผลต่างตรวจนับ {name} · {row?money(Number(row.variance)):'ยังไม่ได้ตรวจนับ'}</span>)}</div></section>
 <section className="finance-panel"><div className="finance-section-heading"><div><span className="finance-eyebrow">ผลประกอบการ</span><h2>กำไรของงวดและยอดสะสม</h2><p>คำนวณตามเกณฑ์เงินสด</p></div></div><div className="finance-profit-grid"><div className="finance-period-profit"><div className="finance-card-heading"><h3>ผลประกอบการ · {label}</h3><span>อัตรากำไร {percentage(periodProfit,income)}</span></div><dl className="finance-ledger"><div><dt>เงินรับจริง</dt><dd>{money(income)}</dd></div><div><dt>ค่าใช้จ่ายที่ใช้คำนวณกำไร</dt><dd>{money(income-periodProfit)}</dd></div><div className={'finance-total '+(periodProfit<0?'is-loss':'is-profit')}><dt>กำไร / ขาดทุนงวดนี้</dt><dd>{money(periodProfit)}</dd></div></dl></div><div className={'finance-cumulative '+(stats.earned<0?'is-loss':'')}><h3>กำไร / ขาดทุนสะสม</h3><p className="finance-cumulative-date">ตั้งแต่เริ่มมีข้อมูลถึง {dateLabel(to)}</p><strong>{money(stats.earned)}</strong><details className="finance-disclosure"><summary>รายละเอียดกำไรสะสม</summary><p>กำไรสะสมยังไม่ได้แบ่ง {money(stats.undistributed)}</p></details></div></div></section></div></Group>
 <Group index={1}><section className="finance-panel"><div className="finance-section-heading"><div><h2>ภาระคงค้าง ณ {dateLabel(to)}</h2><p>ยอดรวมภาระคงค้าง {money(stats.debt+stats.interest+stats.payable)}</p></div></div><div className="finance-metrics">{obligations.map(([name,n])=><Metric label={name} key={name} value={money(n)} tone="waiting"/>)}</div></section></Group>
 <Group index={2}><div className="finance-panel"><table><thead><tr><th>รายวิชา</th><th>จำนวนคอร์ส</th><th>ยอดขาย</th></tr></thead><tbody>{sales.map(r=><tr key={String(r.subject)}><td>{String(r.subject)}</td><td>{Number(r.courses)}</td><td>{money(Number(r.sales))}</td></tr>)}{!sales.length&&<tr><td colSpan={3}>ยังไม่มีบิลที่ชำระครบในช่วงนี้</td></tr>}</tbody></table></div></Group>
 <Group index={3}><div className="finance-panel finance-metrics"><Metric label="นักเรียนในช่วง" value={stats.active+' คน'}/><Metric label="อัตราเรียนต่อเนื่อง" value={percentage(stats.continuous,stats.previous)} note={stats.continuous+' / '+stats.previous+' คน'}/><Metric label="อัตราต่อคอร์ส" value={percentage(stats.renewed,stats.cohort)} note={stats.renewed+' / '+stats.cohort+' คน'+(stats.pending?' · ผลยังไม่สิ้นสุด':'')}/></div></Group>
 <Group index={4}><section className="finance-panel"><div className="finance-section-heading"><h2>เป้าหมายยอดขาย · {month}</h2><FormDialog title="ตั้งเป้ายอดขายรายเดือน"><form action={saveFinance.bind(null,'dashboard')}><input type="hidden" name="action" value="target"/><input type="hidden" name="request" value={randomUUID()}/><label>เดือน<Input name="month" type="month" defaultValue={month} required/></label><label>เป้ายอดขาย (บาท)<Input name="amount" type="number" min="0.01" step="0.01" defaultValue={target?target/100:undefined} required/></label><Button>บันทึกเป้าหมาย</Button></form></FormDialog></div><div className="finance-metrics"><Metric label="เป้ายอดขายรายเดือน" value={money(target)}/><Metric label="ยอดขายที่ชำระครบ" value={money(monthlySales)} note={'ทำได้ '+percentage(monthlySales,target)+' ของเป้า'}/><Metric label="เงินลงทุนเจ้าของสะสม" value={money(stats.invested)}/><Metric label="การคืนทุน" value={percentage(stats.earned,stats.invested)} note={'กำไรสะสมก่อนแบ่ง '+money(stats.earned)}/></div></section></Group>
 </div></Shell>
}
