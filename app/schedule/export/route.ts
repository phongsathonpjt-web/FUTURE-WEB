import ExcelJS from 'exceljs'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initLessons} from '@/lib/school/lessons'

export async function GET(request: Request) {
  await requireMenu('schedule')
  const month = new URL(request.url).searchParams.get('month')
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return new Response('เดือนที่เลือกไม่ถูกต้อง', {status: 400})
  }
  const db = schoolDb()
  initLessons(db)
  const lessons = db.prepare(`
    SELECT e.day, e.time, p.name, p.grade, l.subject, e.hours
    FROM lessons e JOIN school_lines l ON l.id=e.line
    JOIN school_bills b ON b.id=l.bill JOIN school_people p ON p.id=b.person
    WHERE substr(e.day,1,7)=? AND e.state IN ('planned','attended') AND b.status IN ('paid','open')
    ORDER BY e.day, e.time, p.name
  `).all(month)
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('ตารางเรียน')
  sheet.addRow(['วันที่','เวลา','ชื่อนักเรียน','ระดับชั้น','วิชา','ชั่วโมง'])
  for (const row of lessons) sheet.addRow([row.day,row.time,row.name,row.grade,row.subject,row.hours])
  sheet.columns.forEach((column, i) => { column.width = [16,12,32,16,24,12][i] })
  sheet.getRow(1).font = {bold: true}
  return new Response(new Uint8Array(await workbook.xlsx.writeBuffer()), {headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="schedule-'+month+'.xlsx"',
    'Cache-Control': 'private, no-store',
  }})
}
