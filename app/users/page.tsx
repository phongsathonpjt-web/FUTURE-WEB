import {LedgerTable} from '@/components/ui/ledger-table'
import {SummaryStrip} from '@/components/ui/summary-strip'
import {FormDialog} from '@/components/ui/form-dialog'
import { Input as UiInput } from "@/components/ui/input"
import { Button as UiButton } from "@/components/ui/button"
import { requireMenu } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { menus } from '@/lib/menus';
import { Shell } from '../school-shell';
import { updateRole, updateUser } from '../actions';

type Role = {id:number; name:string; landing:string};
type Staff = {id:number;username:string;name:string;role_id:number;active:number};
function RoleForm({role,grants}:{role?:Role;grants:string[]}) {
  return <form action={updateRole}><input type="hidden" name="id" value={role?.id ?? 0}/><label>ชื่อบทบาท<UiInput name="name" defaultValue={role?.name} required maxLength={120}/></label>
    <fieldset><legend>สิทธิ์เมนู</legend>{menus.map(menu=><label className="check" key={menu.id}><input type="checkbox" name="grant" value={menu.id} defaultChecked={grants.includes(menu.id)}/>{menu.label}</label>)}</fieldset>
    <label>หน้าแรกเมื่อเข้าสู่ระบบ<select name="landing" defaultValue={role?.landing ?? 'home'}>{menus.map(menu=><option value={menu.id} key={menu.id}>{menu.label}</option>)}</select></label><UiButton>บันทึกบทบาท</UiButton></form>;
}
function UserForm({account,roles}:{account?:Staff;roles:Role[]}) {
  return <form action={updateUser}><input type="hidden" name="id" value={account?.id ?? 0}/>
    <label>ชื่อผู้ใช้<UiInput name="username" defaultValue={account?.username} required maxLength={120}/></label>
    <label>ชื่อที่แสดง<UiInput name="name" defaultValue={account?.name} required maxLength={120}/></label>
    <label>{account?'เปลี่ยนรหัสผ่าน (เว้นว่างเพื่อใช้รหัสเดิม)':'รหัสผ่าน'}<UiInput name="password" type="password" autoComplete="new-password" minLength={10} maxLength={256} required={!account}/></label>
    <label>บทบาท<select name="role" defaultValue={account?.role_id ?? ''} required><option value="" disabled>เลือกบทบาท</option>{roles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
    <label className="check"><input type="checkbox" name="active" defaultChecked={account ? Boolean(account.active) : true}/> เปิดใช้งานบัญชี</label><UiButton>บันทึกบัญชีผู้ใช้</UiButton></form>;
}
export default async function Users({searchParams}:PageProps<'/users'>) {
  const user = await requireMenu('users');
  const db = getDb(), feedback = await searchParams;
  const roles = db.prepare('SELECT id,name,landing FROM roles ORDER BY name').all() as Role[];
  const users = db.prepare('SELECT id,username,name,role_id,active FROM users ORDER BY name').all() as Staff[];
  const grants = db.prepare('SELECT role_id,menu FROM role_grants').all();
    return <Shell user={user} title="ผู้ใช้และบทบาท" headingAction={<div className="pay-toolbar"><FormDialog title="สร้างบทบาท"><RoleForm grants={['home']}/></FormDialog><FormDialog primary title="เพิ่มบัญชีผู้ใช้"><UserForm roles={roles}/></FormDialog></div>}>{feedback.error&&<p role="alert">{feedback.error}</p>}{feedback.saved&&<p role="status">บันทึกเรียบร้อยแล้ว</p>}
    <SummaryStrip items={[["บัญชีผู้ใช้ทั้งหมด",users.length+" บัญชี"],["บัญชีที่ใช้งาน",users.filter(u=>u.active).length+" บัญชี"],["บทบาทที่กำหนดไว้",roles.length+" บทบาท"]]}/><section><h2>บัญชีผู้ใช้</h2><div className="ledger-wrap"><LedgerTable><thead><tr><th>ชื่อผู้ใช้งาน</th><th>ชื่อบุคลากร</th><th>บทบาท</th><th>สถานะ</th><th>จัดการ</th></tr></thead><tbody>{users.map(account=><tr key={account.id}><td>{account.username}</td><td>{account.name}</td><td>{roles.find(role=>role.id===account.role_id)?.name}</td><td>{account.active?'ใช้งาน':'ระงับแล้ว'}</td><td><FormDialog title={'แก้ไขบัญชี '+account.name} trigger="แก้ไข"><UserForm roles={roles} account={account}/></FormDialog></td></tr>)}</tbody></LedgerTable></div></section>
    <section><h2>บทบาทและสิทธิ์</h2><div className="pay-toolbar">{roles.map(role=><FormDialog key={role.id} title={'แก้ไขบทบาท '+role.name} trigger={role.name}><RoleForm role={role} grants={grants.filter(grant=>grant.role_id===role.id).map(grant=>String(grant.menu))}/></FormDialog>)}</div></section></Shell>
}