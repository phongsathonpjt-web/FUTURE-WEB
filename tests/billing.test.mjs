import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { initSchool, addPerson, addCourse, openBill, receiveMoney, enrollmentHistory, atomic } from '../lib/school/billing.ts'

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

test('student history uses the last subject, month-end and the new full payment date', () => {
  const db=new DatabaseSync(':memory:')
  initSchool(db)
  const person=addPerson(db,{name:'ทดสอบ',phone:'000',nickname:'ก',grade:'ป.1',guardian:'ก'})
  const course=addCourse(db,{name:'ไทย',subject:'ภาษาไทย',hours:4,price:100000,days:60})
  for(const [date,finish] of [['2025-01-01','2025-02-28'],['2025-01-05','2025-03-31'],['2025-05-05','2025-06-15']]){
    const bill=openBill(db,{person,courses:[course],date,request:'bill-'+date})
    receiveMoney(db,{bill:bill.id,amount:bill.total,date,method:'cash',request:'payment-'+date})
    db.prepare('UPDATE school_lines SET finish=? WHERE bill=?').run(finish,bill.id)
  }
  assert.deepEqual(enrollmentHistory(db,person,'2025-05-07'),[
    {day:'2025-01-01',state:'กำลังเรียน'},{day:'2025-04-01',state:'รอต่อคอร์ส'},
    {day:'2025-04-30',state:'พักการเรียน'},{day:'2025-05-05',state:'กำลังเรียน'},
  ])
  db.close()
})

test('opening and settling from one dialog rolls back the invoice when the receipt fails', () => {
  const db=new DatabaseSync(':memory:')
  initSchool(db)
  const person=addPerson(db,{name:'ทดสอบ',nickname:'ก',grade:'ป.1',guardian:'ก',phone:'000'})
  const course=addCourse(db,{name:'ไทย',subject:'ภาษาไทย',hours:4,price:100000,days:60})
  const input={person,courses:[course],date:'2025-12-01',request:'issue-invoice'}
  assert.throws(()=>atomic(db,()=>{
    const bill=openBill(db,input)
    receiveMoney(db,{bill:bill.id,date:input.date,method:'transfer',amount:bill.total+1,request:'overpaid'})
  }))
  assert.equal(db.prepare('SELECT count(*) n FROM school_bills').get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM school_lines').get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM school_payments').get().n,0)
  db.close()
})
