import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { menuIds, canOpen } from './menu-access.mjs';

export const SESSION_MS = 12 * 60 * 60 * 1000;
export class InputError extends Error {}
function invalid(message: string): never { throw new InputError(message); }
function transaction<T>(db: DatabaseSync, work: () => T) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
function digest(token: string) { return createHash('sha256').update(token).digest('hex'); }
const hashLimit = 4;
let activeHashes = 0;
async function derive(password: string, salt: string) {
  if (activeHashes >= hashLimit) invalid('ระบบกำลังตรวจรหัสผ่านหลายรายการ กรุณาลองอีกครั้ง');
  activeHashes++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, (error, value) => error ? reject(error) : resolve(value));
    });
  } finally {
    activeHashes--;
  }
}
async function hashPassword(password: string) {
  if (password.length < 10 || password.length > 256) invalid('รหัสผ่านต้องมีความยาว 10–256 ตัวอักษร');
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(password,salt)).toString('hex');
}
export async function bootstrap(db: DatabaseSync, username: string, password: string) {
  if (!username.trim()) invalid('กรอกชื่อผู้ใช้');
  const encoded = await hashPassword(password);
  return transaction(db, () => {
    if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) invalid('มีบัญชีผู้ใช้ในระบบแล้ว');
    const roleId = db.prepare("INSERT INTO roles(name,landing) VALUES('ผู้ดูแลระบบ','home')").run().lastInsertRowid;
    for (const menu of menuIds) db.prepare('INSERT INTO role_grants VALUES(?,?)').run(roleId,menu);
    db.prepare('INSERT INTO users(username,name,password_hash,role_id) VALUES(?,?,?,?)').run(username.trim(),'ผู้ดูแลระบบ',encoded,roleId);
  });
}
export function saveRole(db: DatabaseSync, id: number, name: string, grants: string[], landing: string) {
  if (!name.trim() || name.length > 120 || grants.some(menu => !menuIds.includes(menu)) || !canOpen(grants, landing)) invalid('กรอกชื่อบทบาท และเลือกหน้าแรกจากเมนูที่อนุญาต');
  return transaction(db, () => {
    if (db.prepare('SELECT 1 FROM roles WHERE name=? AND id<>?').get(name.trim(),id)) invalid('มีชื่อบทบาทนี้แล้ว');
    if (id) {
      if (!db.prepare('UPDATE roles SET name=?,landing=? WHERE id=?').run(name.trim(),landing,id).changes) invalid('ไม่พบบทบาท');
      db.prepare('DELETE FROM role_grants WHERE role_id=?').run(id);
    } else {
      id = Number(db.prepare('INSERT INTO roles(name,landing) VALUES(?,?)').run(name.trim(),landing).lastInsertRowid);
    }
    for (const menu of new Set(grants)) db.prepare('INSERT INTO role_grants VALUES(?,?)').run(id,menu);
    ensureManager(db);
    return id;
  });
}
function ensureManager(db: DatabaseSync) {
  if (!db.prepare("SELECT 1 FROM users u JOIN role_grants g ON g.role_id=u.role_id WHERE u.active=1 AND g.menu='users' LIMIT 1").get()) invalid('ต้องเหลือผู้ใช้ที่จัดการบัญชีได้อย่างน้อยหนึ่งคน');
}
export async function saveUser(db: DatabaseSync, id: number, username: string, name: string, password: string, roleId: number, active: boolean, authorize?: () => void) {
  const encoded = password || !id ? await hashPassword(password) : null;
  username = username.trim(); name = name.trim();
  if (!username || !name || username.length > 120 || name.length > 120) invalid('กรอกชื่อผู้ใช้และชื่อที่แสดง ไม่เกิน 120 ตัวอักษร');
  return transaction(db, () => {
    authorize?.();
    if (!db.prepare('SELECT 1 FROM roles WHERE id=?').get(roleId)) invalid('เลือกบทบาทที่มีอยู่');
    if (db.prepare('SELECT 1 FROM users WHERE username=? AND id<>?').get(username,id)) invalid('ชื่อผู้ใช้นี้ถูกใช้แล้ว');
    if (!id) {
      id = Number(db.prepare('INSERT INTO users(username,name,password_hash,role_id,active) VALUES(?,?,?,?,?)')
        .run(username,name,encoded!,roleId,Number(active)).lastInsertRowid);
    } else {
      if (!db.prepare('UPDATE users SET username=?,name=?,role_id=?,active=? WHERE id=?').run(username,name,roleId,Number(active),id).changes) invalid('ไม่พบบัญชีผู้ใช้');
      if (encoded) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(encoded,id);
      if (password || !active) db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
    }
    ensureManager(db);
    return id;
  });
}
export async function signIn(db: DatabaseSync, username: string, password: string, now = Date.now()) {
  if (!password || password.length > 256) return null;
  const row = db.prepare('SELECT id,password_hash FROM users WHERE username=? AND active=1').get(username.trim());
  const [salt,expected] = String(row?.password_hash ?? 'unknown:' + '00'.repeat(64)).split(':');
  if (!timingSafeEqual(await derive(password,salt),Buffer.from(expected,'hex')) || !row) return null;
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);
  const inserted = db.prepare('INSERT INTO sessions SELECT ?,id,? FROM users WHERE id=? AND active=1 AND password_hash=?').run(digest(token),now+SESSION_MS,row.id,row.password_hash);
  return inserted.changes ? token : null;
}
export function readSession(db: DatabaseSync, token: string | undefined, now = Date.now()) {
  if (!token) return null;
  const row = db.prepare(`SELECT u.id,u.name,r.id AS roleId,r.name AS role,r.landing FROM sessions s
    JOIN users u ON u.id=s.user_id JOIN roles r ON r.id=u.role_id WHERE s.digest=? AND s.expires_at>? AND u.active=1`).get(digest(token),now);
  if (!row) return null;
  const grants = db.prepare('SELECT menu FROM role_grants WHERE role_id=?').all(row.roleId).map(g=>String(g.menu));
  return { id:Number(row.id), name:String(row.name), role:String(row.role), landing:String(row.landing), grants };
}
export function endSession(db: DatabaseSync, token?: string) {
  if (token) db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(token));
}
