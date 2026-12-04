import ExcelJS from 'exceljs'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {billingReport} from '../report'
export async function GET(req:Request){
 await requireMenu('payments')
 const query=Object.fromEntries(new URL(req.url).searchParams),{bills,receipts}=billingReport(schoolDb(),query)
 const invoices=bills.map(b=>({'เลขบิล':'INV-'+b.id,'วันที่':String(b.date),'นักเรียน':String(b.name),'สถานะ':String(b.status),'ยอดเต็ม (บาท)':Number(b.total)/100,'ชำระ (บาท)':Number(b.paid)/100,'ค้างชำระ (บาท)':b.status==='open'?(Number(b.total)-Number(b.paid))/100:0,'เหตุผลยกเลิก':String(b.reason||'')}))
 const payments=receipts.map(r=>({'ใบเสร็จ':'RC-'+r.id,'เลขบิล':'INV-'+r.bill,'วันที่':String(r.date),'นักเรียน':String(r.name),'วิธีชำระ':String(r.method),'ชำระ (บาท)':Number(r.amount)/100,'รับจริง (บาท)':Number(r.received)/100,'สถานะ':r.reason?'ยกเลิก':'รับชำระ','เหตุผลยกเลิก':String(r.reason||'')}))
 const json=query.format==='json',headers={'Content-Disposition':'attachment; filename="payments.'+(json?'json':'xlsx')+'"','Cache-Control':'private, no-store'}
 if(json)return Response.json({invoices,payments},{headers})
 const book=new ExcelJS.Workbook()
 for(const [name,rows,emptyHeaders] of [['บิล',invoices,['เลขบิล','วันที่','นักเรียน','สถานะ','ยอดเต็ม (บาท)','ชำระ (บาท)','ค้างชำระ (บาท)','เหตุผลยกเลิก']],['การรับชำระ',payments,['ใบเสร็จ','เลขบิล','วันที่','นักเรียน','วิธีชำระ','ชำระ (บาท)','รับจริง (บาท)','สถานะ','เหตุผลยกเลิก']]] as const){
   const sheet=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1}]})
   sheet.columns=(rows[0]?Object.keys(rows[0]):[...emptyHeaders]).map(header=>({header,key:header,width:22}))
   rows.forEach(row=>sheet.addRow(row))
 }
 return new Response(new Uint8Array(await book.xlsx.writeBuffer()),{headers:{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}})
}
