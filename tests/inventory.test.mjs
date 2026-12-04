import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {initSchool,addPerson,addCourse,openBill,receiveMoney} from '../lib/school/billing.ts'
import {initInventory,stockView,period,saveReport,closeReport,setStock,closeStock,reopen,history,inheritedLevel} from '../lib/school/inventory.ts'
import {parseWorksheetEndpoint} from '../lib/school/inventory-catalog.ts'
test('all four subjects map learning results to ordered worksheet sets',()=>{
  for(const [subject,result,level,set_code] of [['คณิตศาสตร์','F1-5','F1',5],['ภาษาไทย','L๔-71','๔',71],['ภาษาอังกฤษ','G131','G',131],['วิทยาศาสตร์','M2-7-3','M2',703]]){
    assert.deepEqual(parseWorksheetEndpoint(subject,result),{level,set_code})
  }
})
test('draft corrections, confirmations, count of zero, carry and historical revisions',()=>{
  const db=new DatabaseSync(':memory:')
  initSchool(db);initInventory(db)
  const subject='ภาษาอังกฤษ', person=addPerson(db,{name:'ทดสอบ',nickname:'',grade:'ป.1',guardian:'',phone:'000'})
  const course=addCourse(db,{name:'ทดสอบ',subject,hours:8,price:10000,days:90})
  const b=openBill(db,{person,courses:[course],date:'2025-01-01',request:'bill'})
  receiveMoney(db,{bill:b.id,amount:b.total,date:'2025-01-01',method:'cash',request:'pay'})
  const jan='2025-01',feb='2025-02',actor='tester',key=subject+':A:1',other=subject+':B:1'
  const v=m=>period(db,m).version,view=(m,key)=>stockView(db,m).find(r=>r.key===key)
  const save=(month,qty,result)=>saveReport(db,month,person,subject,[{id:'base',level:'A',qty,result,note:''}],v(month),actor)
  assert.throws(()=>closeReport(db,jan,0,actor),/ขาดรายงาน/)
  save(jan,3,'A31')
  assert.equal(stockView(db,jan).reduce((n,r)=>n+r.issued,0),3)
  assert.throws(()=>save(jan,4,'A21'),/ย้อนเกิน/)
  save(jan,4,'A31')
  assert.throws(()=>saveReport(db,jan,person,subject,[],0,actor),/โหลดหน้า/)
  closeReport(db,jan,v(jan),actor)
  assert.equal(stockView(db,jan).reduce((n,r)=>n+r.issued,0),4)
  assert.equal(inheritedLevel(db,feb,person,subject),'A')
  assert.throws(()=>closeStock(db,jan,v(jan),actor),/ขาดยอดนับ/)
  setStock(db,jan,other,'received',2,v(jan),actor)
  for(const r of stockView(db,jan).filter(r=>r.issued))setStock(db,jan,r.key,'counted',0,v(jan),actor)
  closeStock(db,jan,v(jan),actor)
  assert.equal(view(feb,other).opening,7)
  assert.equal(view(feb,key).opening,0)
  save(feb,1,'A1')
  closeReport(db,feb,v(feb),actor)
  setStock(db,feb,key,'received',4,v(feb),actor)
  setStock(db,feb,key,'counted',2,v(feb),actor)
  closeStock(db,feb,v(feb),actor)
  assert.equal(view(feb,key).actual,2)
  assert.throws(()=>reopen(db,jan,'stock','',v(jan),actor),/เหตุผล/)
  reopen(db,jan,'stock','นับใหม่',v(jan),actor)
  setStock(db,jan,key,'counted',3,v(jan),actor)
  closeStock(db,jan,v(jan),actor)
  const changed=view(feb,key)
  assert.deepEqual([changed.opening,changed.actual,changed.difference,changed.counted,changed.issued],[3,5,4,2,1])
  assert.equal(period(db,feb).stock_closed,1)
  assert.equal(history(db,jan,'stock').filter(e=>e.action==='close').length,2)
  reopen(db,jan,'report','แก้หมายเหตุ',v(jan),actor)
  reopen(db,jan,'stock','แก้ต้นทาง',v(jan),actor)
  save(jan,0,'')
  closeReport(db,jan,v(jan),actor)
  assert.equal(history(db,jan,'report').filter(e=>e.action==='close').length,2)
  db.close()
})

test('report and stock download as genuine Excel workbooks with numeric cells',async()=>{
  const {default:ExcelJS}=await import('exceljs')
  const {inventoryWorkbook}=await import('../lib/school/inventory-export.ts')
  const db=new DatabaseSync(':memory:')
  initSchool(db);initInventory(db)
  const month='2025-01'
  const person=addPerson(db,{name:'ตัวอย่าง',nickname:'',grade:'',guardian:'',phone:'000'})
  const course=addCourse(db,{name:'วิทย์',subject:'วิทยาศาสตร์',hours:8,price:10000,days:60})
  const bill=openBill(db,{person,courses:[course],date:month+'-01',request:'reg'})
  receiveMoney(db,{bill:bill.id,amount:bill.total,date:month+'-02',method:'cash',request:'pay'})
  saveReport(db,month,person,'วิทยาศาสตร์',[{id:'base',level:'S1',result:'S1-1',qty:1,note:'ตัวอย่าง'}],0,'tester')
  for(const domain of ['report','stock']){
    const workbook=new ExcelJS.Workbook()
    await workbook.xlsx.load(await inventoryWorkbook(db,month,domain))
    const s=workbook.getWorksheet(month)
    if(domain==='report'){
      assert.equal(s.getCell('F2').value,1)
      assert.equal(s.getCell('B2').value,'ตัวอย่าง')
    }else{
      const row=s.getRows(2,s.rowCount-1).find(r=>r.getCell(1).value==='วิทยาศาสตร์'&&r.getCell(3).value==='S1-1')
      assert.equal(row.getCell(6).value,1)
      assert.equal(row.getCell(7).value,null)
    }
  }
  db.close()
})
