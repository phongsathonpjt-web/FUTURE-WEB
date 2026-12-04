import { getDb } from '../lib/db.ts'
import { backupDay, runBackup } from '../lib/school/backup.ts'
const db=getDb()
let completed=''
async function tick(){
  const day=backupDay(new Date())
  if(day===completed)return
  const file=await runBackup(db)
  db.prepare('INSERT INTO backup_status VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at,file=excluded.file').run(new Date().toISOString(),file)
  completed=day
  console.log('สำรองและตรวจสอบแล้ว',file)
}
if(process.argv.includes('--once'))await tick()
else for(;;){try{await tick()}catch(e){console.error('สำรองไม่สำเร็จ',e.message)}await new Promise(r=>setTimeout(r,60000))}
