'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {initInventory,setStock,closeStock,reopen,monthKey} from '@/lib/school/inventory'
export async function submitStock(data:FormData){
  const user=await requireMenu('stock'),db=schoolDb()
  initInventory(db)
  const month=monthKey(String(data.get('month'))),version=Number(data.get('version')),actor=user.id+' · '+user.name,task=data.get('task')
  const params=new URLSearchParams({month,subject:String(data.get('subject')??''),level:String(data.get('level')??'')})
  if(['count','receive','report'].includes(String(data.get('tab'))))params.set('tab',String(data.get('tab')))
  try{
    if(task==='close')closeStock(db,month,version,actor)
    else if(task==='reopen')reopen(db,month,'stock',String(data.get('reason')??''),version,actor)
    else if(task==='received'||task==='counted'){
      const qty=String(data.get('quantity')??'').trim()
      setStock(db,month,String(data.get('item')),task,qty?Number(qty):NaN,version,actor)
    }else throw Error('คำสั่งไม่ถูกต้อง')
    params.set('saved','1')
  }catch(e){params.set('error',e instanceof Error?e.message:'บันทึกไม่สำเร็จ')}
  revalidatePath('/stock')
  redirect('/stock?'+params)
}
