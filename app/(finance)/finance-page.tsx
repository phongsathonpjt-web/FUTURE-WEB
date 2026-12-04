import {dashboard} from '@/lib/school/dashboard'
import Link from 'next/link'
import {randomUUID} from 'node:crypto'
import type {ReactNode} from 'react'
import {requireMenu} from '@/lib/auth'
import {Shell} from '@/app/school-shell'
import {schoolDb} from '@/lib/school/server'
import {today,validDate} from '@/lib/school/billing'
import {balances,profit,initFinance,depreciation} from '@/lib/school/finance'
import {saveFinance} from './actions'
const titles:Record<string,string>={expenses:'ค่าใช้จ่าย',assets:'ทรัพย์สิน',loans:'สินเชื่อ',payroll:'จ่ายเงินเดือน',capital:'เงินทุน',dashboard:'ภาพรวมและรายงาน'}
const fmt=(n:unknown)=>(Number(n)/100).toLocaleString('th-TH',{minimumFractionDigits:2})
function F({n,l,t='text',v,required=true}:{n:string,l:string,t?:string,v?:string,required?:boolean}){return <label>{l}<input name={n} type={t} step={t==='number'?'0.01':undefined} defaultValue={v} required={required}/></label>}
function Account(){return <label>แหล่งเงิน<select name="account"><option value="bank">บัญชีธนาคาร</option><option value="cash">เงินสด</option></select></label>}
type Row=Record<string,string|number|bigint|Uint8Array|null>
function List({rows,render,empty='ยังไม่มีรายการ'}:{rows:Row[],render:(r:Row)=>ReactNode,empty?:string}){return rows.length?<div className="record-list">{rows.map((r,i)=><article key={String(r.id??i)}>{render(r)}</article>)}</div>:<p>{empty}</p>}
export async function FinancePage({menu,query}:{menu:string,query:Promise<Record<string,string|undefined>>}){
 const user=await requireMenu(menu),db=schoolDb();initFinance(db)
 const q=await query,now=today(),month=now.slice(0,7)
 const day=<F n="day" l="วันที่ทำรายการ" t="date" v={now}/>,mon=<F n="month" l="งวด" t="month" v={month}/>, amount=<F n="amount" l="จำนวนเงิน (บาท)" t="number"/>
 const rowsInput=<label>กำหนดชำระ เงินต้น ดอกเบี้ย (หนึ่งงวดต่อบรรทัด)<textarea name="rows" placeholder="2027-01-15 5000 200"/></label>
 function form(title:string,action:string,fields:ReactNode){return <details><summary>{title}</summary><form action={saveFinance.bind(null,menu)}><input type="hidden" name="action" value={action}/><input type="hidden" name="request" value={randomUUID()}/>{fields}<button>{title}</button></form></details>}
 const all=(sql:string,...p:(string|number)[])=>db.prepare(sql).all(...p)
 const stat=(sql:string,...p:string[])=>Number(db.prepare(sql).get(...p)?.v||0)
 let from=q.from||month+'-01',to=q.to||now
 try{validDate(from);validDate(to);if(from>to)throw Error()}catch{from=month+'-01';to=now}
 const b=balances(db,to), stats=menu==="dashboard"?dashboard(db,from,to):null
 const capitalKinds=[['cash-opening','เงินสดหรือธนาคารยกมา'],['investment-opening','เงินลงทุนเจ้าของสะสมยกมา'],['profit-opening','กำไรสะสมยกมา'],['loss-opening','ขาดทุนสะสมยกมา'],['deposit','เจ้าของเติมทุน'],['withdraw','ถอนทุน'],['distribute','แบ่งกำไร'],['transfer','โอนระหว่างเงินสดกับธนาคาร']]
 return <Shell user={user} title={titles[menu]}><section className="finance">{q.error&&<p role="alert">{q.error}</p>}
 {menu==='expenses'&&<Expenses db={db} query={q}/>}
 {menu==='payroll'&&<Payroll db={db}/>}
 {menu==='loans'&&<>{form('บันทึกเงินกู้รับเข้าธนาคาร','new',<><F n="name" l="ชื่อสัญญา"/>{day}{amount}{rowsInput}</>)}<List rows={all('SELECT * FROM loans ORDER BY id DESC')} render={r=><><strong id={'loan-'+r.id}>{String(r.name)}</strong><p>ต้นสัญญา {fmt(r.principal)} · เงินต้นคงเหลือ {fmt(db.prepare('SELECT SUM(principal) v FROM installments WHERE loan=? AND pv IS NULL').get(r.id)?.v)} บาท</p>{form('ปิดสัญญาล่วงหน้า','close',<><input type='hidden' name='loan' value={String(r.id)}/>{day}<Account/><F n='interest' l='ดอกเบี้ยปิดสัญญา' t='number' v='0'/><F n='penalty' l='ค่าธรรมเนียมและค่าปรับ' t='number' v='0'/></>)}{all('SELECT * FROM installments WHERE loan=? ORDER BY due',Number(r.id)).map(i=><div key={String(i.id)}><p>{String(i.due)} · ต้น {fmt(i.principal)} + ดอกเบี้ย {fmt(i.interest)} บาท {i.pv?'· PV-'+i.pv:''}</p>{!i.pv&&form('จ่ายครบงวด','pay',<><input type="hidden" name="installment" value={String(i.id)}/>{day}<Account/><F n="penalty" l="ค่าปรับ (บาท)" t="number" v="0"/></>)}</div>)}</>}/></>}
 {menu==='assets'&&<>{form('ขึ้นทะเบียนทรัพย์สิน','new',<><F n="name" l="ชื่อทรัพย์สิน"/><F n="location" l="สถานที่เก็บ"/>{day}{amount}<label>วิธีซื้อ<select name="mode"><option value="cash">ซื้อสด</option><option value="installment">ผ่อนชำระ</option></select></label><F n="down" l="เงินดาวน์เมื่อซื้อผ่อน" t="number" v="0"/><Account/><label>PV ที่จ่ายแล้ว<select name="pv"><option value="">ออก PV เมื่อมีเงินจ่าย</option>{all("SELECT * FROM vouchers WHERE source='expense' AND day IS NOT NULL").map(v=><option key={String(v.id)} value={String(v.id)}>PV-{v.id} · {fmt(v.actual)}</option>)}</select></label>{rowsInput}</>)}<List rows={all('SELECT * FROM assets ORDER BY id DESC')} render={r=><><strong>{String(r.name)} · {String(r.location)}</strong><p>มูลค่าสุทธิ {fmt(Number(r.cost)-depreciation(Number(r.cost),String(r.day),now,r.retired?String(r.retired):null))} บาท</p><p>ทุน {fmt(r.cost)} บาท · {String(r.day)} {r.pv?'· PV-'+r.pv:''}</p>{all('SELECT i.id,i.due,i.pv,l.id AS loan FROM loans l JOIN installments i ON i.loan=l.id WHERE l.asset=? ORDER BY due',Number(r.id)).map(i=><p key={String(i.id)}><Link href={'/loans#loan-'+i.loan}>งวด {String(i.due)}</Link>{i.pv?' · PV-'+i.pv:' · ค้างจ่าย'}</p>)}{r.retired?<p>เลิกใช้ {String(r.retired)}</p>:form('เลิกใช้ทรัพย์สิน','retire',<><input type="hidden" name="asset" value={String(r.id)}/>{day}</>)}</>}/></>}
 {menu==='capital'&&<><p>เงินสด {fmt(b.cash)} บาท · ธนาคาร {fmt(b.bank)} บาท</p>{form('บันทึกรายการเงินทุน','move',<><label>รายการ<select name="kind">{capitalKinds.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>{day}<Account/>{amount}<F n="notes" l="หมายเหตุ" required={false}/></>)}{form('บันทึกผลตรวจนับ','count',<>{day}<Account/><F n="amount" l="ยอดตรวจนับจริง" t="number"/></>)}<List rows={all('SELECT * FROM account_counts ORDER BY id DESC')} render={c=><><strong>{String(c.day)} · {c.account==='cash'?'เงินสด':'ธนาคาร'}</strong><p>ผลต่าง {fmt(Number(c.actual)-Number(c.expected))} บาท</p>{!c.adjustment&&Number(c.actual)!==Number(c.expected)&&form('ยืนยันปรับยอด','adjust',<><input type="hidden" name="count" value={String(c.id)}/><F n="reason" l="เหตุผลหลังตรวจสอบ"/></>)}</>}/></>}
 {menu==='dashboard'&&stats&&<><form method="get"><F n="from" l="ตั้งแต่" t="date" v={from}/><F n="to" l="ถึง" t="date" v={to}/><button>แสดงช่วงที่เลือก</button></form><div className="cards">{[
 ['เงินรับค่าเรียนรวมมัดจำ',stat('SELECT SUM(received) v FROM school_effective_payments WHERE date BETWEEN ? AND ?',from,to)],
 ['ค่าใช้จ่ายจ่ายจริงรวมค่างวด',stat('SELECT SUM(actual) v FROM vouchers WHERE day BETWEEN ? AND ?',from,to)],
 ['กำไรของงวด',profit(db,from,to)],['กำไรสะสมก่อนแบ่ง',stats.earned],['กำไรสะสมยังไม่ได้แบ่ง',stats.undistributed],['ค่าใช้จ่ายค้างจ่าย',stats.payable],['เงินเดือนอนุมัติค้างจ่าย',0],['รวมภาระคงค้าง',stats.payable+stats.interest+stats.debt],['เงินสดคงเหลือ',b.cash],['บัญชีธนาคาร',b.bank],
 ['รายได้รอเรียกเก็บ',stat('SELECT SUM(total-COALESCE((SELECT SUM(amount) FROM school_effective_payments WHERE bill=b.id AND date<=?),0)) v FROM school_bills b WHERE date<=?',to,to)],
 ['เงินต้นกู้คงเหลือ',stat('SELECT SUM(i.principal) v FROM installments i JOIN loans l ON l.id=i.loan LEFT JOIN vouchers v ON v.id=i.pv WHERE l.day<=? AND (v.day IS NULL OR v.day>?)',to,to)],
 ['ดอกเบี้ยค้างจ่าย',stat('SELECT SUM(i.interest) v FROM installments i LEFT JOIN vouchers v ON v.id=i.pv WHERE i.due<=? AND (v.day IS NULL OR v.day>?)',to,to)]
 ].map(([l,n])=><article className="card" key={l}><span>{l}</span><strong>{fmt(n)} บาท</strong></article>)}</div><h2>นักเรียนและการคืนทุน</h2><p>บิลค้าง {stats.bills} บิล · นักเรียนในช่วง {stats.active} คน · เรียนต่อเนื่อง {stats.continuous}/{stats.previous} คน</p><p>อัตราต่อคอร์ส {stats.cohort?Math.round(stats.renewed*100/stats.cohort)+'%':'—'} ({stats.renewed}/{stats.cohort} คน) {stats.pending?'· ผลยังไม่สิ้นสุด':''}</p><p>คืนทุน {stats.recovery===null?'—':(stats.recovery*100).toFixed(1)+'%'} · เจ้าของลงทุนสะสม {fmt(stats.invested)} บาท</p><h2>ยอดขายรายวิชา</h2><List rows={all('SELECT l.subject,COUNT(*) courses,SUM(net) sales FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE b.paid_day BETWEEN ? AND ? GROUP BY l.subject',from,to)} render={r=><>{String(r.subject)} · {r.courses} คอร์ส · {fmt(r.sales)} บาท</>}/>{form('ตั้งเป้ายอดขายรายเดือน','target',<>{mon}{amount}</>)}<List rows={all('SELECT * FROM sales_targets ORDER BY month DESC')} render={r=><>{String(r.month)} · เป้า {fmt(r.amount)} บาท · ยอดขาย {fmt(db.prepare("SELECT SUM(net) v FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE substr(paid_day,1,7)=?").get(r.month)?.v)} บาท</>}/></>}
 </section></Shell>
}


import {Expenses,Payroll} from './expense-payroll'
