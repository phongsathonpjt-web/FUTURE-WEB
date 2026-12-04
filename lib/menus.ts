import { canOpen, landingPage } from './menu-access.mjs';

export const menus = [
  { id:'home', label:'หน้าหลัก', description:'เลือกงานที่ต้องการทำ', href:'/' },
  { id:'students', label:'นักเรียน', description:'ผู้สมัครและทะเบียนนักเรียน', href:'/students' },
  { id:'appointments', label:'นัดทดสอบ', description:'ติดตามและลงทะเบียนจากนัดทดสอบ', href:'/appointments' },
  { id:'courses', label:'คอร์สเรียน', description:'คอร์ส รอบเรียน และค่าเรียน', href:'/courses' },
  { id:'payments', label:'รับชำระเงิน', description:'บิลค้าง มัดจำ และใบเสร็จ', href:'/payments' },
  { id:'dashboard', label:'ภาพรวมและรายงาน', description:'กำไร เงินคงเหลือ และบิลค้างชำระ', href:'/dashboard' },
  { id:'schedule', label:'ตารางเรียน', description:'รอบเรียนและชั่วโมงคงเหลือ', href:'/schedule' },
  { id:'expenses', label:'ค่าใช้จ่าย', description:'รายจ่ายและใบสำคัญจ่าย', href:'/expenses' },
  { id:'payroll', label:'จ่ายเงินเดือน', description:'บุคลากร งวดเงินเดือน และการจ่ายจริง', href:'/payroll' },
  { id:'assets', label:'ทรัพย์สิน', description:'ราคาทุน ค่าเสื่อม และการเลิกใช้', href:'/assets' },
  { id:'loans', label:'สินเชื่อ', description:'สัญญาและค่างวด', href:'/loans' },
  { id:'capital', label:'เงินทุน', description:'เงินสด ธนาคาร และผลตรวจนับ', href:'/capital' },
  { id:'stock', label:'สต็อกแบบฝึกหัด', description:'รับเข้า ตรวจนับ และผลต่าง', href:'/stock' },
  { id:'monthly-report', label:'รายงานประจำเดือน', description:'ผลการเรียนรายคนและแบบฝึกหัด', href:'/monthly-report' },
  { id:'users', label:'ผู้ใช้และบทบาท', description:'จัดการบัญชีเจ้าหน้าที่และสิทธิ์การใช้งาน', href:'/users' },
  { id:'settings', label:'ตั้งค่าโรงเรียน', description:'จัดการข้อมูลโรงเรียนสำหรับเอกสาร', href:'/settings' },
];
export function destination(grants: string[], preferred: string) {
  const live = menus.filter(menu => canOpen(grants, menu.id)).map(menu=>menu.id);
  return menus.find(menu=>menu.id === landingPage(live, preferred))?.href ?? '/access-denied';
}
