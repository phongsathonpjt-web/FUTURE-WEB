import {gpReport} from './gp.ts'
import ExcelJS from 'exceljs'
import type {DatabaseSync} from 'node:sqlite'
import {reportView,stockView,gpIssues} from './inventory.ts'
import {worksheetCode} from './inventory-catalog.ts'
export async function inventoryWorkbook(db:DatabaseSync,month:string,domain:'stock'|'report'){
  const book=new ExcelJS.Workbook()
  function sheet(title:string,headers:string[],widths:number[]){
    const s=book.addWorksheet(title,{views:[{state:'frozen',ySplit:1}]})
    s.columns=headers.map((header,i)=>({header,width:widths[i]??18}))
    s.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}}
    s.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF14564C'}}
    s.autoFilter={from:{row:1,column:1},to:{row:1,column:headers.length}}
    return s
  }
  if(domain==='report'){
    const s=sheet(month,['เลขนักเรียน','ชื่อ','วิชา','ระดับเริ่มต้น','ผลการเรียน','จำนวนชุด','หมายเหตุ'],[14,32,18,18,25,12,40])
    for(const g of reportView(db,month)){
      if(!g.rows.length)s.addRow([g.number,g.name,g.subject,'','','','รอกรอก'])
      for(const r of g.rows)s.addRow([g.number,g.name,g.subject,r.level,r.result,r.qty,r.note])
    }
    const gp=sheet('GP คอร์ส',['นักเรียน','วิชา','หน่วยชั่วโมง GP','GP บาท'],[30,22,20,20])
    for(const row of gpReport(db,month))gp.addRow([row.name,row.subject,row.hours,Number(row.amount)/100])
    const issues=sheet('ตรวจหลักฐาน GP',['ชื่อ','วิชา','รายการตรวจ'],[32,20,48])
    for(const r of gpIssues(db,month))issues.addRow([r.name,r.subject,'ตรวจใบเสร็จและยอดค่าเรียน'])
  }else{
    const s=sheet(month,['วิชา','ระดับ','รหัสชุด','ยกมา','รับเข้ารวม','เบิกจากรายงาน','นับปลายเดือน','ใช้จริง','ผลต่างจากยอดเบิก','คงเหลือ'],[18,20,18])
    for(const r of stockView(db,month))s.addRow([r.subject,r.level,worksheetCode(r.subject,r.level,r.set_code),r.opening,r.received,r.issued,r.counted,r.actual,r.difference,r.closing])
  }
  return new Uint8Array(await book.xlsx.writeBuffer())
}
