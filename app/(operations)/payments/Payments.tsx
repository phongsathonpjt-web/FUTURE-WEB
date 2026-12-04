import Link from 'next/link'
import {randomUUID} from 'node:crypto'
import {schoolDb} from '@/lib/school/server'
import {today} from '@/lib/school/billing'
import {billingReport} from './report'
import {saveSchool} from '../actions'
const save=saveSchool.bind(null,'payments')
const baht=(v:unknown)=>(Number(v)/100).toLocaleString('th-TH',{minimumFractionDigits:2})
const label:Record<string,string>={open:'รอชำระ',paid:'ชำระครบ',cancelled:'ยกเลิก',cash:'เงินสด',transfer:'โอนเงิน',card:'บัตรเครดิต'}
function Hidden({name,value}:{name:string,value:unknown}){return <input type="hidden" name={name} value={String(value??'')}/>}
function Money({name,title,value=0}:{name:string,title:string,value?:number}){return <label>{title}<input type="number" min="0" step=".01" name={name} defaultValue={value/100}/></label>}
export function Payments({q,appointmentAccess}:{q:Record<string,string|undefined>,appointmentAccess:boolean}){
 const db=schoolDb(), people=db.prepare('SELECT id,name FROM school_people ORDER BY name').all(),courses=db.prepare('SELECT * FROM school_courses ORDER BY name').all()
 const promos=db.prepare("SELECT p.*, (SELECT COUNT(*) FROM school_bill_meta m JOIN school_bills b ON b.id=m.bill WHERE m.promotion=p.id AND b.status!='cancelled') used FROM school_promotions p ORDER BY id DESC").all()
 const old=q.edit?db.prepare("SELECT b.*,m.promotion FROM school_bills b LEFT JOIN school_bill_meta m ON b.id=m.bill WHERE b.id=? AND b.status='open' AND NOT EXISTS(SELECT 1 FROM school_effective_payments WHERE bill=b.id)").get(Number(q.edit)):null
 const oldLines=old?db.prepare('SELECT l.*,p.price,p.discount FROM school_lines l LEFT JOIN school_line_prices p ON p.line=l.id WHERE l.bill=?').all(old.id):[]
 const promo=promos.find(p=>p.id===old?.promotion)
 const originalDiscount=oldLines.some(l=>l.price===null)?0:Number(old?.discount||0)-oldLines.reduce((a,l)=>a+Number(l.discount||0),0)-Number(promo?.value||0)
 const {bills,receipts}=billingReport(db,q)
 const filters=new URLSearchParams();for(const key of ['from','to','search','method','status'])if(q[key])filters.set(key,q[key]!)
 return <><details open={!!(q.person||old)}><summary>{old?'แก้ไขบิล INV-'+old.id:'ออกใบเสร็จใหม่'}</summary><form action={save}>
 <label>ผู้สมัคร<select name="person" required defaultValue={String(old?.person||q.person||'')}><option value="">เลือกผู้สมัคร</option>{people.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</select></label><Hidden name="request" value={randomUUID()}/>{appointmentAccess&&<Hidden name="appointment" value={old?.appointment||q.appointment}/>}
 {old&&<><Hidden name="replaces" value={old.id}/><label>เหตุผลที่แก้ไข<input name="reason" required/></label></>}
 <fieldset className="course-lines"><legend>เลือกคอร์สและตรวจยอดต่อรายการ</legend>{courses.map(c=>{const l=oldLines.find(l=>l.course===c.id);return <div key={String(c.id)}><label><input type="checkbox" name="course" value={String(c.id)} defaultChecked={!!l}/>{String(c.name)}</label><label>ชั่วโมง<input type="number" min=".01" step="any" name={'hours'+c.id} defaultValue={Number(l?.hours??c.hours)}/></label><Money name={'price'+c.id} title="ค่าเรียน (บาท)" value={Number(l?.price??l?.net??c.price)}/><Money name={'discount'+c.id} title="ส่วนลดรายคอร์ส (บาท)" value={Number(l?.discount||0)}/></div>})}</fieldset>
 <Money title="ค่าหนังสือ (บาท)" name="books" value={Number(old?.books||0)}/><Money title="ส่วนลดเพิ่มเติม (บาท)" name="discount" value={originalDiscount}/>
 <label>โปรโมชั่น<select name="promotion" defaultValue={String(old?.promotion||'')}><option value="">ไม่มี</option>{promos.map(p=><option key={String(p.id)} value={String(p.id)}>{String(p.name)} · {baht(p.value)} บาท · ใช้ {String(p.used)}/{String(p.limit_uses)}</option>)}</select></label>
 <label>วันที่เปิดบิล<input type="date" name="date" required defaultValue={String(old?.date||today())}/></label><button>{old?'ออกบิลแทนฉบับเดิม':'เปิดบิล'}</button></form></details>
 <details><summary>เพิ่มโปรโมชั่น</summary><form action={save}><Hidden name="op" value="promotion"/><label>ชื่อโปรโมชั่น<input name="name" required/></label><Money name="value" title="ส่วนลด (บาท)"/><label>จำนวนสิทธิ์<input type="number" name="limit" min="1" required/></label><label>เริ่ม<input type="date" name="start" required/></label><label>สิ้นสุด<input type="date" name="finish" required/></label><button>เพิ่มโปรโมชั่น</button></form></details>
 <h2>ค้นหาบิลและใบเสร็จ</h2><form method="get"><label>ชื่อหรือเลขเอกสาร<input name="search" defaultValue={q.search}/></label>{['from','to'].map((k,i)=><label key={k}>{i?'ถึงวันที่':'ตั้งแต่วันที่'}<input type="date" name={k} defaultValue={q[k]}/></label>)}{[['status','สถานะบิล','open','paid','cancelled'],['method','วิธีชำระ','cash','transfer','card']].map(([key,title,...opts])=><label key={key}>{title}<select name={key} defaultValue={q[key]}><option value="">ทั้งหมด</option>{opts.map(v=><option value={v} key={v}>{label[v]}</option>)}</select></label>)}<button>กรองรายการ</button></form><p><a href={'/payments/export?format=xlsx&'+filters}>ดาวน์โหลด Excel</a> · <a href={'/payments/export?format=json&'+filters}>ดาวน์โหลด JSON</a></p>
 <h2>บิลลงทะเบียน</h2>{bills.map(b=><details key={String(b.id)}><summary>INV-{String(b.id)} · {String(b.name)} · {label[String(b.status)]} · {baht(b.total)} บาท</summary>
 <p><Link href={'/payments/invoice/'+b.id}>เปิดใบแจ้งหนี้</Link>{b.replaces&&' · แทน INV-'+b.replaces}{b.reason&&' · '+b.reason}</p>
 {b.status==='open'&&<><p>รับแล้ว {baht(b.paid)} บาท · ยังค้าง {baht(Number(b.total)-Number(b.paid))} บาท</p><form action={save}><Hidden name="request" value={randomUUID()}/><Hidden name="bill" value={b.id}/><Money name="amount" title="รับชำระครั้งนี้ (บาท)" value={Number(b.total)-Number(b.paid)}/><label>วันที่รับเงิน<input name="date" type="date" defaultValue={today()} required/></label><label>วิธีรับเงิน<select name="method"><option value="cash">เงินสด</option><option value="transfer">โอนเงิน</option><option value="card">บัตรเครดิต +3%</option></select></label><button>บันทึกรับเงิน</button></form>
 {!Number(b.paid)&&<><Link href={'/payments?edit='+b.id}>แก้ไขและออกบิลแทน</Link><form action={save}><Hidden name="op" value="cancel"/><Hidden name="bill" value={b.id}/><label>เหตุผลยกเลิกบิล<input name="reason" required/></label><button>ยกเลิกบิล</button></form></>}</>}</details>)}
 <h2>ประวัติใบเสร็จ</h2>{receipts.map(r=><details key={String(r.id)}><summary>RC-{String(r.id)} · {String(r.date)} · {String(r.name)} · {baht(r.received)} บาท {r.reason?'· ยกเลิกแล้ว':''}</summary><Link href={'/payments/receipt/'+r.id}>เปิดใบเสร็จ</Link>{r.reason?<p>{String(r.reason)}</p>:<form action={save}><Hidden name="op" value="void"/><Hidden name="id" value={r.id}/><label>เหตุผลที่บันทึกรับเงินผิด<input name="reason" required/></label><button>ยกเลิกรายการรับเงินที่ลงผิด</button></form>}</details>)}</>
}
