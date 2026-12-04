import {PasswordField} from './password-field'
import {FormDialog} from '@/components/ui/form-dialog'
import {GraduationCap} from 'lucide-react'
import { Input as UiInput } from "@/components/ui/input"
import { Button as UiButton } from "@/components/ui/button"
import { login } from '../actions';
import { currentUser } from '@/lib/auth';
import { destination } from '@/lib/menus';
import { redirect } from 'next/navigation';
export default async function Login({searchParams}:PageProps<'/login'>) {
  const user = await currentUser();
  if (user) redirect(destination(user.grants,user.landing));
  const feedback = await searchParams;
  return <main className="login"><header className="login-heading"><GraduationCap aria-hidden="true"/><h1>ระบบบริหารโรงเรียนสอนพิเศษ</h1><p>Future Tutoring School Management System</p></header><section>
    {feedback.busy && <p role="alert">ระบบกำลังตรวจรหัสผ่านหลายรายการ กรุณาลองอีกครั้ง</p>}
    {feedback.error && <p role="alert">ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง</p>}
    <form action={login}><label>ชื่อผู้ใช้งาน / Username *<UiInput name="username" placeholder="กรอกชื่อผู้ใช้งาน..." autoComplete="username" required autoFocus /></label><PasswordField/><FormDialog title="การลืมรหัสผ่านใช้งาน" trigger="ลืมรหัสผ่าน?"><p>ติดต่อผู้ดูแลระบบของโรงเรียนเพื่อเปลี่ยนรหัสผ่านในเมนูผู้ใช้และบทบาท</p></FormDialog><UiButton className="w-full">เข้าสู่ระบบ</UiButton></form></section></main>;
}
