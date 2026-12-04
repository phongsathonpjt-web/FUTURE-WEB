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
  return <Shell user={user} title="หน้าหลัก"><h2>เมนูของคุณ</h2><div className="cards">{visible.map(menu=><Link className="card" href={menu.href} key={menu.id}><strong>{menu.label}</strong><span>{menu.description}</span></Link>)}</div>{!visible.length && <p>บัญชีนี้เข้าถึงได้เฉพาะหน้าหลัก</p>}</Shell>;
}
