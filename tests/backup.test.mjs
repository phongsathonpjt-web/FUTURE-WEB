import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {backupDay,runBackup} from '../lib/school/backup.ts'
test('verified snapshot preserves rows and second run on the same day reuses snapshot',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'future-backup-'))
 const db=new DatabaseSync(join(dir,'source.db'))
 try{
 db.exec('CREATE TABLE specimen(n); INSERT INTO specimen VALUES(19)')
 const date=new Date('2026-02-01T18:10:00Z');assert.equal(backupDay(date),'2026-02-02')
 const first=await runBackup(db,dir,date)
 const copy=new DatabaseSync(first,{readOnly:true});try{assert.equal(copy.prepare('SELECT n FROM specimen').get().n,19)}finally{copy.close()}
 assert.equal(await runBackup(db,dir,date),first)
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
})
