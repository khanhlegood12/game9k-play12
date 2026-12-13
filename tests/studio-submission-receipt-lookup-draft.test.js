'use strict';
// Local synthetic PGlite only. No real users, network or production writes.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',request='aaaaaaaa-aaaa-4aaa-8aaa-000000000001',request2='aaaaaaaa-aaaa-4aaa-8aaa-000000000002';
test('receipt lookup is owner-scoped, bounded, and never returns private descriptions or URLs',async()=>{
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;");
  for(const file of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  for(const file of ['studio_submission_details.sql','studio_submission_details_once.sql','studio_submission_receipt_lookup.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+file,'utf8'));
  await db.query('insert into auth.users values($1),($2)',[owner,other]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio'),($2,'Other')",[owner,other]);
  await db.exec('set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]),lookup=id=>db.query('select public.game9k_recent_submission_receipts_draft($1) receipt',[id]);
  await as(owner);assert.deepEqual((await lookup(owner)).rows[0].receipt,{items:[],has_more:false});await assert.rejects(lookup(other),/unavailable/);
  const submit=async(user,req,studio,title)=>db.query('select public.game9k_submit_game_details_once_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',[user,req,studio,title,'https://example.invalid/private','https://example.invalid/image','Private English','vi','Private local',null,'Words']);
  const id=(await submit(owner,request,'Studio','Game one')).rows[0].id;await as(other);await submit(other,request2,'Other','Other game');
  const otherView=(await lookup(other)).rows[0].receipt;assert.equal(otherView.items.length,1);assert.equal(otherView.items[0].title,'Other game');await assert.rejects(lookup(owner),/unavailable/);
  await as(owner);const view=(await lookup(owner)).rows[0].receipt;assert.equal(view.items.length,1);assert.equal(view.items[0].request_id,request);assert.equal(view.items[0].submission_id,id);assert.equal(view.items[0].state,'recorded');assert.equal(view.items[0].title,'Game one');assert.equal(view.has_more,false);
  assert.doesNotMatch(JSON.stringify(view),/Private|example\.invalid|Words|Other game/);
  await db.exec('reset role');await db.query("update public.game9k_submission_detail_requests_draft set payload='\"corrupt\"'::jsonb where owner_id=$1 and request_id=$2",[owner,request]);await db.exec('set role authenticated');await as(owner);
  const corrupted=(await lookup(owner)).rows[0].receipt.items[0];assert.equal(corrupted.state,'unavailable');assert.equal(corrupted.title,null);
  await db.exec('reset role');await db.query('delete from public.game9k_submissions where id=$1',[id]);await db.exec('set role authenticated');await as(owner);
  const deleted=(await lookup(owner)).rows[0].receipt.items[0];assert.equal(deleted.state,'deleted');assert.equal(deleted.submission_id,null);assert.equal(deleted.title,null);await assert.rejects(submit(owner,request,'Studio','Game one'),/no longer available/);
  await db.exec('reset role');await db.query("insert into public.game9k_submission_detail_requests_draft(owner_id,request_id,payload,created_at) select $1,md5('test-'||g)::uuid,null,now()+g*interval '1 second' from generate_series(1,21) g",[owner]);await db.exec('set role authenticated');await as(owner);
  const bounded=(await lookup(owner)).rows[0].receipt;assert.equal(bounded.items.length,20);assert.equal(bounded.has_more,true);assert.ok(bounded.items.every(x=>x.state==='deleted'&&x.title===null));
  await db.exec('reset role; set role anon');await assert.rejects(lookup(owner),/permission denied/);
 }finally{await db.close()}
});
