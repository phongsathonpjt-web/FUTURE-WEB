import {DocumentSheet} from '@/app/document-sheet'
import {notFound} from 'next/navigation'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initFinance} from '@/lib/school/finance'
import {money} from '../../../expense-payroll'

export default async function Slip({params,searchParams}:{params:Promise<{id:string}>,searchParams:Promise<{document?:string}>}){
 await requireMenu('payroll')
 const db=schoolDb();initFinance(db)
 const w=db.prepare('SELECT w.*,COALESCE(d.name,p.name) name,d.days,d.leave_days,d.notes,v.actual,v.day,v.account,v.profile FROM wages w JOIN personnel p ON p.id=w.person JOIN vouchers v ON v.id=w.pv LEFT JOIN wage_details d ON d.wage=w.id WHERE w.id=?').get(Number((await params).id))
 if(!w)notFound()
 const profile=JSON.parse(String(w.profile||'{}')),voucher=(await searchParams).document==='pv'
 return <DocumentSheet profile={profile} title={voucher?'ใบสำคัญจ่าย':'สลิปเงินเดือน'} number={voucher?'PV-'+w.pv:'เงินเดือน #'+w.id} day={String(w.day)} back="/payroll" backLabel="กลับไปจ่ายเงินเดือน" signatures={voucher?['ผู้รับเงิน','ผู้จ่ายเงิน','ผู้อนุมัติ']:['ผู้รับเงิน','ผู้จ่ายเงิน']}>
 <p>{String(w.name)} · งวด {String(w.period)} · จ่ายวันที่ {String(w.day)} ทาง{w.account==='cash'?'เงินสด':'ธนาคาร'}</p>
 <p>จ่ายจริง {money(w.actual)} บาท · PV-{String(w.pv)}</p>{!voucher&&<><h3>ฉบับจ่ายจริง</h3><table><thead><tr><th>รายการค่าตอบแทน</th><th>จำนวนเงิน (บาท)</th></tr></thead><tbody>{[['ฐานค่าจ้าง',w.base],['เงินเพิ่ม',w.extra],['รายการหัก',w.deduction],['ยอดสุทธิที่จ่าย',w.actual]].map(([label,value])=><tr key={String(label)}><td>{String(label)}</td><td>{money(value)}</td></tr>)}</tbody></table>
 <p>วันทำงาน {String(w.days??'—')} · วันลา {String(w.leave_days??'—')} · {String(w.notes??'')}</p>
 {db.prepare('SELECT * FROM wage_revisions WHERE wage=? ORDER BY id').all(w.id).map((r,i)=><section key={String(r.id)}><h3>ฉบับแก้ไข {i+1}</h3><p>{String(r.day)} · {String(r.actor)} · {String(r.reason)}</p>
 <p>ฐาน {money(r.base)} · เพิ่ม {money(r.extra)} · หัก {money(r.deduction)} · สุทธิ {money(Number(r.base)+Number(r.extra)-Number(r.deduction))} · ส่วนต่าง {money(r.difference)} บาท</p></section>)}</>}</DocumentSheet>
}
