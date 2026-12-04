import type {DatabaseSync as Db} from 'node:sqlite'
import {atomic, documentData, validDate} from './billing.ts'

export type Slot = {time:string, capacity:number, hours:number}
type Lesson = {id:number,line:number,day:string,time:string,hours:number,state:string,origin:string,protected:number}
type Scope='one'|'slot'|'remaining'
export function addDays(day:string,n:number) {
  const date=new Date(validDate(day))
  date.setUTCDate(date.getUTCDate()+n)
  return date.toISOString().slice(0,10)
}
function minutes(time:string) {
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('เวลาไม่ถูกต้อง')
  return Number(time.slice(0,2))*60+Number(time.slice(3))
}
export function endTime(time:string,hours:number){
  const end=minutes(time)+hours*60
  return String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0')
}
function checkWeekday(day:number){if(!Number.isInteger(day)||day<0||day>6)throw Error('วันไม่ถูกต้อง')}
const initialized=new WeakSet<Db>()
export function initLessons(db:Db){
  if(initialized.has(db))return
  db.exec(`
    CREATE TABLE IF NOT EXISTS lesson_hours(weekday INTEGER PRIMARY KEY,opens TEXT NOT NULL,closes TEXT NOT NULL,active INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS lesson_slots(weekday INTEGER,time TEXT,hours REAL NOT NULL,capacity INTEGER NOT NULL,PRIMARY KEY(weekday,time));
    CREATE TABLE IF NOT EXISTS lesson_extras(day TEXT,time TEXT,hours REAL NOT NULL,capacity INTEGER NOT NULL,PRIMARY KEY(day,time));
    CREATE TABLE IF NOT EXISTS lesson_holidays(day TEXT PRIMARY KEY,reason TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS lessons(id INTEGER PRIMARY KEY,line INTEGER NOT NULL REFERENCES school_lines,day TEXT NOT NULL,time TEXT NOT NULL,hours REAL NOT NULL,state TEXT NOT NULL,origin TEXT NOT NULL,protected INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS lessons_slot ON lessons(day,time,state);
    CREATE INDEX IF NOT EXISTS lessons_package ON lessons(line,state);
    CREATE TABLE IF NOT EXISTS lesson_terms(line INTEGER PRIMARY KEY REFERENCES school_lines,start TEXT,finish TEXT,base_used REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS lesson_history(id INTEGER PRIMARY KEY,lesson INTEGER NOT NULL REFERENCES lessons,previous TEXT NOT NULL,current TEXT NOT NULL,reason TEXT NOT NULL,edited TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS lesson_digests(day TEXT PRIMARY KEY,destination TEXT NOT NULL,payload TEXT NOT NULL,retry TEXT NOT NULL,sent INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS school_renewals(source INTEGER PRIMARY KEY REFERENCES school_bills,renewal INTEGER UNIQUE REFERENCES school_bills);
    CREATE TABLE IF NOT EXISTS lesson_digest_reminders(day TEXT NOT NULL REFERENCES lesson_digests,line INTEGER NOT NULL,kind TEXT NOT NULL,PRIMARY KEY(day,line,kind));
    INSERT OR IGNORE INTO lesson_hours VALUES(0,'09:00','16:00',1),(1,'09:00','16:00',0),(2,'15:00','19:00',1),(3,'15:00','19:00',1),(4,'15:00','19:00',1),(5,'15:00','19:00',1),(6,'09:00','16:00',1);
    CREATE TABLE IF NOT EXISTS lesson_setup(id INTEGER PRIMARY KEY);
    WITH RECURSIVE hours(n) AS (SELECT 9 UNION ALL SELECT n+1 FROM hours WHERE n<18)
    INSERT OR IGNORE INTO lesson_slots(weekday,time,hours,capacity)
    SELECT weekday,printf('%02d:00',n),1,6 FROM hours,lesson_hours
    WHERE active=1 AND printf('%02d:00',n)>=opens AND printf('%02d:00',n)<closes AND NOT EXISTS(SELECT 1 FROM lesson_setup);
    INSERT OR IGNORE INTO lesson_setup VALUES(1);
  `)
  if(!db.isTransaction)initialized.add(db)
}
export function slotChoices(db:Db,day:string):Slot[]{
  initLessons(db)
  const weekday=new Date(validDate(day)).getUTCDay()
  if(db.prepare('SELECT 1 FROM lesson_holidays WHERE day=?').get(day))return []
  return db.prepare(`WITH daily AS (
    SELECT weekday,time,hours,capacity FROM lesson_slots WHERE weekday=? AND time NOT IN (SELECT time FROM lesson_extras WHERE day=?)
    UNION ALL SELECT ?,time,hours,capacity FROM lesson_extras WHERE day=?
  ) SELECT s.time,s.capacity,s.hours FROM daily s LEFT JOIN lesson_hours h USING(weekday)
    WHERE s.weekday=? AND coalesce(h.active,1)=1 AND s.time>=coalesce(h.opens,'00:00')
    AND (cast(substr(s.time,1,2) as integer)*60+cast(substr(s.time,4) as integer)+round(s.hours*60)) <=
    (coalesce(cast(substr(h.closes,1,2) as integer),24)*60+coalesce(cast(substr(h.closes,4) as integer),0)) ORDER BY s.time`).all(weekday,day,weekday,day,weekday) as Slot[]
}
function lesson(db:Db,id:number){
  const row=db.prepare('SELECT * FROM lessons WHERE id=?').get(id) as Lesson|undefined
  if(!row)throw Error('ไม่พบนัดเรียน')
  return row
}
function mark(db:Db,row:Lesson,state:string,reason:string,day=row.day,time=row.time){
  db.prepare('UPDATE lessons SET day=?,time=?,state=? WHERE id=?').run(day,time,state,row.id)
  db.prepare('INSERT INTO lesson_history(lesson,previous,current,reason) VALUES(?,?,?,?)').run(row.id,[row.day,row.time,row.state].join(' '),[day,time,state].join(' '),reason)
}
function reconcileSlots(db:Db,weekday:number){
  const rows=db.prepare("SELECT * FROM lessons WHERE state='planned' AND strftime('%w',day)=? ORDER BY day,time,id").all(String(weekday)) as Lesson[]
  const used=new Map<string,number>()
  for(const row of rows){
    const slot=slotChoices(db,row.day).find(s=>s.time===row.time)
    const key=row.day+row.time,count=used.get(key)||0
    if(!slot||slot.hours!==row.hours||count>=slot.capacity)mark(db,row,'waiting','ปรับเวลาเปิดหรือความจุ ต้องจัดวันใหม่')
    else used.set(key,count+1)
  }
}
export function saveHours(db:Db,weekday:number,opens:string,closes:string,active:boolean){
  checkWeekday(weekday)
  if(minutes(closes)<=minutes(opens))throw Error('เวลาปิดต้องหลังเวลาเปิด')
  initLessons(db)
  atomic(db,()=>{
    db.prepare('INSERT OR REPLACE INTO lesson_hours VALUES(?,?,?,?)').run(weekday,opens,closes,Number(active))
    reconcileSlots(db,weekday)
  })
}
export function saveSlot(db:Db,s:Slot&{weekday:number,day?:string}){
  checkWeekday(s.weekday)
  if(s.day&&new Date(validDate(s.day)).getUTCDay()!==s.weekday)throw Error('วันที่ไม่ตรงกับวันในสัปดาห์')
  const start=minutes(s.time),end=start+s.hours*60
  if(!(s.hours>0)||!Number.isInteger(s.hours*60)||end>1440||!Number.isSafeInteger(s.capacity)||s.capacity<1)throw Error('ตรวจสอบความจุและระยะเวลาเรียน')
  initLessons(db)
  atomic(db,()=>{
    const others=db.prepare('SELECT time,hours FROM lesson_slots WHERE weekday=? AND time<>?').all(s.weekday,s.time)
    const extras=s.day?db.prepare('SELECT time,hours FROM lesson_extras WHERE day=? AND time<>?').all(s.day,s.time):db.prepare("SELECT time,hours FROM lesson_extras WHERE strftime('%w',day)=? AND time<>?").all(String(s.weekday),s.time)
    if([...others,...extras].some(x=>start<minutes(String(x.time))+Number(x.hours)*60&&end>minutes(String(x.time))))throw Error('รอบเวลาเหลื่อมกับรอบเดิม')
    if(s.day)db.prepare('INSERT OR REPLACE INTO lesson_extras VALUES(?,?,?,?)').run(s.day,s.time,s.hours,s.capacity)
    else db.prepare('INSERT OR REPLACE INTO lesson_slots VALUES(?,?,?,?)').run(s.weekday,s.time,s.hours,s.capacity)
    reconcileSlots(db,s.weekday)
  })
}
export function removeSlot(db:Db,weekday:number,time:string,day?:string){
  checkWeekday(weekday);minutes(time);initLessons(db)
  atomic(db,()=>{
    if(day)db.prepare('DELETE FROM lesson_extras WHERE day=? AND time=?').run(validDate(day),time)
    else db.prepare('DELETE FROM lesson_slots WHERE weekday=? AND time=?').run(weekday,time)
    reconcileSlots(db,weekday)
  })
}
function seat(db:Db,line:number,day:string,time:string,hours?:number){
  const slot=slotChoices(db,day).find(s=>s.time===time)
  if(!slot||hours!==undefined&&hours!==slot.hours)throw Error('โรงเรียนปิดหรือไม่มีรอบตามจำนวนชั่วโมงที่เลือก')
  const occupied=db.prepare("SELECT count(*) n FROM lessons WHERE day=? AND time=? AND state IN ('planned','attended')").get(day,time)!
  if(Number(occupied.n)>=slot.capacity)throw Error('รอบเต็ม กรุณาเพิ่มรอบก่อน')
  if(db.prepare(`SELECT 1 FROM lessons e JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill
    WHERE day=? AND time=? AND state IN ('planned','attended') AND b.person=(SELECT b.person FROM school_bills b JOIN school_lines l ON l.bill=b.id WHERE l.id=?)`).get(day,time,line))throw Error('นักเรียนมีนัดในรอบนี้แล้ว')
  return slot
}
function entitlement(db:Db,line:number){
  const row=db.prepare(`SELECT l.*,b.date bill_day,b.status bill_status FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE l.id=? AND b.status IN ('open','paid')`).get(line)
  if(!row)throw Error('ไม่พบคอร์สที่จองได้')
  return row
}
function checkDate(db:Db,line:number,day:string,protectedMove=false){
  const l=entitlement(db,line)
  if(day<String(l.bill_day)||day<String(db.prepare('SELECT start FROM lesson_terms WHERE line=?').get(line)?.start||''))throw Error('นัดก่อนวันสมัครหรือวันเปิดคอร์ส')
  if(l.finish&&!protectedMove&&day>String(l.finish))throw Error('คอร์สหมดอายุในวันที่เลือก')
}
function reserve(db:Db,line:number,day:string,time:string){
    const l=entitlement(db,line)
    db.prepare('INSERT OR IGNORE INTO lesson_terms SELECT id,start,finish,used FROM school_lines WHERE id=?').run(line)
    checkDate(db,line,day)
    const slot=seat(db,line,day,time)
    const held=db.prepare("SELECT coalesce(sum(hours),0) n FROM lessons WHERE line=? AND state='planned'").get(line)!
    if(Number(l.hours)-Number(l.used)-Number(held.n)+1e-8<slot.hours)throw Error('ชั่วโมงที่ยังจัดได้ไม่พอสำหรับรอบนี้')
    const id=Number(db.prepare("INSERT INTO lessons(line,day,time,hours,state,origin) VALUES(?,?,?,?,'planned',?)").run(line,day,time,slot.hours,day).lastInsertRowid)
    db.prepare("INSERT INTO lesson_history(lesson,previous,current,reason) VALUES(?,'',?,'จองรอบ')").run(id,day+' '+time+' planned')
    return id
}
export function bookLesson(db:Db,line:number,day:string,time:string,weeks=1){
  initLessons(db)
  if(!Number.isSafeInteger(weeks)||weeks<1||weeks>104)throw Error('จำนวนสัปดาห์ต้องอยู่ระหว่าง 1 ถึง 104')
  return atomic(db,()=>{
    let first=0
    for(let week=0;week<weeks;week++){
      const id=reserve(db,line,addDays(day,7*week),time)
      if(!week)first=id
    }
    return first
  })
}
function recount(db:Db,line:number){
  const l=entitlement(db,line)
  const term=db.prepare('SELECT * FROM lesson_terms WHERE line=?').get(line)!
  const tally=db.prepare("SELECT min(day) first,max(day) last,coalesce(sum(hours),0) used FROM lessons WHERE line=? AND state IN ('attended','forfeit')").get(line)!
  const first=term.start||db.prepare("SELECT min(day) first FROM lessons WHERE line=? AND state='attended'").get(line)?.first||null
  const used=Number(term.base_used)+Number(tally.used)
  const normal=term.finish||(first?addDays(String(first),Number(l.days)-1):null)
  const extension=db.prepare("SELECT max(day) last FROM lessons WHERE line=? AND protected=1 AND state IN ('planned','attended','waiting')").get(line)?.last
  let finish=normal
  if(normal&&extension&&String(extension)>String(normal))finish=extension
  if(used+1e-8>=Number(l.hours)&&tally.last)finish=tally.last
  db.prepare('UPDATE school_lines SET used=?,start=?,finish=? WHERE id=?').run(used,first,finish,line)
}
export function saveHoliday(db:Db,day:string,reason:string){
  validDate(day)
  if(!reason.trim())throw Error('ระบุเหตุผลวันหยุด')
  initLessons(db)
  atomic(db,()=>{
    db.prepare('INSERT OR REPLACE INTO lesson_holidays VALUES(?,?)').run(day,reason)
    for(const row of db.prepare("SELECT * FROM lessons WHERE day=? AND state='planned' ORDER BY id").all(day) as Lesson[]){
      let next=addDays(day,7)
      while(db.prepare('SELECT 1 FROM lesson_holidays WHERE day=?').get(next))next=addDays(next,7)
      let state='planned'
      try{seat(db,row.line,next,row.time,row.hours)}catch{state='waiting'}
      db.prepare('UPDATE lessons SET protected=1 WHERE id=?').run(row.id)
      mark(db,row,state,'โรงเรียนปิด · '+reason,next)
      recount(db,row.line)
    }
  })
}
function affected(db:Db,id:number,scope:Scope){
  const row=lesson(db,id)
  if(!['planned','waiting'].includes(row.state))throw Error('นัดนี้ต้องแก้ด้วยการแก้ประวัติเข้าเรียน')
  if(scope==='one')return [row]
  if(scope==='slot')return db.prepare("SELECT * FROM lessons WHERE day=? AND time=? AND state='planned' ORDER BY id").all(row.day,row.time) as Lesson[]
  if(scope==='remaining')return db.prepare("SELECT * FROM lessons WHERE line=? AND (day,time)>=(?,?) AND state IN ('planned','waiting') ORDER BY day,time,id").all(row.line,row.day,row.time) as Lesson[]
  throw Error('เลือกขอบเขตการเลื่อน')
}
export function movePreview(db:Db,id:number,scope:Scope,day:string|null,time:string){
  const first=lesson(db,id)
  const delta=day?(Date.parse(validDate(day))-Date.parse(first.day))/86400000:0
  return affected(db,id,scope).map(row=>({row,nextDay:addDays(row.day,delta),nextTime:time||row.time}))
}
export function moveLessons(db:Db,id:number,scope:Scope,day:string|null,time:string,reason:string,expected?:string){
  if(!reason.trim())throw Error('ระบุเหตุผล')
  return atomic(db,()=>{
    const moves=movePreview(db,id,scope,day,time)
    if(expected!==undefined&&expected!==JSON.stringify(moves))throw Error('ตารางเปลี่ยนแล้ว กรุณาตรวจตัวอย่างอีกครั้ง')
    for(const {row} of moves)db.prepare("UPDATE lessons SET state='waiting' WHERE id=?").run(row.id)
    for(const {row,nextDay,nextTime} of moves){
      if(day){
        if(!row.protected&&nextDay.slice(0,7)>row.origin.slice(0,7))throw Error('คาบชดเชยต้องอยู่ภายในเดือนเดิม')
        checkDate(db,row.line,nextDay,!!row.protected)
        seat(db,row.line,nextDay,nextTime,row.hours)
        const l=entitlement(db,row.line)
        const booked=db.prepare("SELECT coalesce(sum(hours),0) n FROM lessons WHERE line=? AND state='planned'").get(row.line)!
        if(Number(booked.n)+row.hours>Number(l.hours)-Number(l.used)+1e-8)throw Error('ชั่วโมงที่จัดได้ไม่พอ')
      }
      mark(db,row,day?'planned':'waiting',reason,nextDay,nextTime)
      recount(db,row.line)
    }
    return moves.length
  })
}
function renew(db:Db,line:number,day:string){
  const l=entitlement(db,line),key='auto-renew:'+l.bill
  if(Number(l.hours)-Number(l.used)>2||db.prepare('SELECT 1 FROM school_renewals WHERE source=?').get(l.bill))return
  if(l.bill_status!=='paid'&&db.prepare('SELECT 1 FROM school_renewals WHERE renewal=?').get(l.bill))return
  const flexible=db.prepare(`SELECT l.*,coalesce(p.price,l.net) price,coalesce(p.discount,0) line_discount
    FROM school_lines l JOIN school_courses c ON c.id=l.course LEFT JOIN school_line_prices p ON p.line=l.id
    WHERE l.bill=? AND c.start IS NULL AND c.finish IS NULL ORDER BY l.course`).all(l.bill)
  if(!flexible.some(c=>c.id===line))return
  const courses=flexible.map(c=>Number(c.course)).join(',')
  const existing=db.prepare(`SELECT b.id,b.request FROM school_bills b JOIN school_bills src ON src.id=?
    WHERE b.person=src.person AND b.status IN ('open','paid') AND b.id>src.id AND b.date BETWEEN src.date AND ?
    AND NOT EXISTS (SELECT 1 FROM school_renewals r WHERE r.renewal=b.id)
    AND (SELECT group_concat(course,',' ORDER BY course) FROM school_lines WHERE bill=b.id)=?
    ORDER BY (b.request=?) DESC,b.id LIMIT 1`).get(l.bill,day,courses,key)
  if(existing){
    db.prepare('INSERT INTO school_renewals VALUES(?,?)').run(l.bill,existing.id)
    return
  }
  const total=flexible.reduce((sum,c)=>sum+Number(c.price)-Number(c.line_discount),0)
  const discount=flexible.reduce((sum,c)=>sum+Number(c.line_discount),0)
  if(total<=0||db.prepare('SELECT 1 FROM school_bills WHERE request=?').get(key))return
  const id=db.prepare(`INSERT INTO school_bills(person,date,total,entry_fee,books,discount,status,request) SELECT person,?,?,0,0,?,'open',? FROM school_bills WHERE id=?`).run(day,total,discount,key,l.bill).lastInsertRowid
  db.prepare('INSERT INTO school_renewals VALUES(?,?)').run(l.bill,id)
  for(const c of flexible){
    const lineId=db.prepare('INSERT INTO school_lines(bill,course,name,subject,hours,net,days) VALUES(?,?,?,?,?,?,?)').run(id,c.course,c.name,c.subject,c.hours,Number(c.price)-Number(c.line_discount),c.days).lastInsertRowid
    db.prepare('INSERT INTO school_line_prices(line,price,discount) VALUES(?,?,?)').run(lineId,c.price,c.line_discount)
  }
  const settings=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='school_settings'").get()
  const profile=settings?db.prepare('SELECT * FROM school_settings WHERE id=1').get():{}
  const body=documentData(db,'invoice',Number(id),JSON.stringify(profile||{}))
  db.prepare("INSERT INTO school_documents(kind,source,version,issued,body) VALUES('invoice',?,1,?,?)").run(id,day,JSON.stringify(body))
}
export function correctLesson(db:Db,id:number,state:'attended'|'cancelled'|'waiting',reason:string,asOf=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'})){
  if(!reason.trim()||!['attended','cancelled','waiting'].includes(state))throw Error('ตรวจสอบสถานะและเหตุผล')
  atomic(db,()=>{
    const row=lesson(db,id)
    if(row.state===state)return
    const l=entitlement(db,row.line)
    if(state==='attended'){
      if(row.day>asOf)throw Error('วันเข้าเรียนอยู่ในอนาคต')
      if(row.state!=='planned'&&row.state!=='forfeit')seat(db,row.line,row.day,row.time,row.hours)
      const held=db.prepare("SELECT coalesce(sum(hours),0) n FROM lessons WHERE line=? AND state='planned' AND id<>?").get(row.line,row.id)!
      if(row.state!=='forfeit'&&Number(l.used)+Number(held.n)+row.hours>Number(l.hours)+1e-8)throw Error('ชั่วโมงคงเหลือไม่พอ')
    }
    mark(db,row,state,reason)
    recount(db,row.line)
    if(state==='attended')renew(db,row.line,asOf)
  })
}
export function runDeductions(db:Db,today:string){
  validDate(today);initLessons(db)
  return atomic(db,()=>{
    let count=0
    const due=db.prepare(`SELECT e.* FROM lessons e JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill
      WHERE b.status IN ('open','paid') AND e.day<? AND (e.state='planned' OR (e.state='waiting' AND e.protected=0 AND substr(e.origin,1,7)<substr(?,1,7))) ORDER BY e.day,e.time,e.id`).all(today,today) as Lesson[]
    for(const row of due){
      const l=entitlement(db,row.line)
      if(row.state==='waiting'){
        const held=db.prepare("SELECT coalesce(sum(hours),0) n FROM lessons WHERE line=? AND state='planned'").get(row.line)!
        if(Number(held.n)+Number(l.used)+row.hours>Number(l.hours)+1e-8){mark(db,row,'review','มีนัดทดแทนแล้ว กรุณาตรวจสิทธิ์ชดเชย');continue}
      }
      if(Number(l.used)+row.hours>Number(l.hours)+1e-8){mark(db,row,'review','ชั่วโมงคงเหลือไม่พอ');continue}
      if(row.state==='planned'&&(!slotChoices(db,row.day).some(s=>s.time===row.time&&s.hours===row.hours)||l.finish&&row.day>String(l.finish)&&!row.protected)){
        mark(db,row,'review','กรุณาตรวจสอบเวลาเปิดหรือวันหมดอายุ')
        continue
      }
      mark(db,row,row.state==='waiting'?'forfeit':'attended',row.state==='waiting'?'สิ้นเดือนชดเชย':'ตัดชั่วโมงหลังวันเรียน')
      recount(db,row.line)
      renew(db,row.line,today)
      count++
    }
    // A paid renewal may already have crossed the threshold while it was unpaid.
    const settled=db.prepare(`SELECT l.id FROM school_lines l JOIN school_bills b ON b.id=l.bill
      JOIN school_renewals r ON r.renewal=b.id WHERE b.status='paid' AND l.used>0 AND l.hours-l.used<=2
      AND NOT EXISTS(SELECT 1 FROM school_renewals n WHERE n.source=b.id)`).all()
    for(const row of settled)renew(db,Number(row.id),today)
    return count
  })
}

export function digestContent(db:Db,day:string){
  initLessons(db)
  const sections:string[]=[]
  const appointments=db.prepare(`SELECT a.slot,a.subjects,p.name,p.nickname,p.grade FROM school_appointments a JOIN school_people p ON p.id=a.person WHERE a.day=? AND a.status='รอนัดทดสอบ' ORDER BY a.slot,a.id`).all(day)
  if(appointments.length)sections.push('🧪 นัดทดสอบวันนี้\n'+appointments.map(a=>a.slot+' น. · '+(a.nickname||a.name)+'\n'+(a.grade||'-')+' · '+a.subjects).join('\n'))
  const rows=db.prepare(`SELECT e.*,l.subject,l.used,l.hours entitled,l.start,p.id person,p.name,p.nickname,p.grade,b.status FROM lessons e JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill JOIN school_people p ON p.id=b.person WHERE e.day=? AND e.state='planned' AND b.status IN ('open','paid') ORDER BY e.time,p.nickname,e.id`).all(day)
  if(rows.length){
    const blocks=slotChoices(db,day).flatMap(s=>{
      const members=rows.filter(r=>r.time===s.time)
      if(!members.length)return []
      return [s.time+'–'+endTime(s.time,s.hours)+' น. · '+members.length+'/'+s.capacity+'\n'+members.map(r=>'• '+(r.nickname||r.name)+(r.status==='open'?' (รอชำระ)':'')+' · '+(r.grade||'-')+' · '+r.subject).join('\n')]
    })
    sections.push('📚 ตารางเรียนวันนี้\nนักเรียนทั้งหมด '+new Set(rows.map(r=>r.person)).size+' คน\n\n'+blocks.join('\n\n'))
  }
  const reminders:{person:number,name:string,line:number,kind:string,subject:string,span:string,lastDay:string}[]=[]
  for(const r of rows){
    if(!r.start||db.prepare("SELECT 1 FROM lessons WHERE line=? AND state IN ('review','waiting')").get(r.line))continue
    const future=db.prepare("SELECT id,day,time,hours FROM lessons WHERE line=? AND state='planned' AND day>=? ORDER BY day,time,id").all(r.line,day)
    if(!future.length||Math.abs(future.reduce((sum,e)=>sum+Number(e.hours),0)+Number(r.used)-Number(r.entitled))>1e-8)continue
    const final=future[future.length-1],last=final.id===r.id,penultimate=future[future.length-2]?.id===r.id
    if(!last&&!penultimate)continue
    const kind=last?'last':'penultimate'
    if(db.prepare('SELECT 1 FROM lesson_digest_reminders r JOIN lesson_digests d ON d.day=r.day WHERE r.line=? AND r.kind=? AND d.sent=json_array_length(d.payload)').get(r.line,kind))continue
    reminders.push({person:Number(r.person),name:String(r.nickname||r.name),line:Number(r.line),kind,subject:String(r.subject),span:String(r.time)+'–'+endTime(String(r.time),Number(r.hours))+' น.',lastDay:String(final.day)})
  }
  const dateLabel=(d:string)=>new Date(d).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',weekday:'long',day:'numeric',month:'short',year:'numeric'})
  const label=(kind:string)=>kind==='last'?'🔴 เรียนครั้งสุดท้ายวันนี้':'🔔 เรียนก่อนครั้งสุดท้ายวันนี้'
  if(reminders.length){
    const mixed=new Set(reminders.map(r=>r.kind)).size>1
    const blocks=Array.from(new Set(reminders.map(r=>r.person))).map(person=>{
      const rows=reminders.filter(r=>r.person===person),lines=[rows[0].name]
      for(const key of new Set(rows.map(r=>r.lastDay+r.kind))){
        const group=rows.filter(r=>r.lastDay+r.kind===key),r=group[0]
        if(mixed)lines.push(label(r.kind))
        if(r.kind==='penultimate')lines.push('เรียนครั้งสุดท้าย: '+dateLabel(r.lastDay))
        lines.push(...group.map(r=>'• '+r.subject+' '+r.span))
        if(r.kind==='penultimate')lines.push('หลังเรียนครั้งนี้ เหลืออีก 1 ครั้ง')
      }
      return lines.join('\n')
    })
    sections.push((mixed?'🔔 แจ้งเตือนคอร์สวันนี้':label(reminders[0].kind))+'\n'+blocks.join('\n\n'))
  }
  const body=sections.join('\n\n')
  return {text:body?'📅 สรุปวันนี้ '+dateLabel(day)+'\n\n'+body:'',reminders}
}
export function digestText(db:Db,day:string){return digestContent(db,day).text}
