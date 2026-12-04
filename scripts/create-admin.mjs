import { getDb } from '../lib/db.ts';
import { bootstrap } from '../lib/accounts.ts';
import { randomBytes } from 'node:crypto';

try {
  const username = process.argv[2];
  if (!username) throw new Error('วิธีใช้: node scripts/create-admin.mjs <ชื่อผู้ใช้>');
  const generated = !process.env.FUTURE_ADMIN_PASSWORD;
  const password = process.env.FUTURE_ADMIN_PASSWORD || randomBytes(20).toString('base64url');
  await bootstrap(getDb(), username, password);
  console.log('สร้างบัญชีผู้ดูแลเรียบร้อย');
  if (generated) console.log('รหัสผ่านเริ่มต้น (แสดงครั้งเดียว):', password);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
