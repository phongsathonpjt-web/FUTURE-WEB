import { Input as UiInput } from "@/components/ui/input"
import { Textarea as UiTextarea } from "@/components/ui/textarea"
import { Button as UiButton } from "@/components/ui/button"
import Link from 'next/link';


import { requireMenu } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Shell } from '../school-shell';
import { updateSettings } from '../actions';
export default async function Settings({searchParams}:PageProps<'/settings'>) {
  const user = await requireMenu('settings');
  const row = getDb().prepare('SELECT name,address,phone FROM school_settings WHERE id=1').get()!;
  const feedback = await searchParams;
  const last=getDb().prepare("SELECT verified_at,file FROM backup_status WHERE id=1").get();
  return <Shell user={user} title="ตั้งค่าโรงเรียน" subtitle="ข้อมูลสถาบันสำหรับเอกสาร ตารางเรียน และสำเนาข้อมูล"><div className="settings-layout"><section><h2>ข้อมูลโรงเรียน</h2>
    {feedback.saved && <p role="status">บันทึกข้อมูลโรงเรียนแล้ว</p>}{feedback.error && <p role="alert">กรุณาตรวจชื่อโรงเรียน ที่อยู่ และเบอร์ติดต่อ</p>}
    <form action={updateSettings}><label>ชื่อโรงเรียน<UiInput name="name" defaultValue={String(row.name)} maxLength={160} required/></label><label>ที่อยู่<UiTextarea name="address" defaultValue={String(row.address)} maxLength={500}/></label><label>เบอร์ติดต่อ<UiInput type="tel" name="phone" defaultValue={String(row.phone)} maxLength={40}/></label><label>โลโก้บนเอกสาร (PNG/JPEG ไม่เกิน 350 KB)<input type="file" name="logo" accept="image/png,image/jpeg"/></label><UiButton>บันทึกข้อมูลโรงเรียน</UiButton></form></section><aside><section><h2>ตารางเรียนและนัดทดสอบ</h2><UiButton asChild variant="outline"><Link href="/schedule/settings">เวลาเปิด–ปิด วันหยุด และรอบเรียน</Link></UiButton></section><section><h2>สำรองข้อมูล</h2><p>สำเนาล่าสุด {last?new Date(String(last.verified_at)).toLocaleString("th-TH",{timeZone:"Asia/Bangkok"}):"ยังไม่มีสำเนา"}</p><p>ตำแหน่ง {process.env.FUTURE_BACKUP_DIR || "D:\\FUTURE-Backups"} · 01:00 น. · เก็บ 30 วัน</p></section></aside></div></Shell>;
}
