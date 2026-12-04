import type { DatabaseSync } from 'node:sqlite'

type Db = DatabaseSync
export function today() { return new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()) }
export function validDate(value:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) throw Error('วันที่ไม่ถูกต้อง')
  return value
}
export function atomic<T>(db:Db, run:()=>T):T {
  if(db.isTransaction){
    db.exec('SAVEPOINT school_change')
    try {
      const result=run()
      db.exec('RELEASE school_change')
      return result
    } catch(error) {
      db.exec('ROLLBACK TO school_change')
      db.exec('RELEASE school_change')
      throw error
    }
  }
  db.exec('BEGIN IMMEDIATE')
  try { const value=run(); db.exec('COMMIT'); return value }
  catch(error) { db.exec('ROLLBACK'); throw error }
}
function amount(value:number) {
  if (!Number.isSafeInteger(value)||value<0||value>100000000000) throw Error('จำนวนเงินไม่ถูกต้อง')
  return value
}
export function initSchool(db:Db) {
  db.exec(`
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS school_people(id INTEGER PRIMARY KEY,student_no INTEGER UNIQUE,name TEXT NOT NULL,nickname TEXT NOT NULL,grade TEXT NOT NULL,guardian TEXT NOT NULL,phone TEXT NOT NULL,notes TEXT NOT NULL,registered TEXT);
  CREATE TABLE IF NOT EXISTS school_courses(id INTEGER PRIMARY KEY,name TEXT NOT NULL,subject TEXT NOT NULL,hours REAL NOT NULL,price INTEGER NOT NULL,days INTEGER NOT NULL,start TEXT,finish TEXT);
  CREATE TABLE IF NOT EXISTS school_appointments(id INTEGER PRIMARY KEY,person INTEGER NOT NULL REFERENCES school_people,day TEXT NOT NULL,slot TEXT NOT NULL,subjects TEXT NOT NULL,status TEXT NOT NULL,notes TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS school_bills(id INTEGER PRIMARY KEY,person INTEGER NOT NULL REFERENCES school_people,date TEXT NOT NULL,total INTEGER NOT NULL,entry_fee INTEGER NOT NULL,books INTEGER NOT NULL,discount INTEGER NOT NULL,status TEXT NOT NULL,paid_day TEXT,request TEXT UNIQUE NOT NULL,appointment INTEGER REFERENCES school_appointments);
  CREATE TABLE IF NOT EXISTS school_lines(id INTEGER PRIMARY KEY,bill INTEGER NOT NULL REFERENCES school_bills,course INTEGER NOT NULL REFERENCES school_courses,name TEXT NOT NULL,subject TEXT NOT NULL,hours REAL NOT NULL,net INTEGER NOT NULL,used REAL DEFAULT 0,start TEXT,finish TEXT,days INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS school_payments(id INTEGER PRIMARY KEY,bill INTEGER NOT NULL REFERENCES school_bills,date TEXT NOT NULL,amount INTEGER NOT NULL,received INTEGER NOT NULL,method TEXT NOT NULL,kind TEXT NOT NULL,request TEXT UNIQUE NOT NULL,profile TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS school_payment_voids(payment INTEGER PRIMARY KEY REFERENCES school_payments,reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL);
  CREATE VIEW IF NOT EXISTS school_effective_payments AS SELECT p.* FROM school_payments p WHERE NOT EXISTS(SELECT 1 FROM school_payment_voids v WHERE v.payment=p.id);
  CREATE TABLE IF NOT EXISTS school_promotions(id INTEGER PRIMARY KEY,name TEXT NOT NULL,value INTEGER NOT NULL,limit_uses INTEGER NOT NULL,start TEXT NOT NULL,finish TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS school_bill_meta(bill INTEGER PRIMARY KEY REFERENCES school_bills,promotion INTEGER REFERENCES school_promotions,replaces INTEGER UNIQUE REFERENCES school_bills,reason TEXT);
  CREATE TABLE IF NOT EXISTS school_line_prices(line INTEGER PRIMARY KEY REFERENCES school_lines,price INTEGER NOT NULL,discount INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS school_documents(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,source INTEGER NOT NULL,version INTEGER NOT NULL,issued TEXT NOT NULL,body TEXT NOT NULL, UNIQUE(kind,source,version));
  CREATE TABLE IF NOT EXISTS school_person_state(person INTEGER PRIMARY KEY REFERENCES school_people,state TEXT NOT NULL);
  `)
}
export function addPerson(db:Db,p:{name:string,nickname:string,grade:string,guardian:string,phone:string,notes?:string}) {
  if(!p.name.trim()||!p.phone.trim()) throw Error('กรุณาระบุชื่อและเบอร์ติดต่อ')
  return Number(db.prepare('INSERT INTO school_people(name,nickname,grade,guardian,phone,notes) VALUES(?,?,?,?,?,?)').run(p.name.trim(),p.nickname,p.grade,p.guardian,p.phone,p.notes||'').lastInsertRowid)
}
export function addCourse(db:Db,c:{name:string,subject:string,hours:number,price:number,days:number,start?:string,finish?:string}) {
  if (!c.name.trim()||!c.subject.trim()||!Number.isFinite(c.hours)||c.hours<=0||!Number.isInteger(c.days)||c.days<1) throw Error('กรุณาตรวจรายละเอียดคอร์ส')
  if(c.start||c.finish){if(validDate(c.start||'')>validDate(c.finish||''))throw Error('วันสิ้นสุดก่อนวันเริ่ม')}
  return Number(db.prepare('INSERT INTO school_courses(name,subject,hours,price,days,start,finish) VALUES(?,?,?,?,?,?,?)').run(c.name,c.subject,c.hours,amount(c.price),c.days,c.start||null,c.finish||null).lastInsertRowid)
}
type BillInput={person:number,courses:number[],date:string,request:string,books?:number,discount?:number,appointment?:number,terms?:Record<number,{hours:number,price:number,discount:number}>,promotion?:number,replaces?:number,reason?:string,profile?:string}
export function registrationFee(db:Db,person:number,date:string){
  const history=db.prepare("SELECT COUNT(*) n, MAX(l.finish) last_end, COUNT(*)-COUNT(l.finish) open_courses FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE b.person=? AND b.status='paid'").get(person)!
  const inactive=history.last_end && !Number(history.open_courses) && db.prepare("SELECT date(?, '+3 months')<=? yes").get(history.last_end,date)?.yes
  return !Number(history.n)||inactive?40000:0
}
export function openBill(db:Db,b:BillInput) {
  return atomic(db,()=>{
    validDate(b.date)
    if(!b.request||!b.courses.length||new Set(b.courses).size!==b.courses.length) throw Error('กรุณาเลือกคอร์สที่ไม่ซ้ำกัน')
    const existing=db.prepare('SELECT id,total FROM school_bills WHERE request=?').get(b.request)
    if(existing)return {id:Number(existing.id),total:Number(existing.total)}
    if(b.replaces){
      const prior=db.prepare('SELECT person FROM school_bills WHERE id=?').get(b.replaces)
      if(prior?.person!==b.person)throw Error('ผู้สมัครต้องตรงกับบิลเดิม')
      cancelPending(db,b.replaces,b.reason||'')
    }
    const person=db.prepare('SELECT * FROM school_people WHERE id=?').get(b.person)
    if(!person)throw Error('ไม่พบผู้สมัคร')
    if(b.appointment&&!db.prepare('SELECT id FROM school_appointments WHERE id=? AND person=? AND status=?').get(b.appointment,b.person,'ทดสอบแล้ว'))throw Error('ตรวจสอบนัดทดสอบก่อนเปิดบิล')
    const courses=b.courses.map(id=>{const c=db.prepare('SELECT * FROM school_courses WHERE id=?').get(id);if(!c)throw Error('ไม่พบคอร์ส');const terms=b.terms?.[id]||{price:Number(c.price),hours:Number(c.hours),discount:0}
      if(!Number.isFinite(terms.hours)||terms.hours<=0||amount(terms.discount)>amount(terms.price))throw Error('ตรวจสอบชั่วโมง ค่าเรียน และส่วนลดรายคอร์ส')
      return {id,name:String(c.name),subject:String(c.subject),days:Number(c.days),start:c.start,finish:c.finish,...terms,net:terms.price-terms.discount}})
    const pendingFee=db.prepare("SELECT id FROM school_bills WHERE person=? AND entry_fee>0 AND status='open'").get(b.person)
    if(pendingFee)throw Error('มีค่าแรกเข้าในบิลรอชำระเดิม กรุณาตรวจบิลเดิมก่อน')
        const fee=registrationFee(db,b.person,b.date)
let promoValue=0
    if(b.promotion){
      const promo=db.prepare('SELECT * FROM school_promotions WHERE id=? AND ? BETWEEN start AND finish').get(b.promotion,b.date)
      const used=db.prepare("SELECT COUNT(*) n FROM school_bill_meta m JOIN school_bills b ON b.id=m.bill WHERE m.promotion=? AND b.status!='cancelled'").get(b.promotion)!
      if(!promo||Number(used.n)>=Number(promo.limit_uses))throw Error('โปรโมชั่นหมดอายุหรือครบจำนวนสิทธิ์')
      promoValue=Number(promo.value)
    }
    const tuition=courses.reduce((sum,c)=>sum+c.net,0),discount=amount((b.discount||0)+promoValue),books=amount(b.books||0)
    const lineDiscount=courses.reduce((sum,c)=>sum+c.discount,0)
    if(discount>tuition)throw Error('ส่วนลดเกินค่าเรียน')
    const total=amount(tuition-discount+fee+books)
    if(total===0)throw Error('ยอดบิลต้องมากกว่าศูนย์')
    const id=Number(db.prepare("INSERT INTO school_bills(person,date,total,entry_fee,books,discount,status,request,appointment) VALUES(?,?,?,?,?,?,'open',?,?)").run(b.person,b.date,total,fee,books,discount+lineDiscount,b.request,b.appointment||null).lastInsertRowid)
    db.prepare('INSERT INTO school_bill_meta(bill,promotion,replaces) VALUES(?,?,?)').run(id,b.promotion||null,b.replaces||null)
    let cumulative=0,allocated=0
    for(const c of courses){
      cumulative+=c.net
      const next=tuition?Math.round(discount*cumulative/tuition):0
      const line=db.prepare('INSERT INTO school_lines(bill,course,name,subject,hours,net,days,start,finish) VALUES(?,?,?,?,?,?,?,?,?)').run(id,c.id,c.name,c.subject,c.hours,c.net-(next-allocated),c.days,c.start,c.finish)
      db.prepare('INSERT INTO school_line_prices VALUES(?,?,?)').run(line.lastInsertRowid,c.price,c.discount)
      allocated=next
    }
    issue(db,'invoice',id,b.profile||'{}')
    return {id,total}
  })
}
export function receiveMoney(db:Db,p:{bill:number,amount:number,date:string,method:string,request:string,profile?:string}){
  return atomic(db,()=>{
    validDate(p.date)
    if(!p.request||p.date>today()||!['cash','transfer','card'].includes(p.method)||amount(p.amount)===0)throw Error('ตรวจสอบวันที่ วิธีชำระ และจำนวนเงิน')
    const existing=db.prepare('SELECT * FROM school_payments WHERE request=?').get(p.request)
    if(existing){
      if(existing.bill!==p.bill||existing.amount!==p.amount||existing.date!==p.date||existing.method!==p.method)throw Error('รายการชำระเดิมมีรายละเอียดต่างกัน')
      return {id:Number(existing.id),received:Number(existing.received),kind:String(existing.kind)}
    }
    const bill=db.prepare('SELECT * FROM school_bills WHERE id=?').get(p.bill)
    if(!bill||bill.status!=='open'||p.date<String(bill.date))throw Error('ไม่สามารถรับชำระบิลนี้ได้')
    const prior=db.prepare('SELECT COALESCE(SUM(amount),0) paid,MAX(date) last FROM school_effective_payments WHERE bill=?').get(p.bill)!
    if(prior.last&&p.date<String(prior.last))throw Error('วันที่รับเงินต้องเรียงตามรายการ')
    const left=Number(bill.total)-Number(prior.paid)
    if(p.amount>left)throw Error('ยอดรับเกินยอดค้าง')
    const kind=p.amount===left?'full':'deposit', received=p.amount+(p.method==='card'?Math.round(p.amount*0.03):0)
    const id=Number(db.prepare('INSERT INTO school_payments(bill,date,amount,received,method,kind,request,profile) VALUES(?,?,?,?,?,?,?,?)').run(p.bill,p.date,p.amount,received,p.method,kind,p.request,p.profile||'{}').lastInsertRowid)
    if(kind==='full'){
      db.prepare("UPDATE school_bills SET status='paid',paid_day=? WHERE id=?").run(p.date,p.bill)
      db.prepare('UPDATE school_people SET student_no=(SELECT COALESCE(MAX(student_no),0)+1 FROM school_people),registered=? WHERE id=? AND student_no IS NULL').run(p.date,bill.person)
    }
    issue(db,'receipt',id,p.profile||'{}')
    return {id,received,kind}
  })
}
function cancelPending(db:Db,bill:number,reason:string){
  if(!reason.trim())throw Error('กรุณาระบุเหตุผล')
  const pending=db.prepare("SELECT id FROM school_bills WHERE id=? AND status='open' AND NOT EXISTS(SELECT 1 FROM school_effective_payments WHERE bill=?)").get(bill,bill)
  if(!pending)throw Error('ยกเลิกหรือแก้ไขได้เฉพาะบิลที่ยังไม่ได้รับชำระ')
  const schedules=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='lessons'").get()
  if(schedules&&db.prepare('SELECT 1 FROM lessons JOIN school_lines ON school_lines.id=lessons.line WHERE bill=? LIMIT 1').get(bill))throw Error('บิลนี้มีประวัติตารางเรียน')
  db.prepare("UPDATE school_bills SET status='cancelled' WHERE id=?").run(bill)
  db.prepare('INSERT INTO school_bill_meta(bill,reason) VALUES(?,?) ON CONFLICT(bill) DO UPDATE SET reason=excluded.reason').run(bill,reason.trim())
}
export function cancelBill(db:Db,bill:number,reason:string){atomic(db,()=>cancelPending(db,bill,reason))}
export function addPromotion(db:Db,p:{name:string,value:number,limit:number,start:string,finish:string}){
  if(!p.name.trim()||!amount(p.value)||!Number.isSafeInteger(p.limit)||p.limit<1||validDate(p.start)>validDate(p.finish))throw Error('ตรวจสอบชื่อ ส่วนลด จำนวนสิทธิ์ และช่วงเวลาโปรโมชั่น')
  return Number(db.prepare('INSERT INTO school_promotions(name,value,limit_uses,start,finish) VALUES(?,?,?,?,?)').run(p.name.trim(),p.value,p.limit,p.start,p.finish).lastInsertRowid)
}
type DocumentKind='receipt'|'invoice'
export function documentData(db:Db,kind:DocumentKind,id:number,profile:string){
  const receipt=kind==='receipt'?db.prepare('SELECT * FROM school_payments WHERE id=?').get(id):null
  const bill=db.prepare('SELECT * FROM school_bills WHERE id=?').get(kind==='receipt'?Number(receipt?.bill||0):id)
  if(!bill)throw Error('ไม่พบเอกสาร')
  const student=db.prepare('SELECT name,student_no,grade,phone FROM school_people WHERE id=?').get(bill.person)!
  const lines=db.prepare('SELECT l.name,l.subject,l.hours,l.net,p.price,p.discount FROM school_lines l LEFT JOIN school_line_prices p ON p.line=l.id WHERE l.bill=? ORDER BY l.id').all(bill.id)
  const payments=receipt?db.prepare('SELECT id,date,amount,received,method FROM school_effective_payments WHERE bill=? AND id<=? ORDER BY id').all(bill.id,id):[]
  return {profile:JSON.parse(profile) as {name?:string,address?:string,phone?:string},student,lines,bill,receipt,payments}
}
function issue(db:Db, kind:DocumentKind, id:number,profile:string){
  const body=JSON.stringify(documentData(db,kind,id,profile))
  return Number(db.prepare('INSERT INTO school_documents(kind,source,version,issued,body) SELECT ?,?,COALESCE(MAX(version),0)+1,?,? FROM school_documents WHERE kind=? AND source=?').run(kind,id,today(),body,kind,id).lastInsertRowid)
}
export function reissue(db:Db,kind:DocumentKind,id:number,profile:string){
  return atomic(db,()=>{
    if(!db.prepare('SELECT id FROM school_documents WHERE kind=? AND source=?').get(kind,id)){
      const old=kind==='receipt'?db.prepare('SELECT profile FROM school_payments WHERE id=?').get(id):null
      issue(db,kind,id,String(old?.profile||profile))
    }
    return issue(db,kind,id,profile)
  })
}

function hasTable(db:Db,name:string){return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)}
export function voidPayment(db:Db,id:number,reason:string,actor:string){
  return atomic(db,()=>{
    if(!reason.trim())throw Error('ระบุเหตุผลที่บันทึกรับเงินผิด')
    const r=db.prepare('SELECT p.*,b.person FROM school_effective_payments p JOIN school_bills b ON b.id=p.bill WHERE p.id=?').get(id)
    if(!r)throw Error('ไม่พบรายการรับเงินที่ยังมีผล')
    if(db.prepare('SELECT 1 FROM school_effective_payments WHERE bill=? AND id>?').get(r.bill,id))throw Error('กรุณาตรวจรายการรับชำระที่ตามมาของบิลนี้ก่อน')
    if(r.kind==='full'){
      if(db.prepare("SELECT 1 FROM school_bills WHERE person=? AND id>? AND status!='cancelled'").get(r.person,r.bill))throw Error('มีบิลต่อเนื่องของนักเรียนแล้ว กรุณาตรวจสอบกับผู้ดูแล')
      if(hasTable(db,'lessons')&&db.prepare('SELECT 1 FROM lessons JOIN school_lines l ON l.id=lessons.line WHERE l.bill=?').get(r.bill))throw Error('คอร์สมีประวัติตารางเรียนแล้ว กรุณาตรวจสอบกับผู้ดูแล')
      if(hasTable(db,'worksheet_rows')&&db.prepare('SELECT 1 FROM worksheet_rows WHERE person=? AND month>=substr(?,1,7)').get(r.person,r.date))throw Error('มีรายงานการเรียนที่เกี่ยวข้อง กรุณาตรวจสอบกับผู้ดูแล')
      if(hasTable(db,'worksheet_periods')&&db.prepare('SELECT 1 FROM worksheet_periods WHERE month>=substr(?,1,7) AND report_closed=1').get(r.date))throw Error('งวดรายงานที่เกี่ยวข้องปิดแล้ว')
    }
    const account=r.method==='cash'?'cash':'bank'
    if(hasTable(db,'account_counts')&&db.prepare('SELECT 1 FROM account_counts WHERE account=? AND day>=?').get(account,r.date))throw Error('บัญชีนี้ตรวจนับเงินแล้ว กรุณาตรวจสอบกับผู้ดูแล')
    if(!db.prepare("SELECT id FROM school_documents WHERE kind='receipt' AND source=?").get(id))issue(db,'receipt',id,String(r.profile))
    db.prepare('INSERT INTO school_payment_voids VALUES(?,?,?,?)').run(id,reason.trim(),actor,today())
    db.prepare("UPDATE school_bills SET status='open',paid_day=NULL WHERE id=?").run(r.bill)
  })
}
export function enrollmentHistory(db:Db,person:number,day=today()){
  const courses=db.prepare(`
    SELECT b.paid_day paid,l.finish FROM school_bills b JOIN school_lines l ON l.bill=b.id
    WHERE b.person=? AND b.status='paid' AND b.paid_day<=? ORDER BY paid
  `).all(person,day)
  const changes=new Set<string>()
  const periods=courses.map(course=>{
    const paid=String(course.paid), finish=course.finish?String(course.finish):null
    const pause=finish?String(db.prepare("SELECT date(?,'start of month','+2 months','-1 day') d").get(finish)!.d):null
    changes.add(paid)
    if(finish && pause){
      changes.add(new Date(Date.parse(finish)+86400000).toISOString().slice(0,10))
      changes.add(pause)
    }
    return {paid,finish,pause}
  })
  const events:{day:string,state:string}[]=[]
  for(const date of [...changes].sort()){
    if(date>day)break
    const enrolled=periods.filter(term=>term.paid<=date)
    if(!enrolled.length)continue
    const state=enrolled.some(term=>!term.finish||term.finish>=date)?'กำลังเรียน':
      enrolled.some(term=>term.pause && term.pause>date)?'รอต่อคอร์ส':'พักการเรียน'
    if(events.at(-1)?.state!==state)events.push({day:date,state})
  }
  return events
}
export function studentStatus(db:Db,person:number,day=today()){
  return enrollmentHistory(db,person,day).at(-1)?.state??'รอชำระครบ'
}
