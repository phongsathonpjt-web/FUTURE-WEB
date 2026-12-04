'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {bookLesson,correctLesson,initLessons,moveLessons,removeSlot,saveHours,saveHoliday,saveSlot} from '@/lib/school/lessons'

export async function changeLesson(form:FormData){
  await requireMenu('schedule')
  const db=schoolDb(),s=(key:string)=>String(form.get(key)||''),id=Number(s('id'))
  const params=new URLSearchParams()
  if(s('week'))params.set('week',s('week'))
  if(s('person'))params.set('person',s('person'))
  try{
    initLessons(db)
    switch(s('operation')){
      case 'book': bookLesson(db,Number(s('line')),s('day'),s('time'),Number(s('weeks')||1));break
      case 'move': moveLessons(db,id,s('scope') as 'one'|'slot'|'remaining',s('target')||null,s('time'),s('reason'),s('expected'));break
      case 'correct': correctLesson(db,id,s('state') as 'attended'|'waiting'|'cancelled',s('reason'));break
      default:throw Error('ไม่รู้จักคำสั่ง')
    }
    params.set('saved','1')
  }catch(e){params.set('error',e instanceof Error?e.message:'บันทึกไม่สำเร็จ')}
  revalidatePath('/schedule')
  redirect('/schedule?'+params)
}
export async function changeCalendar(form:FormData){
  await requireMenu('settings')
  const db=schoolDb(),s=(key:string)=>String(form.get(key)||''),weekday=Number(s('weekday'))
  let query='saved=1'
  try{
    switch(s('operation')){
      case 'hours':saveHours(db,weekday,s('opens'),s('closes'),s('active')==='on');break
      case 'slot':saveSlot(db,{weekday:s('day')?new Date(s('day')).getUTCDay():weekday,day:s('day')||undefined,time:s('time'),hours:Number(s('hours')),capacity:Number(s('capacity'))});break
      case 'remove':removeSlot(db,weekday,s('time'),s('day')||undefined);break
      case 'reopen':initLessons(db);db.prepare('DELETE FROM lesson_holidays WHERE day=?').run(s('day'));break
      case 'holiday':saveHoliday(db,s('day'),s('reason'));break
      default:throw Error('ไม่รู้จักคำสั่ง')
    }
  }catch(e){query='error='+encodeURIComponent(e instanceof Error?e.message:'บันทึกไม่สำเร็จ')}
  revalidatePath('/schedule')
  revalidatePath('/appointments')
  redirect('/schedule/settings?'+query)
}
