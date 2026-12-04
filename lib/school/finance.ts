import type { DatabaseSync as Db } from 'node:sqlite'
import {validDate,today,initSchool} from './billing.ts'

export function atomic<T>(db:Db,work:()=>T):T {
 db.exec('SAVEPOINT finance_operation')
 try { const result=work(); db.exec('RELEASE finance_operation'); return result }
 catch(error){db.exec('ROLLBACK TO finance_operation; RELEASE finance_operation');throw error}
}
export function once(db:Db,user:number,menu:string,request:string,work:()=>void){
 if(!/^[a-z0-9-]{36}$/i.test(request))throw Error('กรุณาเปิดฟอร์มใหม่')
 atomic(db,()=>{
  const inserted=db.prepare('INSERT OR IGNORE INTO finance_requests VALUES(?,?,?)').run(user,menu,request)
  if(inserted.changes)work()
 })
}

export function initFinance(db:Db){
 initSchool(db)
 db.exec(`
 CREATE TABLE IF NOT EXISTS vouchers(id INTEGER PRIMARY KEY,title TEXT NOT NULL,period TEXT NOT NULL,planned INTEGER NOT NULL,actual INTEGER,day TEXT,account TEXT,source TEXT NOT NULL,reference TEXT UNIQUE,profile TEXT);
 CREATE TABLE IF NOT EXISTS personnel(id INTEGER PRIMARY KEY,name TEXT NOT NULL,paytype TEXT NOT NULL,rate INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS wages(id INTEGER PRIMARY KEY,person INTEGER REFERENCES personnel,period TEXT,base INTEGER,extra INTEGER,deduction INTEGER,pv INTEGER REFERENCES vouchers,UNIQUE(person,period));
 CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY,name TEXT NOT NULL,location TEXT,day TEXT,cost INTEGER,retired TEXT,pv INTEGER UNIQUE REFERENCES vouchers);
 CREATE TABLE IF NOT EXISTS loans(id INTEGER PRIMARY KEY,name TEXT,day TEXT,principal INTEGER,asset INTEGER UNIQUE REFERENCES assets);
 CREATE TABLE IF NOT EXISTS installments(id INTEGER PRIMARY KEY,loan INTEGER REFERENCES loans,due TEXT,principal INTEGER,interest INTEGER,penalty INTEGER DEFAULT 0,pv INTEGER REFERENCES vouchers);
 CREATE TABLE IF NOT EXISTS capital_events(id INTEGER PRIMARY KEY,day TEXT,kind TEXT,account TEXT,amount INTEGER,notes TEXT);
 CREATE TABLE IF NOT EXISTS account_counts(id INTEGER PRIMARY KEY,day TEXT,account TEXT,expected INTEGER,actual INTEGER,adjustment INTEGER REFERENCES capital_events);
 CREATE TABLE IF NOT EXISTS finance_requests(actor INTEGER,menu TEXT,request TEXT,PRIMARY KEY(actor,menu,request));
 CREATE TABLE IF NOT EXISTS expense_templates(id INTEGER PRIMARY KEY,name TEXT,amount INTEGER,month_day INTEGER,cost_type TEXT);
 CREATE TABLE IF NOT EXISTS wage_details(wage INTEGER PRIMARY KEY REFERENCES wages,days INTEGER,leave_days INTEGER,notes TEXT,paytype TEXT,rate INTEGER,name TEXT);
 CREATE TABLE IF NOT EXISTS wage_revisions(id INTEGER PRIMARY KEY,wage INTEGER REFERENCES wages,day TEXT,actor TEXT,reason TEXT,base INTEGER,extra INTEGER,deduction INTEGER,difference INTEGER);
 CREATE TABLE IF NOT EXISTS sales_targets(month TEXT PRIMARY KEY,amount INTEGER NOT NULL);`)
 const columns=db.prepare('PRAGMA table_info(vouchers)').all().map(c=>c.name)
 if(!columns.includes('planned_day')||!columns.includes('cost_type')){
  db.exec('BEGIN IMMEDIATE')
  try{
   const existing=db.prepare('PRAGMA table_info(vouchers)').all().map(c=>c.name)
   if(!existing.includes('planned_day'))db.exec('ALTER TABLE vouchers ADD COLUMN planned_day TEXT')
   if(!existing.includes('cost_type'))db.exec("ALTER TABLE vouchers ADD COLUMN cost_type TEXT DEFAULT 'fixed'")
   db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
 }
}
function positive(n:number,zero=false){if(!Number.isSafeInteger(n)||n<(zero?0:1))throw Error('กรอกจำนวนเงินให้ถูกต้อง');return n}
function acct(a:string){if(!['cash','bank'].includes(a))throw Error('เลือกแหล่งเงิน');return a}
function date(d:string){if(validDate(d)>today())throw Error('วันที่จริงอยู่ในอนาคต');return d}
function period(m:string){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))throw Error('ระบุงวดบัญชี');return m}
export function postExpense(db:Db,title:string,month:string,value:number,source='expense',reference:string|null=null){
 if(!title.trim())throw Error('ระบุชื่อรายการ')
 return Number(db.prepare('INSERT INTO vouchers(title,period,planned,source,reference) VALUES(?,?,?,?,?)').run(title,period(month),positive(value),source,reference).lastInsertRowid)
}
function settle(db:Db,id:number,d:string,a:string,value:number,source:string){
 const profile=db.prepare("SELECT 1 FROM sqlite_master WHERE name='school_settings'").get()?db.prepare('SELECT name,address,phone FROM school_settings WHERE id=1').get():{}
 const result=db.prepare('UPDATE vouchers SET actual=?,day=?,account=?,profile=? WHERE id=? AND source=? AND day IS NULL').run(positive(value),date(d),acct(a),JSON.stringify(profile),id,source)
 if(!result.changes)throw Error('ใบสำคัญจ่ายถูกยืนยันแล้วหรือเป็นรายการจากเมนูอื่น')
}
export function payExpense(db:Db,id:number,d:string,a:string,value:number){atomic(db,()=>settle(db,id,d,a,value,'expense'))}
function costType(type:string){
 if(!['fixed','variable'].includes(type))throw Error('เลือกประเภทต้นทุน')
 return type
}
export function createExpense(db:Db,title:string,month:string,plannedDay:string,amount:number,type:string,payment?:{day:string,account:string,actual:number},reference:string|null=null){
 validDate(plannedDay)
 return atomic(db,()=>{
  const id=postExpense(db,title,month,amount,'expense',reference)
  db.prepare('UPDATE vouchers SET planned_day=?,cost_type=? WHERE id=?').run(plannedDay,costType(type),id)
  if(payment)settle(db,id,payment.day,payment.account,payment.actual,'expense')
  return id
 })
}
export function saveTemplate(db:Db,name:string,amount:number,monthDay:number,type:string){
 if(!name.trim()||!Number.isInteger(monthDay)||monthDay<1||monthDay>31)throw Error('ระบุชื่อแม่แบบและวันที่ 1–31')
 return Number(db.prepare('INSERT INTO expense_templates(name,amount,month_day,cost_type) VALUES(?,?,?,?)').run(name.trim(),positive(amount),monthDay,costType(type)).lastInsertRowid)
}
export function generateTemplate(db:Db,id:number,month:string){
 period(month)
 return atomic(db,()=>{
  const reference='template-'+id+'-'+month
  const existing=db.prepare('SELECT id FROM vouchers WHERE reference=?').get(reference)
  if(existing)return Number(existing.id)
  const template=db.prepare('SELECT * FROM expense_templates WHERE id=?').get(id)
  if(!template)throw Error('ไม่พบแม่แบบ')
  const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate()
  const day=month+'-'+String(Math.min(end,Number(template.month_day))).padStart(2,'0')
  return createExpense(db,String(template.name),month,day,Number(template.amount),String(template.cost_type),undefined,reference)
 })
}
type WageInput={person:number,month:string,days:number,leave:number,base:number|null,extra:number,deduction:number,notes:string}
export function draftWage(db:Db,data:WageInput){
 const {person,days,leave,extra,deduction,notes}=data
 const staff=db.prepare('SELECT * FROM personnel WHERE id=?').get(person)
 if(!staff)throw Error('เลือกบุคลากร')
 period(data.month)
 if(![days,leave].every(n=>Number.isInteger(n)&&n>=0&&n<=31))throw Error('ตรวจจำนวนวันทำงานและวันลา')
 const base=staff.paytype==='รายวัน'?days*Number(staff.rate):data.base??Number(staff.rate)
 positive(base,true);positive(extra,true);positive(deduction,true);positive(base+extra-deduction)
 if((extra||deduction)&&!notes.trim())throw Error('ระบุรายละเอียดรายการเพิ่มหรือหักที่อนุมัติ')
 return atomic(db,()=>{
  const existing=db.prepare('SELECT id,pv FROM wages WHERE person=? AND period=?').get(person,data.month)
  if(existing?.pv)throw Error('จ่ายแล้ว กรุณาบันทึกฉบับแก้ไข')
  const wage=existing?Number(existing.id):Number(db.prepare('INSERT INTO wages(person,period,base,extra,deduction) VALUES(?,?,?,?,?)').run(person,data.month,base,extra,deduction).lastInsertRowid)
  if(existing)db.prepare('UPDATE wages SET base=?,extra=?,deduction=? WHERE id=?').run(base,extra,deduction,wage)
  db.prepare('INSERT OR REPLACE INTO wage_details VALUES(?,?,?,?,?,?,?)').run(wage,days,leave,notes,staff.paytype,staff.rate,staff.name)
  return wage
 })
}
export function reviseWage(db:Db,wage:number,base:number,extra:number,deduction:number,reason:string,actor:string){
 if(!reason.trim())throw Error('ระบุเหตุผลการแก้ไข')
 const total=positive(base,true)+positive(extra,true)-positive(deduction,true);positive(total)
 const original=db.prepare('SELECT * FROM wages WHERE id=? AND pv IS NOT NULL').get(wage)
 if(!original)throw Error('เลือกสลิปที่จ่ายแล้ว')
 const previous=db.prepare('SELECT * FROM wage_revisions WHERE wage=? ORDER BY id DESC LIMIT 1').get(wage)??original
 const difference=total-(Number(previous.base)+Number(previous.extra)-Number(previous.deduction))
 db.prepare('INSERT INTO wage_revisions(wage,day,actor,reason,base,extra,deduction,difference) VALUES(?,?,?,?,?,?,?,?)').run(wage,today(),actor,reason.trim(),base,extra,deduction,difference)
}
export function expenseRows(db:Db,q:{from?:string,to?:string,status?:string,source?:string}){
 const where:string[]=[],args:string[]=[]
 for(const [value,op] of [[q.from,'>='],[q.to,'<=']] as const){
  if(value){where.push("COALESCE(day,planned_day,period||'-01') "+op+' ?');args.push(validDate(value))}
 }
 if(q.status==='paid')where.push('day IS NOT NULL')
 if(q.status==='pending')where.push('day IS NULL')
 if(q.source){where.push('source=?');args.push(q.source)}
 return db.prepare('SELECT * FROM vouchers'+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY id DESC').all(...args)
}
export function payWage(db:Db,id:number,d:string,a:string){
 return atomic(db,()=>{
 const w=db.prepare('SELECT w.*,p.name FROM wages w JOIN personnel p ON p.id=w.person WHERE w.id=? AND w.pv IS NULL').get(id)
 if(!w)throw Error('เงินเดือนถูกจ่ายแล้ว')
 const value=Number(w.base)+Number(w.extra)-Number(w.deduction)
 const pv=postExpense(db,'เงินเดือน '+w.name,String(w.period),value,'payroll','wage-'+id)
 settle(db,pv,d,a,value,'payroll');db.prepare('UPDATE wages SET pv=? WHERE id=?').run(pv,id)
 })
}
export function newLoan(db:Db,name:string,d:string,principal:number,rows:{due:string,principal:number,interest:number}[],asset:number|null=null){
 positive(principal);date(d)
 if(!rows.length||rows.reduce((sum,r)=>sum+positive(r.principal),0)!==principal)throw Error('เงินต้นทุกงวดรวมกันต้องเท่ากับยอดจัด')
 let previous=''
 for(const row of rows){positive(row.interest,true);validDate(row.due);if(row.due<d||row.due<=previous)throw Error('ตรวจสอบกำหนดชำระแต่ละงวด');previous=row.due}
 const id=Number(db.prepare('INSERT INTO loans(name,day,principal,asset) VALUES(?,?,?,?)').run(name,d,principal,asset).lastInsertRowid)
 rows.forEach(r=>db.prepare('INSERT INTO installments(loan,due,principal,interest) VALUES(?,?,?,?)').run(id,r.due,r.principal,r.interest))
 return id
}
export function payInstallment(db:Db,id:number,d:string,a:string,penalty:number){
 return atomic(db,()=>{
 positive(penalty,true)
 const row=db.prepare('SELECT i.*,l.name,l.day origination FROM installments i JOIN loans l ON l.id=i.loan WHERE i.id=? AND i.pv IS NULL').get(id)
 if(!row||d<String(row.origination))throw Error('ตรวจสอบสัญญาและวันที่จ่าย')
 const value=Number(row.principal)+Number(row.interest)+penalty
 const pv=postExpense(db,'ค่างวด '+row.name,d.slice(0,7),value,'loans','installment-'+id)
 settle(db,pv,d,a,value,'loans');db.prepare('UPDATE installments SET pv=?,penalty=? WHERE id=?').run(pv,penalty,id)
 })
}
function sum(db:Db,sql:string,...p:(string|number)[]){return Number(db.prepare(sql).get(...p)?.v||0)}
export function balances(db:Db,to:string){
 const result={cash:0,bank:0}
 for(const account of ['cash','bank'] as const){
 const methods=account==='bank'?"('transfer','card')":"('cash')"
 result[account]=sum(db,'SELECT SUM(received) v FROM school_effective_payments WHERE date<=? AND method IN '+methods,to)
 -sum(db,'SELECT SUM(actual) v FROM vouchers WHERE day<=? AND account=?',to,account)
 +sum(db,"SELECT SUM(amount) v FROM capital_events WHERE day<=? AND account=? AND kind NOT IN ('profit-opening','investment-opening','loss-opening')",to,account)
 if(account==='bank')result.bank+=sum(db,'SELECT SUM(principal) v FROM loans WHERE day<=? AND asset IS NULL',to)
 }
 return result
}
export function profit(db:Db,from:string,to:string){
 return sum(db,'SELECT SUM(received) v FROM school_effective_payments WHERE date BETWEEN ? AND ?',from,to)
 -sum(db,"SELECT SUM(actual) v FROM vouchers WHERE day BETWEEN ? AND ? AND source!='loans'",from,to)
 -sum(db,"SELECT SUM(actual-(SELECT SUM(i.principal) FROM installments i WHERE i.pv=v.id)) v FROM vouchers v WHERE source='loans' AND day BETWEEN ? AND ?",from,to)
}
export function moveCapital(db:Db,kind:string,d:string,a:string,value:number,notes:string){
 date(d);acct(a);positive(value)
 if(!['deposit','withdraw','distribute','transfer','cash-opening','investment-opening','profit-opening','loss-opening'].includes(kind))throw Error('ประเภทรายการไม่ถูกต้อง')
 return atomic(db,()=>{
 if(kind.endsWith('opening')&&db.prepare('SELECT id FROM capital_events WHERE kind=? AND account=?').get(kind,a))throw Error('บันทึกยอดยกมาแล้ว')
 if(kind==='distribute'){
 const available=profit(db,'0000-01-01',d)+sum(db,"SELECT SUM(amount) v FROM capital_events WHERE day<=? AND kind IN ('profit-opening','loss-opening','distribute')",d)
 if(value>available)throw Error('ยอดแบ่งเกินกำไรสะสมที่ยังไม่ได้แบ่ง')
 }
 const insert=db.prepare('INSERT INTO capital_events(day,kind,account,amount,notes) VALUES(?,?,?,?,?)')
 if(kind==='transfer')insert.run(d,kind,a==='bank'?'cash':'bank',value,notes)
 insert.run(d,kind,a,['transfer','withdraw','distribute','loss-opening'].includes(kind)?-value:value,notes)
 })
}
export function adjustCount(db:Db,id:number,reason:string){
 if(!reason.trim())throw Error('ระบุเหตุผลการปรับยอด')
 atomic(db,()=>{const c=db.prepare('SELECT * FROM account_counts WHERE id=? AND adjustment IS NULL').get(id)
 if(!c)throw Error('ปรับยอดแล้ว')
 const r=db.prepare('INSERT INTO capital_events(day,kind,account,amount,notes) VALUES(?,?,?,?,?)').run(today(),'adjustment',c.account,Number(c.actual)-Number(c.expected),reason)
 db.prepare('UPDATE account_counts SET adjustment=? WHERE id=?').run(r.lastInsertRowid,id)
 })
}

export function depreciation(cost:number,start:string,end:string,retired?:string|null){
 const last=retired&&retired<end?retired:end
 if(last<start)return 0
 const begin=new Date(validDate(start)+'T00:00:00Z'),finish=new Date(validDate(last)+'T00:00:00Z')
 let accumulated=0
 for(let ms=Date.UTC(begin.getUTCFullYear(),begin.getUTCMonth(),1);ms<=finish.getTime()&&accumulated<cost;){
  const month=new Date(ms),next=Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,1)
  const days=Math.min(next,finish.getTime()+86400000)-Math.max(ms,begin.getTime())
  accumulated+=cost/60*days/(next-ms);ms=next
 }
 return Math.min(cost,Math.round(accumulated))
}
export function closeLoan(db:Db,id:number,d:string,a:string,interest:number,fee:number){
 return atomic(db,()=>{
 positive(interest,true);positive(fee,true)
 const row=db.prepare('SELECT l.name,l.day,SUM(i.principal) total FROM loans l JOIN installments i ON i.loan=l.id WHERE l.id=? AND i.pv IS NULL GROUP BY l.id').get(id)
 if(!row||d<String(row.day))throw Error('ไม่มีงวดคงเหลือหรือวันที่ไม่ถูกต้อง')
 const total=Number(row.total)+interest+fee
 const pv=postExpense(db,'ปิดสัญญา '+row.name,d.slice(0,7),total,'loans','close-'+id)
 settle(db,pv,d,a,total,'loans')
 db.prepare('UPDATE installments SET pv=? WHERE loan=? AND pv IS NULL').run(pv,id)
 return pv
 })
}
