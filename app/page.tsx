import {schoolDb} from '@/lib/school/server'
import {today} from '@/lib/school/billing'
import {initLessons} from '@/lib/school/lessons'
import { Card, CardContent } from '@/components/ui/card'
import { ArrowUpRight } from 'lucide-react'
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { menus, destination } from '@/lib/menus';
import { Shell } from './school-shell';
export default async function Home() {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!user.grants.includes('home')) redirect(destination(user.grants,user.landing));
  const visible = menus.filter(menu=>menu.id!=='home' && user.grants.includes(menu.id));
  const db=schoolDb(),day=today()
  const showLessons=user.grants.includes('schedule'),showTests=user.grants.includes('appointments')
  if(showLessons)initLessons(db)
  const lessons=showLessons?db.prepare("SELECT e.time, p.name, l.subject FROM lessons e JOIN school_lines l ON l.id=e.line JOIN school_bills b ON b.id=l.bill JOIN school_people p ON p.id=b.person WHERE e.day=? AND e.state IN ('planned','attended') AND b.status IN ('paid','open') ORDER BY e.time,p.name").all(day):[]
  const tests=showTests?db.prepare("SELECT a.slot time, p.name, a.subjects subject FROM school_appointments a JOIN school_people p ON p.id=a.person WHERE a.day=? AND a.status!='ยกเลิก' ORDER BY a.slot,p.name").all(day):[]
  const dateLabel=new Intl.DateTimeFormat('th-TH',{dateStyle:'full',timeZone:'Asia/Bangkok'}).format(new Date(day))
  const panels=[{show:showLessons,title:'ตารางเรียนวันนี้',rows:lessons,href:'/schedule'},{show:showTests,title:'นัดทดสอบวันนี้',rows:tests,href:'/appointments'}].filter(panel=>panel.show)
  return <Shell user={user} title="หน้าหลัก" heading={'สวัสดี '+user.name} subtitle={dateLabel}>
    {panels.length>0&&<div className="home-panels">{panels.map(panel=><section key={panel.href}><div className="pending-head"><h2>{panel.title}</h2><Link href={panel.href}>ดูทั้งหมด</Link></div><strong className="home-count">{panel.rows.length} รายการ</strong>{panel.rows.slice(0,5).map((row,i)=><p key={i}>{String(row.time)} · {String(row.name)} · {String(row.subject)}</p>)}</section>)}</div>}
    <h2>เมนูของคุณ</h2><div className="cards">{visible.map(menu=><Link className="menu-tile" href={menu.href} key={menu.id}><Card><CardContent><ArrowUpRight aria-hidden="true"/><strong>{menu.label}</strong><span>{menu.description}</span></CardContent></Card></Link>)}</div>{!visible.length && <p>บัญชีนี้เข้าถึงได้เฉพาะหน้าหลัก</p>}</Shell>;
}
