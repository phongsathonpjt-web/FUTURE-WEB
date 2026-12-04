import test from 'node:test'
import assert from 'node:assert/strict'
import {allocateCourseGp} from '../lib/school/gp.ts'
test('late start divides a package across months, requiring issued books and settled tuition',()=>{
 const p={lesson:'2025-12-20',firstIssue:'2025-12',hours:8,net:130000,completed:false,renewed:false,previousHours:0,previousAmount:0}
 assert.equal(allocateCourseGp(p,'2025-12').amount,16250)
 assert.equal(allocateCourseGp({...p,previousHours:4,previousAmount:16250},'2026-01').amount,16250)
 assert.equal(allocateCourseGp({...p,firstIssue:null},'2025-12').amount,0)
 assert.equal(allocateCourseGp({...p,completed:true},'2025-12').amount,32500)
 assert.equal(allocateCourseGp({...p,hours:16,net:260000,completed:true},'2025-12').amount,32500)
})
