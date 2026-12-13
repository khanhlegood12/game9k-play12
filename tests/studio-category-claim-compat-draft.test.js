'use strict';
// Fictional PGlite fixture only, no network and no production writes.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const claim='select (public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)).*';
test('compatible claim preserves legacy rows and fences reviewed rows',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const f of ['studio_submission_details.sql','studio_category_review_once.sql','studio_category_claim_compat.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[owner,admin,other]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await db.exec('set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  const id=(await db.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','vi','Local',null,'Words') id",[owner])).rows[0].id;
  const legacy=(await db.query("insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,\"desc\",categoria) values($1,'Studio','Legacy','https://example.invalid/old','https://example.invalid/image','Description','puzzle') returning id",[owner])).rows[0].id;
  let revision=(await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision;
  await assert.rejects(db.query(claim,[admin,id,revision]),/Not authorized/);await as(admin);await assert.rejects(db.query(claim,[other,id,revision]),/Not authorized/);await assert.rejects(db.query(claim,[admin,id,revision]),/Category review stale/);await assert.rejects(db.query(claim,[admin,legacy,revision]),/Category review stale/);
  revision=(await db.query("select public.game9k_review_category_once_draft($1,'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',$2,$3,'arcade',null) revision",[admin,id,revision])).rows[0].revision;
  await assert.rejects(db.query(claim,[admin,id,'44444444-4444-4444-8444-444444444444']),/Category review stale/);assert.equal((await db.query('select status from public.game9k_submissions where id=$1',[id])).rows[0].status,'pending');
  assert.equal((await db.query(claim,[admin,id,revision])).rows[0].status,'pr_creating');assert.equal((await db.query(claim,[admin,id,revision])).rows[0].categoria,'arcade');
  await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[id]),/Revision-fenced claim required/);
  const legacyClaim=await db.query('select (public.game9k_claim_submission_pr($1)).*',[legacy]);assert.equal(legacyClaim.rows[0].status,'pr_creating');assert.equal((await db.query('select (public.game9k_claim_submission_pr($1)).*',[legacy])).rows[0].id,legacy);

  const pr='https://github.com/khanhlegood2/giochi-playcombo/pull/999';await db.query('select public.game9k_finish_submission_pr($1,$2)',[legacy,pr]);const recovered=(await db.query('select (public.game9k_claim_submission_pr($1)).*',[legacy])).rows[0];assert.equal(recovered.status,'pr_open');assert.equal(recovered.pr_url,pr);

  await db.query("select public.game9k_sync_submission_pr($1,$2,'pr_closed',null)",[legacy,pr]);await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[legacy]),/Submission not available for PR/);
  await db.query("select public.game9k_sync_submission_pr($1,$2,'pr_open',null)",[legacy,pr]);assert.equal((await db.query('select (public.game9k_claim_submission_pr($1)).*',[legacy])).rows[0].status,'pr_open');

  await db.exec('reset role');await assert.rejects(db.query("insert into public.game9k_submission_details_draft(submission_id,language) values($1,'en')",[legacy]),/Submission unavailable for details/);await db.exec('set role authenticated');await as(admin);

  await db.query("select public.game9k_sync_submission_pr($1,$2,'pr_merged',null)",[legacy,pr]);await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[legacy]),/Submission not available for PR/);
  await db.query('select public.game9k_finish_submission_pr($1,$2)',[id,pr]);assert.equal((await db.query(claim,[admin,id,revision])).rows[0].status,'pr_open');await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[id]),/Revision-fenced claim required/);


  await db.exec('begin isolation level repeatable read');await assert.rejects(db.query(claim,[admin,id,revision]),/Unsupported transaction isolation/);await db.exec('rollback');
 }finally{await db.close()}
});
