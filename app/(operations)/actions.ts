'use server'
import { slotChoices } from '@/lib/school/lessons'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireMenu } from '@/lib/auth'
import { registrationFee,voidPayment,addPromotion,cancelBill,reissue,addCourse,addPerson,atomic,openBill,receiveMoney,today,validDate } from '@/lib/school/billing'
import { schoolDb } from '@/lib/school/server'

export async function saveSchool(menu:string,form:FormData) {
  if(!['courses','payments','students','appointments'].includes(menu)) throw Error('เมนูไม่ถูกต้อง')
  const user=await requireMenu(menu)
  const db=schoolDb()
  const str=(key:string)=>String(form.get(key)||'').trim()
  const money=(key:string)=>{const v=str(key)||'0';if(!/^\d+(\.\d{1,2})?$/.test(v))throw Error('กรอกจำนวนเงินไม่เกินสองตำแหน่ง');return Math.round(Number(v)*100)}
  const person=()=>addPerson(db,{name:str('name'),nickname:str('nickname'),grade:str('grade'),guardian:str('guardian'),phone:str('phone'),notes:str('notes')})
  let next='/'+menu
  try{
    if(menu==='students'){
      if(str('id')){
        const state=str('state'),id=Number(str('id'))
        if(!str('name')||!str('phone')||!['auto','paused','returned'].includes(state))throw Error('ตรวจสอบชื่อ เบอร์โทร และสถานะ')
        atomic(db,()=>{
          db.prepare('UPDATE school_people SET name=?,nickname=?,grade=?,guardian=?,phone=?,notes=? WHERE id=?').run(str('name'),str('nickname'),str('grade'),str('guardian'),str('phone'),str('notes'),id)
          db.prepare('INSERT INTO school_person_state VALUES(?,?) ON CONFLICT(person) DO UPDATE SET state=excluded.state').run(id,state)
        })
        next='/students/'+id
      }else{
        const id=person()
        next=user.grants.includes('payments')?'/payments?person='+id:'/students/'+id
      }
    }
    if(menu==='courses')addCourse(db,{name:str('name'),subject:str('subject'),hours:Number(str('hours')),price:money('price'),days:Number(str('days')),start:str('start'),finish:str('finish')})
    if(menu==='appointments'){
      const status=str('status')
      if(status&&!['รอนัดทดสอบ','ทดสอบแล้ว','ไม่มาตามนัด','ยกเลิก'].includes(status))throw Error('สถานะไม่ถูกต้อง')
      const day=validDate(str('day')),slot=str('slot')
      const previous=str('id')?db.prepare('SELECT day,slot FROM school_appointments WHERE id=?').get(Number(str('id'))):null
      if(!(previous?.day===day&&previous.slot===slot)&&!slotChoices(db,day).some(r=>r.time===slot))throw Error('ไม่มีรอบเปิดในวันและเวลาที่เลือก')
      if(str('id'))db.prepare('UPDATE school_appointments SET day=?,slot=?,status=?,notes=? WHERE id=?').run(day,slot,status,str('notes'),Number(str('id')))
      else atomic(db,()=>{if(!form.getAll('subject').length)throw Error('กรุณาเลือกวิชาทดสอบ');const id=Number(str('person'))||person();db.prepare('INSERT INTO school_appointments(person,day,slot,subjects,status,notes) VALUES(?,?,?,?,?,?)').run(id,day,slot,form.getAll('subject').join(' / '),'รอนัดทดสอบ',str('notes'))})
    }
    if(menu==='payments'){
      const profile=JSON.stringify(db.prepare('SELECT * FROM school_settings WHERE id=1').get())
      if(str('op')==='promotion'){
        addPromotion(db,{name:str('name'),value:money('value'),limit:Number(str('limit')),start:str('start'),finish:str('finish')})
      }else if(str('op')==='void'){
        voidPayment(db,Number(str('id')),str('reason'),String(user.name))
      }else if(str('op')==='cancel'){
        cancelBill(db,Number(str('bill')),str('reason'))
      }else if(str('op')==='reissue'){
        const kind=str('kind')
        if(kind!=='receipt'&&kind!=='invoice')throw Error('ไม่พบเอกสาร')
        const id=Number(str('id')), doc=reissue(db,kind,id,profile)
        next='/payments/'+kind+'/'+id+'?doc='+doc
      }else if(str('bill')){
        const receipt=receiveMoney(db,{bill:Number(str('bill')),date:str('date'),amount:money('amount'),method:str('method'),request:str('request'),profile})
        next='/payments/receipt/'+receipt.id
      }else{
        if(str('appointment')&&!user.grants.includes('appointments'))throw Error('ไม่มีสิทธิ์เชื่อมโยงนัดทดสอบ')
        const courses=form.getAll('course').map(Number)
        const terms=Object.fromEntries(courses.map(id=>[id,{hours:Number(str('hours'+id)),price:money('price'+id),discount:money('discount'+id)}]))
        const result=atomic(db,()=>{const bill=openBill(db,{profile,terms,promotion:Number(str('promotion'))||undefined,replaces:Number(str('replaces'))||undefined,reason:str('reason'),person:Number(str('person')),courses,date:str('date')||today(),request:str('request'),books:money('books'),discount:money('discount'),appointment:Number(str('appointment'))||undefined})
          const mode=str('mode')||'open'
          if(str('reviewTotal')&&money('reviewTotal')!==bill.total)throw Error('ยอดบิลเปลี่ยน กรุณาตรวจรายการใหม่')
          if(mode==='open')return '/payments/invoice/'+bill.id
          if(!['full','deposit'].includes(mode))throw Error('กรุณาเลือกประเภทการรับชำระ')
          const received=mode==='full'?bill.total:money('deposit')
          if(mode==='deposit'&&received>=bill.total)throw Error('ยอดมัดจำต้องน้อยกว่ายอดสุทธิ')
          if(money('reviewTotal')!==bill.total)throw Error('ยอดบิลเปลี่ยน กรุณาตรวจรายการใหม่')
          const receipt=receiveMoney(db,{bill:bill.id,date:str('date'),amount:received,method:str('method'),request:'issue-'+str('request'),profile})
          return '/payments/receipt/'+receipt.id
        })
        next=result
      }
    }
  }catch(e){ const message=e instanceof Error&&!/SQLITE|constraint|UNIQUE|FOREIGN KEY/i.test(e.message)?e.message:'ตรวจสอบข้อมูลแล้วลองอีกครั้ง';next='/'+menu+'?error='+encodeURIComponent(message) }
  revalidatePath('/'+menu);redirect(next)
}

export async function feeForPreview(person:number,date:string){
  await requireMenu('payments')
  return registrationFee(schoolDb(),person,validDate(date))
}
