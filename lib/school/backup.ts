import {DatabaseSync,backup} from 'node:sqlite'
import {mkdir,readdir,link,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

export const backupDir=()=>process.env.FUTURE_BACKUP_DIR||'D:\\FUTURE-Backups'
export function backupDay(now:Date){
 // The most recent 01:00 Bangkok deadline, including yesterday's if it was missed.
 return new Date(now.getTime()+6*3600000).toISOString().slice(0,10)
}
function check(path:string){
 const snapshot=new DatabaseSync(path,{readOnly:true})
 try{if(snapshot.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok')throw Error('สำเนาฐานข้อมูลไม่ผ่านการตรวจ')}finally{snapshot.close()}
}
export async function runBackup(db:DatabaseSync,dir=backupDir(),now=new Date()){
 await mkdir(dir,{recursive:true})
 const day=backupDay(now),name='future-'+day+'.sqlite',final=join(dir,name),list=await readdir(dir)
 if(list.includes(name)){check(final);return final}
 const temp=join(dir,'backup-'+randomUUID()+'.tmp')
 try{
 await backup(db,temp);check(temp)
 try{await link(temp,final)}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;check(final)}
 }finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e})}
 const cutoff=new Date(Date.parse(day)-29*86400000).toISOString().slice(0,10)
 for(const file of list){if(/^future-\d{4}-\d{2}-\d{2}\.sqlite$/.test(file)&&file.slice(7,17)<cutoff)await unlink(join(dir,file))}
 return final
}
