import type {DatabaseSync} from 'node:sqlite'
import {profit} from './finance.ts'
import {today} from './billing.ts'
const num=(x:unknown)=>Number(x||0)
export function dashboard(db:DatabaseSync,from:string,to:string) {
 const scalar=(sql:string,...args:string[])=>num(db.prepare(sql).get(...args)?.v)
 const events=(k:string)=>scalar('SELECT SUM(amount) v FROM capital_events WHERE day<=? AND kind=?',to,k)
 const earned=events('profit-opening')+events('loss-opening')+profit(db,'0001-01-01',to)
 const invested=events('deposit')+events('investment-opening')
 const debt=scalar('SELECT SUM(i.principal) v FROM installments i JOIN loans l ON l.id=i.loan LEFT JOIN vouchers v ON v.id=i.pv WHERE l.day<=? AND (v.day IS NULL OR v.day>?)',to,to)
 const interest=scalar('SELECT SUM(i.interest) v FROM installments i LEFT JOIN vouchers v ON v.id=i.pv WHERE i.due<=? AND (v.day IS NULL OR v.day>?)',to,to)
 const bills=scalar("SELECT COUNT(*) v FROM school_bills b WHERE status!='cancelled' AND date<=? AND (paid_day IS NULL OR paid_day>?)",to,to)
 // Payroll is disbursed at approval. A draft is not an approved outstanding wage.
 const payable=scalar("SELECT COALESCE(SUM(planned),0) v FROM vouchers WHERE source='expense' AND COALESCE(planned_day,period||'-01')<=? AND (day IS NULL OR day>?)",to,to)
 const lines=db.prepare('SELECT b.person,b.paid_day,l.finish,l.start,l.id FROM school_lines l JOIN school_bills b ON b.id=l.bill WHERE b.paid_day IS NOT NULL').all()
 const cohort=new Set<number>(),renewed=new Set<number>(),active=new Set<number>(),priorActive=new Set<number>()
 const prev=new Date(from+'T12:00:00Z');prev.setUTCDate(0)
 const prevEnd=prev.toISOString().slice(0,10),prevStart=prevEnd.slice(0,7)+'-01'
 let pending=false
 for(const l of lines){
 const id=num(l.person),start=String(l.start||l.paid_day),finish=l.finish?String(l.finish):null
 if(start<=to&&(!finish||finish>=from))active.add(id)
 if(start<=prevEnd&&(!finish||finish>=prevStart))priorActive.add(id)
 if(!finish||finish<from||finish>to||finish>today())continue
 cohort.add(id)
 const limit=new Date(Date.parse(finish)+30*86400000).toISOString().slice(0,10)
 if(limit>today())pending=true
 if(lines.some(n=>n.person===l.person&&n.paid_day&&String(n.paid_day)>finish&&String(n.paid_day)<=limit&&String(n.paid_day)<=today()))renewed.add(id)
 }
 return {earned,undistributed:earned+events('distribute'),invested,recovery:invested>0?earned/invested:null,debt,interest,payable,bills,cohort:cohort.size,renewed:renewed.size,active:active.size,continuous:[...active].filter(x=>priorActive.has(x)).length,previous:priorActive.size,pending}
}
