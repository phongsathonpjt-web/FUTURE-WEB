import {CollapseMenu} from './collapse-menu'
import { MobileMenu } from './mobile-menu'
import { GraduationCap } from 'lucide-react'
import { House, ChartColumn, Users, CalendarCheck, BookOpen, CalendarDays, Package, ClipboardList, Wallet, Receipt, Banknote, Building2, Landmark, Coins, ShieldCheck, Settings, LogOut, type LucideIcon } from 'lucide-react'
import { Button as UiButton } from "@/components/ui/button"
import Link from 'next/link'
import { logout } from './actions'
import { menus } from '@/lib/menus'
const icons:Record<string,LucideIcon>={home:House,dashboard:ChartColumn,students:Users,appointments:CalendarCheck,courses:BookOpen,schedule:CalendarDays,stock:Package,'monthly-report':ClipboardList,payments:Wallet,expenses:Receipt,payroll:Banknote,assets:Building2,loans:Landmark,capital:Coins,users:ShieldCheck,settings:Settings}
const groups=[
  ['ภาพรวม',['dashboard']],
  ['งานนักเรียน',['students','appointments','courses']],
  ['การเรียน',['schedule','stock','monthly-report']],
  ['การเงิน',['payments','expenses','payroll','assets','loans','capital']],
  ['จัดการระบบ',['users','settings']]
] as const
export function Shell({user,title,heading=title,subtitle,headingAction,children}:{user:{name:string;role:string;grants:string[]}; title:string;heading?:string;subtitle?:string;headingAction?:React.ReactNode;children:React.ReactNode}){
 const visible=menus.filter(m=>user.grants.includes(m.id))
 const active=menus.find(m=>m.label===title)
 const Icon=active?icons[active.id]:null
 const navigation = (
 <nav aria-label="เมนูหลัก">{user.grants.includes('home')&&<Link aria-label="หน้าหลัก" className="nav-home" href="/"><House size={18}/><span>หน้าหลัก</span></Link>}{groups.map(([label,ids])=>{
  const entries=ids.flatMap(id=>visible.filter(v=>v.id===id))
  return entries.length?<div className="navgroup" key={label}><div className="navlabel">{label}</div>{entries.map(m=>{const Icon=icons[m.id];return <Link key={m.id} href={m.href} aria-label={m.label} title={m.label} aria-current={m.label===title?'page':undefined}><Icon aria-hidden="true"/><span><b>{m.label}</b><small>{m.description}</small></span></Link>})}</div>:null
 })}</nav>)
 return <div className="workspace"><aside className="sidebar"><div className="school-brand"><GraduationCap aria-hidden="true"/><div className="brand">โรงเรียนเสริมทักษะฟิวเจอร์<small>ระบบบริหารโรงเรียน</small></div><CollapseMenu/></div>{navigation}</aside><div className="workspace-body"><div className="topbar"><MobileMenu>{navigation}</MobileMenu>{user.grants.includes('home')&&<UiButton asChild variant="secondary"><Link href="/"><House/>หน้าหลัก</Link></UiButton>}<span className="topbrand">โรงเรียนเสริมทักษะฟิวเจอร์</span><span className="breadcrumb">{title}</span><div className="staff"><span className="avatar" aria-hidden="true">{Array.from(user.name)[0]}</span><div><span>{user.name}</span><small>{user.role}</small></div><form action={logout}><UiButton variant="outline" aria-label="ออกจากระบบ" title="ออกจากระบบ"><LogOut/><span className="logout-label">ออกจากระบบ</span></UiButton></form></div></div>
 <main className="workarea"><header className="pagehead"><div className="page-title-block">{Icon&&<Icon aria-hidden="true"/>}<div><h1>{heading}</h1>{subtitle&&<p>{subtitle}</p>}</div></div>{headingAction}</header>{children}</main></div></div>
}
