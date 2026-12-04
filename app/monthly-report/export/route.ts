import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initInventory,monthKey} from '@/lib/school/inventory'
import {inventoryWorkbook} from '@/lib/school/inventory-export'
export async function GET(request:Request){
  await requireMenu('monthly-report')
  const db=schoolDb()
  initInventory(db)
  const month=monthKey(new URL(request.url).searchParams.get('month')??'')
  const file=await inventoryWorkbook(db,month,'report')
  return new Response(file,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="monthly-report-'+month+'.xlsx"','Cache-Control':'private, no-store'}})
}
