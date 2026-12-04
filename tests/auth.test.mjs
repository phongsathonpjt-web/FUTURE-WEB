import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../lib/db.ts';
import { bootstrap, signIn, readSession, saveRole, saveUser, endSession, SESSION_MS } from '../lib/accounts.ts';

test('roles, sign in, live grants, expiration, logout and suspension', async () => {
  const db = openDatabase(':memory:');
  await bootstrap(db, 'admin', 'bootstrap-password');
  await assert.rejects(() => bootstrap(db, 'other', 'another-password'));
  assert.equal(await signIn(db, 'admin', 'incorrect'), null);
  const role = saveRole(db, 0, 'ครู', ['home', 'schedule'], 'schedule');
  const id = await saveUser(db, 0, 'teacher', 'ครู', 'teacher-password', role, true);
  const token = await signIn(db, 'teacher', 'teacher-password', 100);
  assert.deepEqual(readSession(db, token, 101).grants.sort(), ['home', 'schedule']);
  assert.equal(readSession(db, token, 101).landing, 'schedule');
  assert.equal(readSession(db, token, 100 + SESSION_MS), null);
  saveRole(db, role, 'ครู', ['home'], 'home');
  assert.deepEqual(readSession(db, token, 101).grants, ['home']);
  await saveUser(db, id, 'teacher', 'ครู', '', role, false);
  await saveUser(db, id, 'teacher', 'ครู', '', role, true);
  assert.equal(readSession(db, token, 101), null);
  const newToken = await signIn(db, 'teacher', 'teacher-password');
  endSession(db, newToken);
  assert.equal(readSession(db, newToken), null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE password_hash = ?').get('teacher-password').n, 0);
  db.close();
});

test('password verification yields to the event loop and bounds invalid logins', async () => {
  const db = openDatabase(':memory:');
  const attempts = Array.from({length: 10}, () => Promise.resolve().then(() => signIn(db, 'missing', 'password123')));
  const pending = Promise.allSettled(attempts);
  const first = await Promise.race([pending.then(() => 'complete'), new Promise(resolve=>setImmediate(()=>resolve('yielded')))]);
  assert.equal(first,'yielded');
  const results = await pending;
  assert.ok(results.some(result => result.status==='rejected' && result.reason.message.includes('ลองอีกครั้ง')));
  assert.ok(results.some(result => result.status==='fulfilled' && result.value===null));
  db.close();
});
