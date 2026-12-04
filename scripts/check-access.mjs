// Run after npm run build. This check owns its temporary database and local server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { openDatabase } from '../lib/db.ts';
import { bootstrap, saveRole, saveUser } from '../lib/accounts.ts';

const dir = await mkdtemp(join(tmpdir(),'future-access-'));
const path = join(dir,'school.sqlite');
const db = openDatabase(path);
const password = randomBytes(16).toString('hex');
await bootstrap(db,'fixture-admin',password);
const role = saveRole(db,0,'Fixture role',['settings'],'settings');
const staff = await saveUser(db,0,'fixture-staff','Fixture staff',password,role,true);
const server = spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','0'],{
  env:{...process.env,FUTURE_DB_PATH:path,NODE_ENV:'production'},stdio:['ignore','pipe','pipe']
});
let output = '';
server.stdout.on('data',chunk=>{output+=chunk;});
server.stderr.on('data',chunk=>{output+=chunk;});
try {
  for(let i=0; i<200 && !output.includes('Ready'); i++) {
    if (server.exitCode !== null) throw new Error(output);
    await delay(50);
  }
  const base = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base,output);
  const get = (route,cookie='')=>fetch(base+route,{headers:{cookie},redirect:'manual'});
  const formAction = (html,field)=> {
    const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)].map(m=>m[0]).find(item=>item.includes('name="'+field+'"'));
    const action = form?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
    assert.ok(action,'Expected server action on form containing '+field);
    return action;
  };
  const post = (route,action,fields,cookie='')=>{
    const form = new FormData();
    form.set(action,'');
    for(const [key,value] of Object.entries(fields)) form.set(key,value);
    return fetch(base+route,{method:'POST',body:form,headers:{origin:base,cookie},redirect:'manual'});
  };
  const login = async username=>{
    const html = await (await get('/login')).text();
    const result = await post('/login',formAction(html,'username'),{username,password});
    assert.equal(result.status,303);
    const cookie = result.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie);
    return {cookie,location:result.headers.get('location')};
  };
  const admin = await login('fixture-admin');
  assert.equal(admin.location,'/');
  for(const [route,title] of Object.entries({
    '/students':'นักเรียน','/appointments':'นัดทดสอบ','/courses':'คอร์สเรียน','/payments':'รับชำระเงิน',
    '/schedule':'ตารางเรียน','/expenses':'ค่าใช้จ่าย','/payroll':'จ่ายเงินเดือน','/assets':'ทรัพย์สิน',
    '/loans':'สินเชื่อ','/capital':'เงินทุน','/dashboard':'ภาพรวม','/monthly-report':'รายงานประจำเดือน',
    '/stock':'สต็อกแบบฝึกหัด','/users':'ผู้ใช้','/settings':'ตั้งค่า'
  })){
    const page=await get(route,admin.cookie),html=await page.text()
    assert.equal(page.status,200,route)
    assert.ok(/<h1[^>]*>[\s\S]*?<\/h1>/.test(html) && html.includes(title),route+' missing content')
    assert.ok(!html.includes('NEXT_HTTP_ERROR_FALLBACK;404')&&!html.includes('Application error:'),route)
  }
  console.log('Verified all authenticated school menu pages.')
  const account = await login('fixture-staff');
  assert.equal(account.location,'/settings');
  const settings = await (await get('/settings',account.cookie)).text();
  const action = formAction(settings,'address');
  const changed = await post('/settings',action,{name:'Test school',address:'',phone:''},account.cookie);
  assert.equal(changed.status,303);
  assert.equal(db.prepare('SELECT name FROM school_settings').get().name,'Test school');
  const denial = await get('/users',account.cookie);
  assert.match((denial.headers.get('location') || '') + await denial.text(),/\/access-denied/);
  await saveUser(db,staff,'fixture-staff','Fixture staff','',role,false);
  const revoked = await post('/settings',action,{name:'Old session',address:'',phone:''},account.cookie);
  assert.equal(revoked.headers.get('location'),'/login');
  assert.equal(db.prepare('SELECT name FROM school_settings').get().name,'Test school');
  console.log('Verified login, permitted landing, protected page, settings form and revoked session.');
} finally {
  if(server.exitCode===null) { const stopped = once(server,'exit'); server.kill(); await stopped; }
  db.close();
  await rm(dir,{recursive:true,force:true});
}
