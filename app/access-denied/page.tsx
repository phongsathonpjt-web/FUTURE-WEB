import { Button as UiButton } from "@/components/ui/button"
import { currentUser } from '@/lib/auth';
import { destination } from '@/lib/menus';
import Link from 'next/link';
import { logout } from '../actions';
import { redirect } from 'next/navigation';
export default async function Denied() {
  const user = await currentUser();
  if (!user) redirect('/login');
  const href = destination(user.grants,user.landing);
  return <main className="denied-page"><section><h1>ไม่มีสิทธิ์เปิดหน้านี้</h1>{href!=='/access-denied' && <Link href={href}>กลับสู่หน้าที่ได้รับสิทธิ์</Link>}<form action={logout}><UiButton>ออกจากระบบ</UiButton></form></section></main>;
}
