import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDb } from './db';
import { readSession } from './accounts';
import { canOpen } from './menu-access.mjs';

export const COOKIE = 'future_session';
export async function currentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? readSession(getDb(), token) : null;
}
export async function requireMenu(menu: string) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!canOpen(user.grants, menu)) redirect('/access-denied');
  return user;
}
