import {DocumentSheet} from '@/app/document-sheet'
import {money} from '../../../expense-payroll'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initFinance} from '@/lib/school/finance'
import {notFound} from 'next/navigation'
export default async function Voucher({params}:{params:Promise<{id:string}>}){
 await requireMenu('expenses');const db=schoolDb();initFinance(db)
 const v=db.prepare('SELECT * FROM vouchers WHERE id=? AND day IS NOT NULL').get(Number((await params).id));if(!v)notFound()
 const p=JSON.parse(String(v.profile||'{}'))
 return <DocumentSheet profile={p} title="ใบสำคัญจ่าย" number={'PV-'+v.id} day={String(v.day)} back="/expenses" backLabel="กลับไปค่าใช้จ่าย" signatures={['ผู้รับเงิน','ผู้จ่ายเงิน','ผู้อนุมัติ']}>
   <p>งวด {String(v.period)} · วิธีจ่าย {v.account==='cash'?'เงินสด':'โอนเงิน'}</p>
   <table><thead><tr><th>#</th><th>รายละเอียดรายการจ่าย</th><th>จำนวนเงิน (บาท)</th></tr></thead><tbody><tr><td>1</td><td>{String(v.title)}</td><td>{money(v.actual)}</td></tr></tbody></table>
   <strong>ยอดจ่ายจริง {money(v.actual)} บาท</strong>
 </DocumentSheet>
}