import Link from 'next/link'
import {notFound} from 'next/navigation'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {documentData} from '@/lib/school/billing'
import {saveSchool} from '../actions'
import {PrintButton} from './PrintButton'

const money=(v:unknown)=>(Number(v)/100).toLocaleString('th-TH',{minimumFractionDigits:2})
export async function BillingDocument({kind,id,doc}:{kind:'receipt'|'invoice',id:number,doc?:string}){
 await requireMenu('payments')
 const db=schoolDb(), documents=db.prepare('SELECT id,version,issued FROM school_documents WHERE kind=? AND source=? ORDER BY version').all(kind,id)
 const selected=doc?documents.find(d=>String(d.id)===doc):documents[0]
 if(doc&&!selected)notFound()
 let data:ReturnType<typeof documentData>
 if(selected)data=JSON.parse(String(db.prepare('SELECT body FROM school_documents WHERE id=?').get(selected.id)!.body))
 else{
   const old=kind==='receipt'?db.prepare('SELECT profile FROM school_payments WHERE id=?').get(id):db.prepare('SELECT id FROM school_bills WHERE id=?').get(id)
   if(!old)notFound()
   data=documentData(db,kind,id,String(old.profile||JSON.stringify(db.prepare('SELECT * FROM school_settings WHERE id=1').get())))
 }
 const {profile,student,bill,lines,receipt,payments}=data
 const paid=payments.reduce((sum,p)=>sum+Number(p.amount),0)
 const voided=kind==='receipt'?db.prepare('SELECT reason FROM school_payment_voids WHERE payment=?').get(id):db.prepare('SELECT reason FROM school_bill_meta JOIN school_bills ON school_bills.id=bill WHERE bill=? AND status=?').get(id,'cancelled')
 const action=saveSchool.bind(null,'payments'),prefix=receipt?'RC':'INV'
 return <main className="document"><style>{`@page{size:A5;margin:9mm}.document{max-width:148mm;margin:auto;padding:20px;font:14px/1.5 system-ui;color:#153c35;background:white}.document h1,.document h2{font-weight:bold;font-size:21px}.document p{margin:6px 0}.document table{width:100%;border-collapse:collapse;margin:15px 0}.document td,.document th{border-bottom:1px solid #bbb;padding:5px;text-align:left}.document nav{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:20px}.document nav a,.document button{text-decoration:underline}.document button{cursor:pointer}@media print{.document nav{display:none}.document{padding:0;max-width:none}.document tr{break-inside:avoid}}`}</style>
 <nav><Link href="/payments">กลับไปรับชำระเงิน</Link><PrintButton/>{documents.map(d=><Link key={String(d.id)} href={'/payments/'+kind+'/'+id+'?doc='+d.id}>{Number(d.version)===1?'ต้นฉบับ':'ฉบับที่ '+d.version}</Link>)}<form action={action}><input type="hidden" name="op" value="reissue"/><input type="hidden" name="kind" value={kind}/><input type="hidden" name="id" value={id}/><button>ออกฉบับใหม่ด้วยข้อมูลปัจจุบัน</button></form></nav>
 <h1>{profile.name||'FUTURE'}</h1><p>{profile.address} {profile.phone}</p><h2>{receipt?(receipt.kind==='full'?'ใบเสร็จรับเงินยอดเต็ม':'ใบเสร็จรับเงินมัดจำ'):'ใบแจ้งหนี้'} {prefix}-{id}</h2>
 {voided&&<strong>ยกเลิกแล้ว · {String(voided.reason)}</strong>}
 <p>วันที่รายการ {String(receipt?.date||bill.date)} {selected&&'· ฉบับที่ '+selected.version+' ออกเมื่อ '+selected.issued}</p>
 <p>ผู้เรียน {String(student.name)} · {String(student.grade)} · {String(student.phone)}</p>
 <table><thead><tr><th>คอร์ส</th><th>ชั่วโมง</th><th>ค่าเรียนสุทธิ (บาท)</th></tr></thead><tbody>{lines.map((l,i)=><tr key={i}><td>{String(l.name)}</td><td>{String(l.hours)}</td><td>{money(l.net)}</td></tr>)}</tbody></table>
 <p>ส่วนลดที่หักจากค่าเรียนแล้ว {money(bill.discount)} บาท</p><p>ค่าแรกเข้า {money(bill.entry_fee)} บาท · ค่าหนังสือ {money(bill.books)} บาท</p><strong>ยอดบิล INV-{String(bill.id)} รวม {money(bill.total)} บาท</strong>
 {receipt&&<><p>ยอดใบเสร็จ {money(receipt.kind==='full'?bill.total:receipt.amount)} บาท</p><p>ชำระครั้งนี้ {money(receipt.amount)} บาท · ค่าบริการบัตร {money(Number(receipt.received)-Number(receipt.amount))} บาท</p><p>รับเงินจริง {money(receipt.received)} บาท · คงค้าง {money(Number(bill.total)-paid)} บาท</p><h3>ประวัติการรับเงิน ณ วันที่ออกใบเสร็จ</h3>{payments.map(p=><p key={String(p.id)}>RC-{String(p.id)} · {String(p.date)} · {money(p.amount)} บาท</p>)}</>}
 </main>
}
