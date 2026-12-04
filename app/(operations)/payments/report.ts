import type {DatabaseSync} from 'node:sqlite'
export type ReportFilters={from?:string,to?:string,search?:string,status?:string,method?:string}
export function billingReport(db:DatabaseSync,q:ReportFilters){
 const filters=[q.from||'',q.to||'9999-12-31','%'+(q.search||'').trim()+'%',q.status||'']
 const bills=db.prepare(`SELECT b.*,p.name,COALESCE((SELECT SUM(amount) FROM school_effective_payments WHERE bill=b.id),0) paid,m.reason,m.replaces
 FROM school_bills b JOIN school_people p ON p.id=b.person LEFT JOIN school_bill_meta m ON m.bill=b.id
 WHERE b.date BETWEEN ? AND ? AND (p.name||' INV-'||b.id) LIKE ? AND (?='' OR b.status=?) AND (?='' OR EXISTS(SELECT 1 FROM school_effective_payments t WHERE t.bill=b.id AND t.method=?)) ORDER BY b.id DESC`).all(...filters,filters[3],q.method||'',q.method||'')
 const receipts=db.prepare(`SELECT r.*,p.name,v.reason FROM school_payments r JOIN school_bills b ON b.id=r.bill JOIN school_people p ON p.id=b.person LEFT JOIN school_payment_voids v ON v.payment=r.id
 WHERE r.date BETWEEN ? AND ? AND (p.name||' RC-'||r.id||' INV-'||b.id) LIKE ? AND (?='' OR b.status=?) AND (?='' OR r.method=?) ORDER BY r.id DESC`).all(...filters,filters[3],q.method||'',q.method||'')
 return {bills,receipts}
}
