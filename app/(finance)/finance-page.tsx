import {LedgerTable} from '@/components/ui/ledger-table'
import {SummaryStrip} from '@/components/ui/summary-strip'
import {FormDialog} from '@/components/ui/form-dialog'

import { Input as UiInput } from "@/components/ui/input"
import { Textarea as UiTextarea } from "@/components/ui/textarea"
import { Button as UiButton } from "@/components/ui/button"

import Link from 'next/link'
import {randomUUID} from 'node:crypto'
import type {ReactNode} from 'react'
import {requireMenu} from '@/lib/auth'
import {Shell} from '@/app/school-shell'
import {schoolDb} from '@/lib/school/server'
import {today,validDate} from '@/lib/school/billing'
import {balances,initFinance,depreciation} from '@/lib/school/finance'
import {saveFinance} from './actions'
const titles:Record<string,string>={expenses:'ค่าใช้จ่าย',assets:'ทรัพย์สิน',loans:'สินเชื่อ',payroll:'จ่ายเงินเดือน',capital:'เงินทุน',dashboard:'ภาพรวมและรายงาน'}
const fmt=(n:unknown)=>(Number(n)/100).toLocaleString('th-TH',{minimumFractionDigits:2})
function F({n,l,t='text',v,required=true}:{n:string,l:string,t?:string,v?:string,required?:boolean}){return <label>{l}<UiInput name={n} type={t} step={t==='number'?'0.01':undefined} defaultValue={v} required={required}/></label>}
function Account(){return <label>แหล่งเงิน<select name="account"><option value="bank">บัญชีธนาคาร</option><option value="cash">เงินสด</option></select></label>}
type Row=Record<string,string|number|bigint|Uint8Array|null>
function List({rows,render,columns,empty='ยังไม่มีรายการ'}:{rows:Row[],render:(r:Row)=>ReactNode,empty?:string,columns?:[string,(r:Row)=>ReactNode][]}){
 if(columns)return <div className="ledger-wrap"><LedgerTable><thead><tr>{columns.map(([name])=><th key={name}>{name}</th>)}<th>จัดการ</th></tr></thead><tbody>{rows.map(r=><tr key={String(r.id)} id={r.principal!=null?'loan-'+r.id:undefined}>{columns.map(([name,value])=><td key={name}>{value(r)}</td>)}<td><FormDialog title={String(r.name||r.day)} trigger="รายละเอียด">{render(r)}</FormDialog></td></tr>)}{!rows.length&&<tr><td colSpan={columns.length+1}>{empty}</td></tr>}</tbody></LedgerTable></div>
 return rows.length?<div className="record-list">{rows.map((r,i)=><article key={String(r.id??i)}>{render(r)}</article>)}</div>:<p>{empty}</p>}
export async function FinancePage({menu,query}:{menu:string,query:Promise<Record<string,string|undefined>>}){
 const user=await requireMenu(menu),db=schoolDb();initFinance(db)
 const q=await query,now=today()
 const day=<F n="day" l="วันที่ทำรายการ" t="date" v={now}/>, amount=<F n="amount" l="จำนวนเงิน (บาท)" t="number"/>
 const rowsInput=<label>กำหนดชำระ เงินต้น ดอกเบี้ย (หนึ่งงวดต่อบรรทัด)<UiTextarea name="rows" placeholder="2027-01-15 5000 200"/></label>
 function form(title:string,action:string,fields:ReactNode){return <FormDialog title={title} primary={["new","create","draft","person"].includes(action)}><form action={saveFinance.bind(null,menu)}><input type="hidden" name="action" value={action}/><input type="hidden" name="request" value={randomUUID()}/>{fields}<UiButton>{title}</UiButton></form></FormDialog>}
 const all=(sql:string,...p:(string|number)[])=>db.prepare(sql).all(...p)
 const stat=(sql:string,...p:string[])=>Number(db.prepare(sql).get(...p)?.v||0)
 let to=q.to||now
 try{validDate(to)}catch{to=now}
 const b=balances(db,to)
 const capitalKinds=[['cash-opening','เงินสดหรือธนาคารยกมา'],['investment-opening','เงินลงทุนเจ้าของสะสมยกมา'],['profit-opening','กำไรสะสมยกมา'],['loss-opening','ขาดทุนสะสมยกมา'],['deposit','เจ้าของเติมทุน'],['withdraw','ถอนทุน'],['distribute','แบ่งกำไร'],['transfer','โอนระหว่างเงินสดกับธนาคาร']]
 const actions:Record<string,()=>ReactNode>={loans:()=>form('บันทึกเงินกู้รับเข้าธนาคาร','new',<><F n="name" l="ชื่อสัญญา"/>{day}{amount}{rowsInput}</>),
assets:()=>form('ขึ้นทะเบียนทรัพย์สิน','new',<><F n="name" l="ชื่อทรัพย์สิน"/><F n="location" l="สถานที่เก็บ"/>{day}{amount}<label>วิธีซื้อ<select name="mode"><option value="cash">ซื้อสด</option><option value="installment">ผ่อนชำระ</option></select></label><F n="down" l="เงินดาวน์เมื่อซื้อผ่อน" t="number" v="0"/><Account/><label>PV ที่จ่ายแล้ว<select name="pv"><option value="">ออก PV เมื่อมีเงินจ่าย</option>{all("SELECT * FROM vouchers WHERE source='expense' AND day IS NOT NULL").map(v=><option key={String(v.id)} value={String(v.id)}>PV-{v.id} · {fmt(v.actual)}</option>)}</select></label>{rowsInput}</>),
capital:()=>form('บันทึกรายการเงินทุน','move',<><label>รายการ<select name="kind">{capitalKinds.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>{day}<Account/>{amount}<F n="notes" l="หมายเหตุ" required={false}/></>)}
 return <Shell user={user} title={titles[menu]} headingAction={actions[menu]?.()}><section className={menu==='dashboard'?'finance dashboard':'finance'}>{q.error&&<p role="alert">{q.error}</p>}
 {menu==='expenses'&&<Expenses db={db} query={q}/>}
 {menu==='payroll'&&<Payroll db={db}/>}
 {menu==='loans'&&<><SummaryStrip items={[["เงินต้นคงเหลือ",fmt(stat('SELECT SUM(principal) v FROM installments WHERE pv IS NULL'))+' บาท'],["ชำระเงินต้นแล้ว",fmt(stat('SELECT SUM(principal) v FROM installments WHERE pv IS NOT NULL'))+' บาท'],["จำนวนสัญญา",stat('SELECT COUNT(*) v FROM loans')+' สัญญา']]}/><List columns={[[ 'ชื่อสัญญา',r=>String(r.name)],['วันที่รับเงินกู้',r=>String(r.day)],['เงินต้นตามสัญญา',r=>fmt(r.principal)]]} rows={all('SELECT * FROM loans ORDER BY id DESC')} render={r=><><strong>{String(r.name)}</strong><p>ต้นสัญญา {fmt(r.principal)} · เงินต้นคงเหลือ {fmt(db.prepare('SELECT SUM(principal) v FROM installments WHERE loan=? AND pv IS NULL').get(r.id)?.v)} บาท</p>{form('ปิดสัญญาล่วงหน้า','close',<><input type='hidden' name='loan' value={String(r.id)}/>{day}<Account/><F n='interest' l='ดอกเบี้ยปิดสัญญา' t='number' v='0'/><F n='penalty' l='ค่าธรรมเนียมและค่าปรับ' t='number' v='0'/></>)}{all('SELECT * FROM installments WHERE loan=? ORDER BY due',Number(r.id)).map(i=><div key={String(i.id)}><p>{String(i.due)} · ต้น {fmt(i.principal)} + ดอกเบี้ย {fmt(i.interest)} บาท {i.pv?'· PV-'+i.pv:''}</p>{!i.pv&&form('จ่ายครบงวด','pay',<><input type="hidden" name="installment" value={String(i.id)}/>{day}<Account/><F n="penalty" l="ค่าปรับ (บาท)" t="number" v="0"/></>)}</div>)}</>}/></>}
 {menu==='assets'&&<><SummaryStrip items={[["มูลค่าทรัพย์สินตามราคาทุน",fmt(stat('SELECT SUM(cost) v FROM assets'))+' บาท'],["จำนวนทรัพย์สินรวม",stat('SELECT COUNT(*) v FROM assets')+' รายการ'],["เลิกใช้แล้ว",stat('SELECT COUNT(*) v FROM assets WHERE retired IS NOT NULL')+' รายการ']]}/><List columns={[[ 'ทรัพย์สิน',r=>String(r.name)],['สถานที่',r=>String(r.location)],['วันที่ซื้อ',r=>String(r.day)],['ราคาทุน',r=>fmt(r.cost)],['สถานะ',r=>r.retired?'เลิกใช้':'ใช้งาน']]} rows={all('SELECT * FROM assets ORDER BY id DESC')} render={r=><><strong>{String(r.name)} · {String(r.location)}</strong><p>มูลค่าสุทธิ {fmt(Number(r.cost)-depreciation(Number(r.cost),String(r.day),now,r.retired?String(r.retired):null))} บาท</p><p>ทุน {fmt(r.cost)} บาท · {String(r.day)} {r.pv?'· PV-'+r.pv:''}</p>{all('SELECT i.id,i.due,i.pv,l.id AS loan FROM loans l JOIN installments i ON i.loan=l.id WHERE l.asset=? ORDER BY due',Number(r.id)).map(i=><p key={String(i.id)}><Link href={'/loans#loan-'+i.loan}>งวด {String(i.due)}</Link>{i.pv?' · PV-'+i.pv:' · ค้างจ่าย'}</p>)}{r.retired?<p>เลิกใช้ {String(r.retired)}</p>:form('เลิกใช้ทรัพย์สิน','retire',<><input type="hidden" name="asset" value={String(r.id)}/>{day}</>)}</>}/></>}
 {menu==='capital'&&<><SummaryStrip items={[["เงินสดคงเหลือ",fmt(b.cash)+" บาท"],["เงินในบัญชีธนาคาร",fmt(b.bank)+" บาท"],["ยอดเงินรวม",fmt(b.cash+b.bank)+" บาท"]]}/><h2>รายการเงินทุน</h2><div className="ledger-wrap"><LedgerTable><thead><tr><th>วันที่</th><th>ประเภท</th><th>บัญชี</th><th>จำนวนเงิน (บาท)</th><th>หมายเหตุ</th></tr></thead><tbody>{all("SELECT * FROM capital_events ORDER BY day DESC,id DESC").map(row=><tr key={String(row.id)}><td>{String(row.day)}</td><td>{capitalKinds.find(([kind])=>kind===row.kind)?.[1]||String(row.kind)}</td><td>{row.account==="cash"?"เงินสด":"ธนาคาร"}</td><td>{fmt(row.amount)}</td><td>{String(row.notes||"—")}</td></tr>)}</tbody></LedgerTable></div><h2>ตรวจนับเงินคงเหลือ</h2>{form('บันทึกผลตรวจนับ','count',<>{day}<Account/><F n="amount" l="ยอดตรวจนับจริง" t="number"/></>)}<List columns={[[ 'วันที่ตรวจนับ',r=>String(r.day)],['บัญชี',r=>r.account==='cash'?'เงินสด':'ธนาคาร'],['นับจริง',r=>fmt(r.actual)],['ผลต่าง',r=>fmt(Number(r.actual)-Number(r.expected))]]} rows={all('SELECT * FROM account_counts ORDER BY id DESC')} render={c=><><strong>{String(c.day)} · {c.account==='cash'?'เงินสด':'ธนาคาร'}</strong><p>ผลต่าง {fmt(Number(c.actual)-Number(c.expected))} บาท</p>{!c.adjustment&&Number(c.actual)!==Number(c.expected)&&form('ยืนยันปรับยอด','adjust',<><input type="hidden" name="count" value={String(c.id)}/><F n="reason" l="เหตุผลหลังตรวจสอบ"/></>)}</>}/></>}
 </section></Shell>
}


import {Expenses,Payroll} from './expense-payroll'

