'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { COOKIE, requireMenu } from '@/lib/auth';
import { endSession, InputError, readSession, saveRole, saveUser, SESSION_MS, signIn } from '@/lib/accounts';
import { getDb } from '@/lib/db';
import { destination, menus } from '@/lib/menus';

function field(data: FormData, key: string) { return String(data.get(key) ?? ''); }
export async function login(data: FormData) {
  const db = getDb();
  let token: string | null;
  try {
    token = await signIn(db,field(data,'username'),field(data,'password'));
  } catch (error) {
    if (error instanceof InputError) redirect('/login?busy=1');
    throw error;
  }
  if (!token) redirect('/login?error=1');
  const user = readSession(db,token);
  if (!user) redirect('/login?error=1');
  const jar = await cookies();
  endSession(db,jar.get(COOKIE)?.value);
  jar.set(COOKIE,token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:SESSION_MS/1000});
  redirect(destination(user.grants,user.landing));
}
export async function logout() {
  const jar = await cookies();
  endSession(getDb(), jar.get(COOKIE)?.value);
  jar.delete(COOKIE);
  redirect('/login');
}
function fail(error: unknown): never {
  if (error instanceof InputError) redirect('/users?error='+encodeURIComponent(error.message));
  throw error;
}
export async function updateUser(data: FormData) {
  await requireMenu('users');
  try {
    const token = (await cookies()).get(COOKIE)?.value;
    await saveUser(getDb(),Number(field(data,'id')),field(data,'username'),field(data,'name'),field(data,'password'),Number(field(data,'role')),data.has('active'), () => {
      const current = readSession(getDb(),token);
      if (!current) redirect('/login');
      if (!current.grants.includes('users')) redirect('/access-denied');
    });
  } catch(error) { fail(error); }
  revalidatePath('/users');
  redirect('/users?saved=1');
}
export async function updateRole(data: FormData) {
  await requireMenu('users');
  const db = getDb();
  const id = Number(field(data,'id'));
  // Preserve grants for modules that are awaiting rollout when editing an existing role.
  const live = new Set(menus.map(menu=>menu.id));
  const hidden = db.prepare('SELECT menu FROM role_grants WHERE role_id=?').all(id).map(g=>String(g.menu)).filter(menu=>!live.has(menu));
  const chosen = data.getAll('grant').map(String).filter(menu=>live.has(menu));
  const landing = field(data,'landing');
  try {
    if (!chosen.includes(landing)) throw new InputError('เลือกหน้าแรกจากเมนูที่อนุญาต');
    saveRole(db,id,field(data,'name'),[...chosen,...hidden],landing);
  } catch(error) { fail(error); }
  revalidatePath('/users');
  redirect('/users?saved=1');
}
export async function updateSettings(data: FormData) {
  await requireMenu('settings');
  const name = field(data,'name').trim(), address = field(data,'address').trim(), phone = field(data,'phone').trim();
  if (!name || name.length>160 || address.length>500 || phone.length>40) redirect('/settings?error=1');
  const upload = data.get('logo');
  let logo: string|null=null;
  if(upload instanceof File && upload.size){
    if(upload.size>350000)redirect('/settings?error=1');
    const bytes=Buffer.from(await upload.arrayBuffer());
    const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216?'image/jpeg':null;
    if(!mime)redirect('/settings?error=1');
    logo='data:'+mime+';base64,'+bytes.toString('base64');
  }
  getDb().prepare('UPDATE school_settings SET name=?,address=?,phone=?,logo=COALESCE(?,logo) WHERE id=1').run(name,address,phone,logo);
  revalidatePath('/settings');
  redirect('/settings?saved=1');
}
