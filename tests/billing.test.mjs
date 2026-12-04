import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { initSchool, addPerson, addCourse, openBill, receiveMoney } from '../lib/school/billing.ts'

test('installments use one bill, settle all subjects together and keep one student identity', () => {
  const db = new DatabaseSync(':memory:')
  initSchool(db)
  const who = addPerson(db, {name:'ทดสอบ นักเรียน',nickname:'หนึ่ง',grade:'ป.1',guardian:'ผู้ปกครอง',phone:'0000000000'})
  const math = addCourse(db, {name:'คณิตศาสตร์',subject:'คณิตศาสตร์',hours:10,price:200000,days:60})
  const thai = addCourse(db, {name:'ภาษาไทย',subject:'ภาษาไทย',hours:10,price:100000,days:60})
  const bill = openBill(db,{person:who,courses:[math,thai],date:'2025-12-01',request:'registration-1'})
  assert.equal(bill.total,340000)
  const first = {bill:bill.id,amount:100000,date:'2025-12-01',method:'card',request:'deposit-1'}
  assert.equal(receiveMoney(db,first).received,103000)
  assert.equal(receiveMoney(db,first).received,103000)
  assert.equal(db.prepare('select student_no from school_people').get().student_no,null)
  const final = {bill:bill.id,amount:240000,date:'2026-01-01',method:'transfer',request:'final-1'}
  assert.equal(receiveMoney(db,final).kind,'full')
  assert.equal(db.prepare('select count(*) n from school_payments').get().n,2)
  assert.equal(db.prepare('select student_no from school_people').get().student_no,1)
  assert.equal(db.prepare('select count(*) n from school_lines').get().n,2)
  assert.throws(()=>receiveMoney(db,{...final,request:'new'}))
  db.close()
})
