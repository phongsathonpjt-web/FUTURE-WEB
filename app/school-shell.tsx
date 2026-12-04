import Link from 'next/link'
import { logout } from './actions'
import { menus } from '@/lib/menus'
const groups=[
  ['ภาพรวม',['home','dashboard']],
  ['งานวิชาการ',['students','appointments','courses','schedule','stock','monthly-report']],
  ['การเงิน',['payments','expenses','payroll','assets','loans','capital']],
  ['จัดการระบบ',['users','settings']]
] as const
export function Shell({user,title,children}:{user:{name:string;role:string;grants:string[]}; title:string;children:React.ReactNode}){
 const visible=menus.filter(m=>user.grants.includes(m.id))
 return <div className="workspace"><aside className="sidebar"><div className="brand">FUTURE<small>ระบบบริหารโรงเรียน</small></div>
 <nav aria-label="เมนูหลัก">{groups.map(([label,ids])=>{
  const entries=ids.flatMap(id=>visible.filter(v=>v.id===id))
  return entries.length?<div className="navgroup" key={label}><div className="navlabel">{label}</div>{entries.map(m=><Link key={m.id} href={m.href} aria-current={m.label===title?'page':undefined}>{m.label}</Link>)}</div>:null
 })}</nav><div className="staff"><span>{user.name}</span><small>{user.role}</small><form action={logout}><button>ออกจากระบบ</button></form></div></aside>
 <main className="workarea"><header className="pagehead"><h1>{title}</h1></header>{children}</main></div>
}
