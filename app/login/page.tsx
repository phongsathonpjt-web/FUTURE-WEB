import { login } from '../actions';
import { currentUser } from '@/lib/auth';
import { destination } from '@/lib/menus';
import { redirect } from 'next/navigation';
export default async function Login({searchParams}:PageProps<'/login'>) {
  const user = await currentUser();
  if (user) redirect(destination(user.grants,user.landing));
  const feedback = await searchParams;
  return <main className="login"><div className="brand">FUTURE <small>ระบบบริหารโรงเรียน</small></div><section><h1>เข้าสู่ระบบ</h1><p>สำหรับเจ้าหน้าที่โรงเรียน</p>
    {feedback.busy && <p role="alert">ระบบกำลังตรวจรหัสผ่านหลายรายการ กรุณาลองอีกครั้ง</p>}
    {feedback.error && <p role="alert">ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง</p>}
    <form action={login}><label>ชื่อผู้ใช้<input name="username" autoComplete="username" required autoFocus /></label><label>รหัสผ่าน<input name="password" type="password" autoComplete="current-password" required /></label><button>เข้าสู่ระบบ</button></form></section></main>;
}
