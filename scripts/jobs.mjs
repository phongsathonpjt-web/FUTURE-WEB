import {initFinance,generateTemplate} from '../lib/school/finance.ts'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {getDb} from '../lib/db.ts'
import {initSchool,atomic} from '../lib/school/billing.ts'
import {initLessons,runDeductions,digestContent,addDays} from '../lib/school/lessons.ts'

export async function pushStaff(group,text,key) {
  const token=process.env.LINE_CHANNEL_ACCESS_TOKEN
  if(!token||!/^C[0-9a-f]{32}$/i.test(group))throw Error('ตรวจสอบ LINE_STAFF_GROUP_ID และ LINE_CHANNEL_ACCESS_TOKEN')
  const response=await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Line-Retry-Key':key},body:JSON.stringify({to:group,messages:[{type:'text',text}]}),signal:AbortSignal.timeout(15000)})
  if(!response.ok&&!(response.status===409&&response.headers.get('x-line-accepted-request-id')))throw Error('LINE HTTP '+response.status)
}
export async function tick(db,now=new Date(),group=process.env.LINE_STAFF_GROUP_ID,send=pushStaff) {
  initSchool(db)
  initLessons(db)
  const local=new Date(now.valueOf()+7*3600000).toISOString(),day=local.slice(0,10),time=local.slice(11,16)
  initFinance(db)
  for(const template of db.prepare('SELECT id FROM expense_templates').all())generateTemplate(db,Number(template.id),day.slice(0,7))
  runDeductions(db,time<'00:05'?addDays(day,-1):day)
  if(time<'08:00'||!group)return
  if(!/^C[0-9a-f]{32}$/i.test(group))throw Error('ปลายทาง LINE ต้องเป็นกลุ่มเจ้าหน้าที่')
  const digest=atomic(db,()=>{
    const existing=db.prepare('SELECT * FROM lesson_digests WHERE day=?').get(day)
    if(existing)return existing
    const {text,reminders}=digestContent(db,day)
    const chunks=[]
    let part=''
    for(const line of text.split('\n')){
      if(part.length+line.length>=4500){if(part)chunks.push(part);part=''}
      for(const char of line){if(part.length>=4500){chunks.push(part);part=''}part+=char}
      part+='\n'
    }
    if(part.trim())chunks.push(part.trimEnd())
    db.prepare('INSERT INTO lesson_digests VALUES(?,?,?,?,0)').run(day,group,JSON.stringify(chunks),JSON.stringify(chunks.map(()=>randomUUID())))
    for(const r of reminders)db.prepare('INSERT INTO lesson_digest_reminders VALUES(?,?,?)').run(day,r.line,r.kind)
    return db.prepare('SELECT * FROM lesson_digests WHERE day=?').get(day)
  })
  if(digest.destination!==group)throw Error('กลุ่มเจ้าหน้าที่เปลี่ยนระหว่างส่งสรุป')
  const parts=JSON.parse(digest.payload),keys=JSON.parse(digest.retry)
  for(let i=Number(digest.sent);i<parts.length;i++){
    await send(group,parts[i],keys[i])
    db.prepare('UPDATE lesson_digests SET sent=max(sent,?) WHERE day=?').run(i+1,day)
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const once=process.argv.includes('--once')
  do{
    try{await tick(getDb())}catch(error){console.error('งานประจำวัน',error.message);if(once)process.exitCode=1}
    if(!once)await delay(60000)
  }while(!once)
}
