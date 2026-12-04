import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initFinance} from '@/lib/school/finance'
import {notFound} from 'next/navigation'
export default async function Voucher({params}:{params:Promise<{id:string}>}){
 await requireMenu('expenses');const db=schoolDb();initFinance(db)
 const v=db.prepare('SELECT * FROM vouchers WHERE id=? AND day IS NOT NULL').get(Number((await params).id));if(!v)notFound()
 const p=JSON.parse(String(v.profile||'{}'))
 return <main><style>{'@page{size:A5;margin:12mm}'}</style><h1>{p.name}</h1><p>{p.address} {p.phone}</p><h2>ใบสำคัญจ่าย PV-{v.id}</h2><p>{String(v.title)} · {String(v.day)}</p><p>ยอดจ่ายจริง {(Number(v.actual)/100).toFixed(2)} บาท · {v.account==='cash'?'เงินสด':'โอนเงิน'}</p></main>
}
