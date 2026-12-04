import type {DatabaseSync} from 'node:sqlite'
type Basis={lesson:string,firstIssue:string|null,hours:number,net:number,completed:boolean,renewed:boolean,previousHours:number,previousAmount:number}
export function allocateCourseGp(row:Basis,month:string){
 const first=row.lesson.slice(0,7)
 let hours=0
 if(row.firstIssue&&month>=first&&row.previousHours<8){
  if(row.previousHours>0)hours=8-row.previousHours
  else if(row.firstIssue===month)hours=(row.firstIssue>first||Number(row.lesson.slice(8,10))<=15||row.completed||row.renewed)?8:4
 }
 const basis=row.hours===16?Math.round(row.net/2):row.net
 const total=Math.round(basis/4)
 return {hours,amount:hours===0?0:hours+row.previousHours===8?Math.max(0,total-row.previousAmount):Math.round(total*hours/8)}
}
export function gpReport(db:DatabaseSync,month:string){
 db.exec('CREATE TABLE IF NOT EXISTS worksheet_gp(month TEXT,line INTEGER,hours INTEGER,amount INTEGER,name TEXT,subject TEXT,PRIMARY KEY(month,line))')
 if(db.prepare('SELECT report_closed FROM worksheet_periods WHERE month=?').get(month)?.report_closed)
  return db.prepare('SELECT * FROM worksheet_gp WHERE month=? ORDER BY line').all(month)
 if(!db.prepare("SELECT name FROM sqlite_master WHERE name='lessons'").get())return []
 const lines=db.prepare(`SELECT l.*,p.name,b.person FROM school_lines l JOIN school_bills b ON b.id=l.bill JOIN school_people p ON p.id=b.person WHERE b.status='paid' AND substr(b.paid_day,1,7)<=?`).all(month)
 const result=[]
 for(const line of lines){
  const first=db.prepare("SELECT MIN(day) first FROM lessons WHERE line=? AND state='attended' AND substr(day,1,7)<=?").get(line.id,month)?.first
  if(!first)continue
  const firstMonth=String(first).slice(0,7)
  const issue=db.prepare("SELECT MIN(r.month) issued FROM worksheet_rows r,json_each(r.rows) j WHERE r.person=? AND r.subject=? AND r.month BETWEEN ? AND ? AND json_extract(j.value,'$.qty')>0").get(line.person,line.subject,firstMonth,month)?.issued
  const used=db.prepare("SELECT SUM(hours) total FROM lessons WHERE line=? AND state='attended' AND substr(day,1,7)=?").get(line.id,firstMonth)
  const renewed=db.prepare("SELECT 1 FROM school_lines l JOIN school_bills b ON l.bill=b.id JOIN lessons t ON t.line=l.id WHERE b.person=? AND l.id<>? AND l.subject=? AND l.start>? AND t.day>? AND substr(t.day,1,7)<=? AND t.state IN ('planned','attended')").get(line.person,line.id,line.subject,String(first),String(first),month)
  const prior=db.prepare('SELECT SUM(hours) hours,SUM(amount) amount FROM worksheet_gp WHERE line=? AND month<?').get(line.id,month)!
  const alloc=allocateCourseGp({lesson:String(first),firstIssue:issue?String(issue):null,hours:Number(line.hours),net:Number(line.net),completed:Number(used?.total)>=Number(line.hours),renewed:Boolean(renewed),previousHours:Number(prior.hours),previousAmount:Number(prior.amount)},month)
  if(alloc.hours)result.push({month,line:line.id,name:line.name,subject:line.subject,...alloc})
 }
 return result
}
export function freezeGp(db:DatabaseSync,month:string){
 const rows=gpReport(db,month)
 db.prepare('DELETE FROM worksheet_gp WHERE month=?').run(month)
 for(const r of rows)db.prepare('INSERT INTO worksheet_gp VALUES(?,?,?,?,?,?)').run(month,r.line,r.hours,r.amount,r.name,r.subject)
}
