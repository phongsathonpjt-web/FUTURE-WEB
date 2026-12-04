import { requireMenu } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { menus } from '@/lib/menus';
import { Shell } from '../school-shell';
import { updateRole, updateUser } from '../actions';

type Role = {id:number; name:string; landing:string};
type Staff = {id:number;username:string;name:string;role_id:number;active:number};
function RoleForm({role,grants}:{role?:Role;grants:string[]}) {
  return <form action={updateRole}><input type="hidden" name="id" value={role?.id ?? 0}/><label>ชื่อบทบาท<input name="name" defaultValue={role?.name} required maxLength={120}/></label>
    <fieldset><legend>สิทธิ์เมนู</legend>{menus.map(menu=><label className="check" key={menu.id}><input type="checkbox" name="grant" value={menu.id} defaultChecked={grants.includes(menu.id)}/>{menu.label}</label>)}</fieldset>
    <label>หน้าแรกเมื่อเข้าสู่ระบบ<select name="landing" defaultValue={role?.landing ?? 'home'}>{menus.map(menu=><option value={menu.id} key={menu.id}>{menu.label}</option>)}</select></label><button>บันทึกบทบาท</button></form>;
}
function UserForm({account,roles}:{account?:Staff;roles:Role[]}) {
  return <form action={updateUser}><input type="hidden" name="id" value={account?.id ?? 0}/>
    <label>ชื่อผู้ใช้<input name="username" defaultValue={account?.username} required maxLength={120}/></label>
    <label>ชื่อที่แสดง<input name="name" defaultValue={account?.name} required maxLength={120}/></label>
    <label>{account?'เปลี่ยนรหัสผ่าน (เว้นว่างเพื่อใช้รหัสเดิม)':'รหัสผ่าน'}<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={256} required={!account}/></label>
    <label>บทบาท<select name="role" defaultValue={account?.role_id ?? ''} required><option value="" disabled>เลือกบทบาท</option>{roles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
    <label className="check"><input type="checkbox" name="active" defaultChecked={account ? Boolean(account.active) : true}/> เปิดใช้งานบัญชี</label><button>บันทึกบัญชีผู้ใช้</button></form>;
}
export default async function Users({searchParams}:PageProps<'/users'>) {
  const user = await requireMenu('users');
  const db = getDb(), feedback = await searchParams;
  const roles = db.prepare('SELECT id,name,landing FROM roles ORDER BY name').all() as Role[];
  const users = db.prepare('SELECT id,username,name,role_id,active FROM users ORDER BY name').all() as Staff[];
  const grants = db.prepare('SELECT role_id,menu FROM role_grants').all();
  return <Shell user={user} title="ผู้ใช้และบทบาท">{feedback.error && <p role="alert">{feedback.error}</p>}{feedback.saved && <p role="status">บันทึกเรียบร้อยแล้ว</p>}
    <div className="columns"><section><h2>บัญชีผู้ใช้</h2><details><summary>เพิ่มบัญชีผู้ใช้</summary><UserForm roles={roles}/></details>
      {users.map(account=><details key={account.id}><summary>{account.name} · {account.username} <small>{account.active ? roles.find(role=>role.id===account.role_id)?.name : 'ระงับแล้ว'}</small></summary><UserForm roles={roles} account={account}/></details>)}</section>
    <section><h2>บทบาทและสิทธิ์</h2><details><summary>สร้างบทบาท</summary><RoleForm grants={['home']}/></details>
      {roles.map(role=><details key={role.id}><summary>{role.name}</summary><RoleForm role={role} grants={grants.filter(grant=>grant.role_id===role.id).map(grant=>String(grant.menu))}/></details>)}</section></div></Shell>;
}
