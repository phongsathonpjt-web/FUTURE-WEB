'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initInventory,saveReport,closeReport,reopen,monthKey} from '@/lib/school/inventory'

export async function submitReport(data:FormData){
  const user=await requireMenu('monthly-report')
  const db=schoolDb()
  initInventory(db)
  const month=monthKey(String(data.get('month'))),version=Number(data.get('version')),actor=user.id+' · '+user.name
  const dest='/monthly-report?month='+month+(data.get('task')==='save'?'&person='+Number(data.get('person')):'')
  let message=''
  try{
    switch(data.get('task')){
      case 'close': closeReport(db,month,version,actor);break
      case 'reopen': reopen(db,month,'report',String(data.get('reason')??''),version,actor);break
      case 'save': {
        const rows=data.getAll('row').map(value=>{
          const id=String(value),qty=String(data.get('qty-'+id)??'').trim()
          return {id,qty:qty===''?NaN:Number(qty),level:String(data.get('level-'+id)??''),result:String(data.get('result-'+id)??'').trim(),note:String(data.get('note-'+id)??'').trim()}
        })
        saveReport(db,month,Number(data.get('person')),String(data.get('subject')),rows,version,actor)
        break
      }
      default:throw Error('คำสั่งไม่ถูกต้อง')
    }
  }catch(e){message=e instanceof Error?e.message:'บันทึกไม่สำเร็จ'}
  revalidatePath('/monthly-report')
  revalidatePath('/stock')
  redirect(dest+(message?'&error='+encodeURIComponent(message):'&saved=1'))
}
