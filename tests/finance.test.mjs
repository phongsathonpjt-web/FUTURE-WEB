import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {initFinance,postExpense,payExpense,balances} from '../lib/school/finance.ts'
test('settle one obligation once at actual cash amount',()=>{
 const db=new DatabaseSync(':memory:');initFinance(db)
 const id=postExpense(db,'ค่าไฟ','2025-12',200000)
 payExpense(db,id,'2026-01-10','bank',185000)
 assert.throws(()=>payExpense(db,id,'2026-01-10','bank',185000))
 assert.equal(balances(db,'2025-12-31').bank,0)
 assert.equal(balances(db,'2026-01-31').bank,-185000)
 assert.equal(db.prepare('select count(*) n from vouchers').get().n,1)
})
test('month-end retirement stops depreciation; early payoff posts one voucher and preserves historical interest',async()=>{
 const {depreciation,newLoan,closeLoan,profit}=await import('../lib/school/finance.ts')
 assert.equal(depreciation(600000,'2026-01-01','2026-02-28','2026-01-31'),10000)
 const db=new DatabaseSync(':memory:');initFinance(db)
 const loan=newLoan(db,'สัญญาทดสอบ','2025-12-15',100000,[{due:'2026-01-15',principal:50000,interest:1000},{due:'2026-02-15',principal:50000,interest:1000}])
 closeLoan(db,loan,'2026-01-01','bank',500,100)
 assert.equal(profit(db,'2026-01-01','2026-01-31'),-600)
 assert.equal(balances(db,'2026-01-31').bank,-600)
 assert.equal(db.prepare('SELECT COUNT(DISTINCT pv) n FROM installments').get().n,1)
})
