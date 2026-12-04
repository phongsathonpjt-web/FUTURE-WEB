'use client'
import {Button} from '@/components/ui/button'
import {Download,Printer,RefreshCw} from 'lucide-react'
import {useRouter} from 'next/navigation'

export type ExportRow=(string|number)[]
export function DashboardActions({rows}:{rows:ExportRow[]}){
  const router=useRouter()
  async function download(){
    const {Workbook}=await import('exceljs')
    const workbook=new Workbook(),sheet=workbook.addWorksheet('ภาพรวมและรายงาน')
    sheet.addRows(rows)
    sheet.columns.forEach(column=>{column.width=32})
    const url=URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()]))
    const anchor=document.createElement('a')
    anchor.href=url;anchor.download='FUTURE-dashboard.xlsx';anchor.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <div className="dashboard-actions"><Button variant="outline" onClick={()=>router.refresh()}><RefreshCw/>รีเฟรช</Button><Button variant="outline" onClick={download}><Download/>ส่งออก Excel</Button><Button onClick={()=>window.print()}><Printer/>พิมพ์รายงาน</Button></div>
}
export function MonthPicker({month,max}:{month:string,max:string}){
  const router=useRouter()
  return <label className="finance-filter-month">เลือกเดือน<input type="month" aria-label="เลือกเดือนสรุปการเงิน" defaultValue={month} max={max} onChange={e=>{if(e.target.validity.valid&&e.target.value)router.push('/dashboard?month='+e.target.value)}}/></label>
}
