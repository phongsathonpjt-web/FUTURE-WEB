'use server'
import {redirect} from 'next/navigation'
import {revalidatePath} from 'next/cache'
import {requireMenu} from '@/lib/auth'
import {schoolDb} from '@/lib/school/server'
import {today,validDate} from '@/lib/school/billing'
import {atomic,once,createExpense,saveTemplate,generateTemplate,draftWage,reviseWage,adjustCount,closeLoan,balances,initFinance,moveCapital,newLoan,payExpense,payInstallment,payWage,postExpense} from '@/lib/school/finance'

export async function saveFinance(menu:string,f:FormData){
 if(!['expenses','payroll','assets','loans','capital','dashboard'].includes(menu))throw Error('เมนูไม่ถูกต้อง')
 const user=await requireMenu(menu),db=schoolDb();initFinance(db)
 const s=(k:string)=>String(f.get(k)||'').trim(), id=(k:string)=>Number(s(k))
 const m=(k:string)=>{const t=s(k)||'0';if(!/^\d+(\.\d{1,2})?$/.test(t))throw Error('ตรวจจำนวนเงิน');return Math.round(Number(t)*100)}
 const d=s('day')||today(), a=s('account')||'bank',kind=s('action'),name=s('name')
 let err=''
 try{
 once(db,user.id,menu,s('request'),()=>{
 const value=m('amount')
 validDate(d);if(d>today())throw Error('วันที่จ่ายจริงอยู่ในอนาคต')
 if(menu==='expenses'){
  if(kind==='pay')payExpense(db,id('pv'),d,a,value)
  else if(kind==='create')createExpense(db,name,s('month'),s('planned_day'),value,s('cost_type'),s('state')==='paid'?{day:d,account:a,actual:s('actual')?m('actual'):value}:undefined)
  else if(kind==='template')saveTemplate(db,name,value,id('month_day'),s('cost_type'))
  else if(kind==='generate')generateTemplate(db,id('template'),s('month'))
 }
 if(menu==='payroll'){
  if(kind==='person'){if(!name||!['รายวัน','รายเดือน'].includes(s('paytype'))||!value)throw Error('ระบุชื่อ ประเภท และอัตราค่าจ้าง');db.prepare('INSERT INTO personnel(name,paytype,rate) VALUES(?,?,?)').run(name,s('paytype'),value)}
  if(kind==='draft')draftWage(db,{person:id('person'),month:s('month'),base:s('base')?m('base'):null,days:id('days'),leave:id('leave'),extra:m('extra'),deduction:m('deduction'),notes:s('notes')})
  if(kind==='revise')reviseWage(db,id('wage'),m('base'),m('extra'),m('deduction'),s('reason'),user.name)
  if(kind==='pay')payWage(db,id('wage'),d,a)
 }
 function loanRows(principal:number){
  return s('rows').split(/\r?\n/).filter(Boolean).map(line=>{const parts=line.trim().split(/\s+/);if(parts.length!==3||parts.slice(1).some(p=>!/^\d+(\.\d{1,2})?$/.test(p)))throw Error('กรอกวันกำหนด เงินต้น และดอกเบี้ย แยกด้วยช่องว่าง');return {due:parts[0],principal:Math.round(Number(parts[1])*100),interest:Math.round(Number(parts[2])*100)}}).filter(()=>principal>0)
 }
 if(menu==='loans'){
  if(kind==='close')closeLoan(db,id('loan'),d,a,m('interest'),m('penalty'))
  if(kind==='new')atomic(db,()=>newLoan(db,name,d,value,loanRows(value)))
  if(kind==='pay')payInstallment(db,id('installment'),d,a,m('penalty'))
 }
 if(menu==='assets'){
  if(kind==='retire'){if(!db.prepare('UPDATE assets SET retired=? WHERE id=? AND day<=? AND retired IS NULL').run(d,id('asset'),d).changes)throw Error('ตรวจวันที่เลิกใช้')}
  else if(kind==='new')atomic(db,()=>{
   if(!value||!name)throw Error('ระบุราคาทุนและชื่อ')
   const down=s('mode')==='cash'?value:m('down');if(down>value)throw Error('เงินดาวน์เกินราคาทุน')
   let pv:number|null=id('pv')||null
   if(pv){const prior=db.prepare("SELECT id FROM vouchers WHERE id=? AND actual=? AND day=? AND source='expense'").get(pv,down,d);if(!prior||!down)throw Error('PV ต้องตรงกับวันที่และยอดจ่ายจริง')}
   else if(down){
    pv=postExpense(db,name,d.slice(0,7),down,'assets')
    db.prepare('UPDATE vouchers SET day=?,actual=?,account=?,profile=? WHERE id=?').run(d,down,a,JSON.stringify(db.prepare('SELECT * FROM school_settings').get()),pv)
   }
   const asset=Number(db.prepare('INSERT INTO assets(name,location,day,cost,pv) VALUES(?,?,?,?,?)').run(name,s('location'),d,value,pv).lastInsertRowid)
   if(pv)db.prepare("UPDATE vouchers SET source='assets' WHERE id=?").run(pv)
   if(down<value)newLoan(db,name,d,value-down,loanRows(value-down),asset)
  })
 }
 if(menu==='capital'){
  if(kind==='move')moveCapital(db,s('kind'),d,a,value,s('notes'))
  if(kind==='count'){if(!['cash','bank'].includes(a))throw Error('เลือกบัญชี');const b=balances(db,d);db.prepare('INSERT INTO account_counts(day,account,expected,actual) VALUES(?,?,?,?)').run(d,a,b[a as 'cash'|'bank'],value)}
  if(kind==='adjust'&&!s('reason'))throw Error('กรุณาระบุเหตุผล')
  if(kind==='adjust')adjustCount(db,id('count'),s('reason')+' · '+user.name)
 }
 if(menu==='dashboard'&&kind==='target'){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(s('month')))throw Error('ระบุเดือน');db.prepare('INSERT INTO sales_targets VALUES(?,?) ON CONFLICT(month) DO UPDATE SET amount=excluded.amount').run(s('month'),value)}
 })
 }catch(e){err=e instanceof Error&&!/UNIQUE|FOREIGN KEY|SQLITE|constraint/i.test(e.message)?e.message:'ข้อมูลซ้ำหรือรายการอ้างอิงไม่ถูกต้อง'}
 revalidatePath('/'+menu);redirect('/'+menu+(err?'?error='+encodeURIComponent(err):''))
}
