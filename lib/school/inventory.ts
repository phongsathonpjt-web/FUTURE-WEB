import {freezeGp} from './gp.ts'
import type { DatabaseSync as Db } from 'node:sqlite'
import { atomic } from './billing.ts'
import { WORKSHEET_SUBJECTS, WORKSHEET_LEVELS, worksheetCatalog, worksheetSets, parseWorksheetEndpoint, writtenRange, type WorksheetSubject } from './inventory-catalog.ts'

export function monthKey(month:string) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw Error('เดือนต้องอยู่ในรูปปี-เดือน')
  return month
}
export function adjacent(month:string,delta:number) {
  monthKey(month)
  return new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1+delta,1)).toISOString().slice(0,7)
}
export function initInventory(db:Db){
  db.exec(`CREATE TABLE IF NOT EXISTS worksheet_periods(month TEXT PRIMARY KEY,report_closed INTEGER DEFAULT 0,stock_closed INTEGER DEFAULT 0,version INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS worksheet_rows(month TEXT, person INTEGER REFERENCES school_people, subject TEXT, rows TEXT NOT NULL, PRIMARY KEY(month,person,subject));
    CREATE TABLE IF NOT EXISTS worksheet_values(month TEXT, item TEXT, received INTEGER DEFAULT 0, counted INTEGER, PRIMARY KEY(month,item));
    CREATE TABLE IF NOT EXISTS worksheet_audit(id INTEGER PRIMARY KEY,month TEXT,domain TEXT,action TEXT,actor TEXT,time TEXT DEFAULT CURRENT_TIMESTAMP,reason TEXT,prior TEXT,updated TEXT);`)
}
export function period(db:Db,month:string) {
  return db.prepare('SELECT * FROM worksheet_periods WHERE month=?').get(monthKey(month)) ?? {version:0,report_closed:0,stock_closed:0}
}
type Domain='report'|'stock'
function change(db:Db,month:string,domain:Domain,version:number,actor:string,action:string,reason:string,apply:()=>[unknown,unknown]){
  monthKey(month)
  return atomic(db,()=>{
    const state=period(db,month)
    if(state.version!==version)throw Error('มีรายการใหม่ กรุณาโหลดหน้าอีกครั้ง')
    const first=db.prepare('SELECT MIN(month) first FROM worksheet_periods').get()?.first
    if(first && !db.prepare('SELECT month FROM worksheet_periods WHERE month=?').get(month))throw Error('กรุณายืนยันรายงานเดือนก่อนเพื่อเปิดรอบ')
    db.prepare('INSERT OR IGNORE INTO worksheet_periods(month) VALUES(?)').run(month)
    if(action==='reopen'){
      if(!state[domain+'_closed']||!reason.trim())throw Error('กรุณาระบุเหตุผลเปิดรอบที่ปิดแล้ว')
    } else if(state[domain+'_closed'])throw Error('กรุณาเปิดรอบเพื่อแก้ไข')
    const [before,after]=apply()
    db.prepare('INSERT INTO worksheet_audit(month,domain,action,actor,reason,prior,updated) VALUES(?,?,?,?,?,?,?)').run(month,domain,action,actor,reason,JSON.stringify(before),JSON.stringify(after))
    db.prepare('UPDATE worksheet_periods SET version=version+1 WHERE month=?').run(month)
  })
}
export function roster(db:Db,month:string){
  const end=adjacent(month,1)+'-01',start=month+'-01'
  return db.prepare(`SELECT DISTINCT p.id,p.name,p.student_no,l.subject FROM school_bills b JOIN school_people p ON p.id=b.person JOIN school_lines l ON l.bill=b.id WHERE b.status='paid' AND b.paid_day<? AND COALESCE(l.start,b.paid_day)<? AND (l.finish IS NULL OR l.finish>=?) UNION SELECT p.id,p.name,p.student_no,r.subject FROM worksheet_rows r JOIN school_people p ON p.id=r.person WHERE r.month=? ORDER BY name,subject`).all(end,end,start,month).map(r=>({person:Number(r.id),name:String(r.name),number:Number(r.student_no),subject:String(r.subject)}))
}
export type ReportRow={id:string,level:string,result:string,qty:number,note:string}
export function rowsFor(db:Db,month:string,person:number,subject:string):ReportRow[]{
  const record=db.prepare('SELECT rows FROM worksheet_rows WHERE month=? AND person=? AND subject=?').get(month,person,subject)
  return JSON.parse(String(record?.rows??'[]'))
}
export function inheritedLevel(db:Db,month:string,person:number,subject:string){
  const revision=db.prepare("SELECT updated FROM worksheet_audit WHERE month=? AND domain='report' AND action='close' ORDER BY id DESC LIMIT 1").get(adjacent(month,-1))
  if(!revision)return ''
  const groups=JSON.parse(String(revision.updated)) as {person:number,subject:string,rows:ReportRow[]}[]
  const row=groups.find(group=>group.person===person&&group.subject===subject)?.rows.at(-1)
  return row ? parseWorksheetEndpoint(subject as WorksheetSubject,row.result,row.level)?.level || row.level : ''
}
function issueKeys(subject:string,row:ReportRow){
  if(!WORKSHEET_SUBJECTS.includes(subject as WorksheetSubject))throw Error('วิชาไม่ตรงกับหลักสูตร')
  const s=subject as WorksheetSubject
  if(row.level && !WORKSHEET_LEVELS[s].includes(row.level))throw Error('ระดับเริ่มต้นไม่ตรงกับวิชา')
  if(!Number.isSafeInteger(row.qty)||row.qty<0||row.qty>20)throw Error('จำนวนต้องเป็นจำนวนเต็ม 0–20 ชุด')
  if(row.qty===0)return []
  const end=parseWorksheetEndpoint(s,row.result,row.level)
  if(!end)throw Error('กรุณาระบุรหัสชุดสุดท้ายให้ตรงกับวิชาและระดับ')
  const sets=worksheetSets(s,end.level), last=sets.indexOf(end.set_code),first=last-row.qty+1
  const range=writtenRange(s,row.result)
  if(first<0 || range && (!range.valid ||sets[first]!==range.start))throw Error('ช่วงชุดไม่ตรงกับจำนวน หรือย้อนเกินต้นระดับ')
  return sets.slice(first,last+1).map(set=>[s,end.level,set].join(':'))
}
export function saveReport(db:Db,month:string,person:number,subject:string,rows:ReportRow[],version:number,actor:string) {
  change(db,month,'report',version,actor,'save','',()=>{
    if(!roster(db,month).some(p=>p.person===person&&p.subject===subject))throw Error('ไม่พบผู้เรียนในวิชานี้')
    if(!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('กรุณาตรวจบรรทัดซ้ำหรือว่าง')
    const before=rowsFor(db,month,person,subject)
    for(const row of rows){
      if(!/^[\w-]{1,80}$/.test(row.id)||row.note.length>2000||row.result.length>300)throw Error('ข้อมูลบรรทัดรายงานไม่ถูกต้อง')
      issueKeys(subject,row)
    }
    if(period(db,month).stock_closed)throw Error('เปิดรอบสต็อกก่อนแก้ไขรายงาน')
    db.prepare('INSERT INTO worksheet_rows VALUES(?,?,?,?) ON CONFLICT(month,person,subject) DO UPDATE SET rows=excluded.rows').run(month,person,subject,JSON.stringify(rows))
    return [{person,subject,rows:before},{person,subject,rows}]
  })
}
export function reportView(db:Db,month:string){
  if(period(db,month).report_closed){
    const confirmed=db.prepare("SELECT updated FROM worksheet_audit WHERE month=? AND domain='report' AND action='close' ORDER BY id DESC LIMIT 1").get(month)
    if(confirmed)return JSON.parse(String(confirmed.updated)) as (ReturnType<typeof roster>[number]&{rows:ReportRow[]})[]
  }
  return roster(db,month).map(p=>({...p,rows:rowsFor(db,month,p.person,p.subject)}))
}
export function gpIssues(db:Db,month:string){
  return db.prepare(`SELECT DISTINCT p.name, l.subject FROM school_bills b JOIN school_people p ON p.id=b.person LEFT JOIN school_lines l ON l.bill=b.id WHERE b.status='paid' AND substr(b.paid_day,1,7)=? AND (l.id IS NULL OR l.hours<=0 OR l.net<0 OR NOT EXISTS(SELECT 1 FROM school_effective_payments t WHERE t.bill=b.id AND t.kind='full') OR b.total!=(SELECT COALESCE(sum(net),0) FROM school_lines WHERE bill=b.id)+b.entry_fee+b.books)`).all(month)
}
export function closeReport(db:Db,month:string,version:number,actor:string){
  change(db,month,'report',version,actor,'close','',()=>{
    const snapshot=reportView(db,month),missing=snapshot.filter(p=>!p.rows.length)
    if(missing.length)throw Error('ยังขาดรายงาน '+missing.map(p=>p.name+' '+p.subject).join(', '))
    if(gpIssues(db,month).length)throw Error('กรุณาตรวจหลักฐานใบเสร็จและค่าเรียนสำหรับ GP')
    freezeGp(db,month)
    db.prepare('UPDATE worksheet_periods SET report_closed=1 WHERE month=?').run(month)
    db.prepare('INSERT OR IGNORE INTO worksheet_periods(month) VALUES(?)').run(adjacent(month,1))
    return [false,snapshot]
  })
}
export const items=worksheetCatalog().map(r=>({...r,key:[r.subject,r.level,r.set_code].join(':')}))
export function stockView(db:Db,month:string) {
  monthKey(month)
  const months=db.prepare('SELECT month FROM worksheet_periods WHERE month<=? ORDER BY month').all(month).map(r=>String(r.month))
  if(!months.includes(month))months.push(month)
  const prior=new Map<string,number>()
  const records=db.prepare('SELECT month,item,received,counted FROM worksheet_values WHERE month<=?').all(month)
  const byKey=new Map(records.map(r=>[r.month+'|'+r.item,r]))
  const issues=new Map<string,number>()
  for(const group of db.prepare('SELECT month,subject,rows FROM worksheet_rows WHERE month<=?').all(month)){
    for(const row of JSON.parse(String(group.rows)) as ReportRow[])for(const item of issueKeys(String(group.subject),row)){
      const key=group.month+'|'+item
      issues.set(key,(issues.get(key)??0)+1)
    }
  }
  function balance(m:string,item:typeof items[number]){
    const key=m+'|'+item.key, values=byKey.get(key),opening=prior.get(item.key)??item.quantity
    const received=Number(values?.received??0),issued=issues.get(key)??0
    const counted=values?.counted==null?null:Number(values.counted)
    const actual=!issued||counted===null?null:opening+received-counted
    const closing=issued?(counted??(opening+received-issued)):opening+received
    prior.set(item.key,closing)
    return {...item,opening,received,issued,counted,actual,closing,difference:actual===null?null:actual-issued}
  }
  for(const m of months.slice(0,-1))for(const item of items)balance(m,item)
  return items.map(item=>balance(month,item))
}
export function setStock(db:Db,month:string,key:string,field:'received'|'counted',quantity:number,version:number,actor:string){
  change(db,month,'stock',version,actor,field,'',()=>{
    const item=stockView(db,month).find(r=>r.key===key)
    if(!item||!Number.isSafeInteger(quantity)||quantity<0||quantity>1000000)throw Error('กรุณาตรวจชุดและจำนวน')
    if(field==='counted'&&!item.issued)throw Error('นับเฉพาะชุดที่มีเบิก')
    if(field!=='received'&&field!=='counted')throw Error('ประเภทไม่ถูกต้อง')
    db.prepare('INSERT INTO worksheet_values(month,item,'+field+') VALUES(?,?,?) ON CONFLICT(month,item) DO UPDATE SET '+field+'=excluded.'+field).run(month,key,quantity)
    return [{key,value:item[field]},{key,value:quantity}]
  })
}
export function closeStock(db:Db,month:string,version:number,actor:string){
  change(db,month,'stock',version,actor,'close','',()=>{
    if(!period(db,month).report_closed)throw Error('กรุณายืนยันรายงานก่อนปิดสต็อก')
    const view=stockView(db,month),missing=view.filter(r=>r.issued&&r.counted===null)
    if(missing.length)throw Error('ยังขาดยอดนับ '+missing.map(r=>r.key).join(', '))
    db.prepare('UPDATE worksheet_periods SET stock_closed=1 WHERE month=?').run(month)
    return [false,view.filter(r=>r.issued||r.received||r.counted!==null)]
  })
}
export function reopen(db:Db,month:string,domain:Domain,reason:string,version:number,actor:string){
  change(db,month,domain,version,actor,'reopen',reason,()=>{
    db.prepare('UPDATE worksheet_periods SET '+domain+'_closed=0 WHERE month=?').run(month)
    return [true,false]
  })
}
export function history(db:Db,month:string,domain:Domain){
  return db.prepare('SELECT * FROM worksheet_audit WHERE month=? AND domain=? ORDER BY id DESC').all(month,domain)
}
