'use strict';
// Disposable PGlite only. Neither SQL draft is applied to a live Supabase DB.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',event='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
test('experimental tombstone scrubs content, hides it, and rejects replay until account deletion',{timeout:30000},async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await db.exec(fs.readFileSync('supabase/drafts/account_notification_tombstones.sql','utf8'));await db.query('insert into auth.users values($1)',[owner]);
  const create='select public.game9k_create_notification($1,$2,$3,$4) id',args=[owner,event,'Private title','Private body'];
  await db.exec('set role service_role');const id=(await db.query(create,args)).rows[0].id;assert.equal((await db.query(create,args)).rows[0].id,id);
  await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  await assert.rejects(db.query('select public.game9k_scrub_notification($1,$2)',[owner,event]),/permission denied/);
  assert.equal((await db.query('select * from public.game9k_list_notifications($1)',[owner])).rows.length,1);
  await db.exec('reset role;set role service_role');assert.equal((await db.query('select public.game9k_scrub_notification($1,$2) result',[owner,event])).rows[0].result,true);await assert.rejects(db.query(create,args),/Notification event conflict/);
  const unseen='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';assert.equal((await db.query('select public.game9k_scrub_notification($1,$2) result',[owner,unseen])).rows[0].result,true);await assert.rejects(db.query(create,[owner,unseen,'Later','Message']),/Notification event conflict/);
  await db.exec('reset role');const stored=(await db.query('select title,body,read_at,deleted_at from public.game9k_notifications where id=$1',[id])).rows[0];assert.equal(stored.title,'[deleted]');assert.equal(stored.body,'');assert.equal(stored.read_at,null);assert.ok(stored.deleted_at);
  await db.exec('set role authenticated');assert.equal((await db.query('select * from public.game9k_list_notifications($1)',[owner])).rows.length,0);assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[id,owner])).rows[0].result,false);
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[owner]);assert.equal((await db.query('select count(*)::int n from public.game9k_notifications')).rows[0].n,0);
 }finally{await db.close()}
});
