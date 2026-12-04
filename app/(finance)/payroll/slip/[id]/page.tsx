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
 return <main><style>{'@page{size:A5;margin:12mm}'}</style><h1>{profile.name}</h1><p>{profile.address} {profile.phone}</p><h2>{voucher?'ใบสำคัญจ่าย PV-'+w.pv:'สลิปเงินเดือน'}</h2>
 <p>{String(w.name)} · งวด {String(w.period)} · จ่ายวันที่ {String(w.day)} ทาง{w.account==='cash'?'เงินสด':'ธนาคาร'}</p>
 <p>จ่ายจริง {money(w.actual)} บาท · PV-{String(w.pv)}</p>{!voucher&&<><h3>ฉบับจ่ายจริง</h3><p>ฐาน {money(w.base)} · เพิ่ม {money(w.extra)} · หัก {money(w.deduction)} บาท</p>
 <p>วันทำงาน {String(w.days??'—')} · วันลา {String(w.leave_days??'—')} · {String(w.notes??'')}</p>
 {db.prepare('SELECT * FROM wage_revisions WHERE wage=? ORDER BY id').all(w.id).map((r,i)=><section key={String(r.id)}><h3>ฉบับแก้ไข {i+1}</h3><p>{String(r.day)} · {String(r.actor)} · {String(r.reason)}</p>
 <p>ฐาน {money(r.base)} · เพิ่ม {money(r.extra)} · หัก {money(r.deduction)} · สุทธิ {money(Number(r.base)+Number(r.extra)-Number(r.deduction))} · ส่วนต่าง {money(r.difference)} บาท</p></section>)}</>}</main>
}
