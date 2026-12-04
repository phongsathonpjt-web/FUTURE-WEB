import ExcelJS from 'exceljs'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {expenseRows,initFinance} from '@/lib/school/finance'

export async function GET(request:Request){
 await requireMenu('expenses')
 const db=schoolDb();initFinance(db)
 const q=Object.fromEntries(new URL(request.url).searchParams)
 const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('ใบสำคัญจ่าย')
 sheet.addRow(['เลข PV','รายการ','งวด','วันที่ตั้งรายการ','ยอดแผน (บาท)','วันที่จ่าย','ยอดจริง (บาท)','แหล่งเงิน','ต้นทาง','ประเภทต้นทุน'])
 let rows
 try{rows=expenseRows(db,q)}catch{return new Response('วันที่ไม่ถูกต้อง',{status:400})}
 for(const v of rows)sheet.addRow(['PV-'+v.id,v.title,v.period,v.planned_day??v.period+'-01',Number(v.planned)/100,v.day,v.actual===null?null:Number(v.actual)/100,v.account,v.source,v.cost_type])
 sheet.columns.forEach((col,i)=>{col.width=i===1?36:18})
 sheet.getColumn(5).numFmt='#,##0.00';sheet.getColumn(7).numFmt='#,##0.00'
 return new Response(new Uint8Array(await workbook.xlsx.writeBuffer()),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="expenses.xlsx"','Cache-Control':'private, no-store'}})
}
