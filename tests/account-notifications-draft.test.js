'use strict';
// Disposable in-memory DB only. The SQL draft is never applied to a live project.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',first='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',second='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
test('notification draft isolates recipients and marks only own records read',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));
  await db.query('insert into auth.users values ($1),($2)',[a,b]);
  await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title,body) values ($1,$1,$2,$3,$4),($5,$5,$6,$7,$8)',[first,a,'A notice','Private A',second,b,'B notice','Private B']);
  await db.exec('set role anon');await assert.rejects(db.query('select * from public.game9k_notifications'),/permission denied/);await assert.rejects(db.query('select public.game9k_mark_notification_read($1,$2)',[first,a]),/permission denied/);
  await db.exec('reset role; set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(a);
  let rows=(await db.query('select id,title,body,created_at,read_at from public.game9k_notifications')).rows;assert.deepEqual(rows.map(x=>x.id),[first]);assert.equal(rows[0].read_at,null);
  await assert.rejects(db.query('select recipient_id from public.game9k_notifications'),/permission denied/);
  await assert.rejects(db.query('insert into public.game9k_notifications(recipient_id,title) values($1,$2)',[a,'Forged']),/permission denied/);
  await assert.rejects(db.query('update public.game9k_notifications set read_at=now()'),/permission denied/);
  assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[second,a])).rows[0].result,false);
  assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[null,a])).rows[0].result,false);
  assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[first,a])).rows[0].result,true);
  const read=(await db.query('select read_at from public.game9k_notifications where id=$1',[first])).rows[0].read_at;
  assert.ok(read);assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[first,a])).rows[0].result,true);
  assert.equal(String((await db.query('select read_at from public.game9k_notifications where id=$1',[first])).rows[0].read_at),String(read));
  await assert.rejects(db.query('select public.game9k_mark_notification_read($1,$2)',[first,b]),/Not authorized/);
  await assert.rejects(db.query('select public.game9k_mark_notification_read($1,$2)',[first,null]),/Not authorized/);
  await as(b);rows=(await db.query('select id,body,read_at from public.game9k_notifications')).rows;assert.deepEqual(rows.map(x=>x.id),[second]);assert.equal(rows[0].read_at,null);
  assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[first,b])).rows[0].result,false);
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[a]);assert.equal((await db.query('select count(*)::int n from public.game9k_notifications')).rows[0].n,1);
 }finally{await db.close()}
});

test('draft notification list is owner-scoped, bounded and keyset-paginated',{timeout:30000},async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await db.query('insert into auth.users values ($1),($2)',[a,b]);
  for(let i=0;i<10;i++){const id=`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`;await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title,created_at,read_at) values ($1,$1,$2,$3,$4,$5)',[id,a,`Notice ${i}`,'2026-01-01T00:00:00Z',i===9?'2026-01-02T00:00:00Z':null]);}
  await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title) values($1,$1,$2,$3)',[second,b,'Other owner']);
  await db.exec('set role anon');await assert.rejects(db.query('select * from public.game9k_list_notifications($1)',[a]),/permission denied/);await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);
  let firstPage=(await db.query('select * from public.game9k_list_notifications($1)',[a])).rows;assert.equal(firstPage.length,8);assert.equal(firstPage[0].title,'Notice 9');assert.equal(firstPage[7].title,'Notice 2');
  const last=firstPage.at(-1),next=(await db.query('select * from public.game9k_list_notifications($1,$2,$3,$4,$5)',[a,false,last.created_at,last.id,8])).rows;assert.deepEqual(next.map(r=>r.title),['Notice 1','Notice 0']);assert.equal(new Set([...firstPage,...next].map(r=>r.id)).size,10);
  const unread=(await db.query('select * from public.game9k_list_notifications($1,$2,$3,$4,$5)',[a,true,null,null,8])).rows;assert.equal(unread.length,8);assert.equal(unread[0].title,'Notice 8');assert.ok(unread.every(r=>r.read_at===null));
  for(const values of [[false,null,null,9],[false,null,null,0],[null,null,null,8],[false,'2026-01-01T00:00:00Z',null,8],[false,null,first,8]])await assert.rejects(db.query('select * from public.game9k_list_notifications($1,$2,$3,$4,$5)',[a,...values]),/Invalid notification query/);
  await assert.rejects(db.query('select * from public.game9k_list_notifications($1)',[b]),/Not authorized/);
  await assert.rejects(db.query('select * from public.game9k_list_notifications($1)',[null]),/Not authorized/);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[b]);assert.deepEqual((await db.query('select * from public.game9k_list_notifications($1)',[b])).rows.map(r=>r.title),['Other owner']);
 }finally{await db.close()}
});

test('draft producer is service-only and replays the same event without changing content',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await db.query('insert into auth.users values ($1),($2)',[a,b]);
  const sql='select public.game9k_create_notification($1,$2,$3,$4) id',args=[a,first,'Update','Details'];
  await db.exec('set role authenticated');await assert.rejects(db.query(sql,args),/permission denied/);await db.exec('reset role; set role anon');await assert.rejects(db.query(sql,args),/permission denied/);await db.exec('reset role; set role service_role');
  for(const bad of [[null,first,'a','b'],[a,null,'a','b'],[a,first,'   ','b'],[a,first,'a',null],[a,first,'a','x'.repeat(2001)]])await assert.rejects(db.query(sql,bad),/Invalid notification/);
  const id=(await db.query(sql,args)).rows[0].id;assert.equal((await db.query(sql,args)).rows[0].id,id);
  await assert.rejects(db.query(sql,[a,first,'Changed','Details']),/Notification event conflict/);await assert.rejects(db.query(sql,[a,first,'Update','Changed']),/Notification event conflict/);
  const other=(await db.query(sql,[b,first,'Update','Details'])).rows[0].id;assert.notEqual(other,id);
  await db.exec('reset role');const rows=(await db.query('select recipient_id,title,body from public.game9k_notifications order by recipient_id')).rows;assert.deepEqual(rows.map(r=>[r.recipient_id,r.title,r.body]),[[a,'Update','Details'],[b,'Update','Details']]);
 }finally{await db.close()}
});

test('draft deletion removes dedupe key; account deletion rejects late producer retry',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));
  await db.query('insert into auth.users values ($1)',[a]);
  const sql='select public.game9k_create_notification($1,$2,$3,$4) id',args=[a,first,'Notice','Body'];
  await db.exec('set role service_role');const original=(await db.query(sql,args)).rows[0].id;await db.exec('reset role');
  await db.query('delete from public.game9k_notifications where id=$1',[original]);
  // A deleted notification has no tombstone: a delayed retry recreates it.
  await db.exec('set role service_role');const recreated=(await db.query(sql,args)).rows[0].id;assert.notEqual(recreated,original);await db.exec('reset role');
  await db.query('delete from auth.users where id=$1',[a]);assert.equal((await db.query('select count(*)::int n from public.game9k_notifications')).rows[0].n,0);
  await db.exec('set role service_role');await assert.rejects(db.query(sql,args),/foreign key constraint/);
 }finally{await db.close()}
});
