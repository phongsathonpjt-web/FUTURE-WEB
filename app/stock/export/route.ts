import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initInventory,monthKey} from '@/lib/school/inventory'
import {inventoryWorkbook} from '@/lib/school/inventory-export'
export async function GET(request:Request){
  await requireMenu('stock')
  const db=schoolDb()
  initInventory(db)
  const month=monthKey(new URL(request.url).searchParams.get('month')??'')
  const file=await inventoryWorkbook(db,month,'stock')
  return new Response(file,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="stock-'+month+'.xlsx"','Cache-Control':'private, no-store'}})
}
