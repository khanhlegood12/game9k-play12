'use strict';
// Isolated PGlite, fictional users and submissions only; never a live project.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const {classifyReviewObservationDraft:classify}=require('../lib/studio-review-reconciliation-draft');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const key=n=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const call='select public.game9k_review_category_once_draft($1,$2,$3,$4,$5,$6) revision';
test('a review receipt preserves an exact historical outcome, not authority for a new claim',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const f of ['studio_submission_details.sql','studio_category_review_once.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[owner,admin,other]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await db.exec('set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  const id=(await db.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','vi','Local',null,'Word games') id",[owner])).rows[0].id;
  const original=(await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision;
  const first=[admin,key(1),id,original,'word-games','Word games'];await assert.rejects(db.query(call,first),/Not authorized/);await as(admin);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,original,'word-games','Word games',admin]),/permission denied/);
  const invalid=[...first];invalid[4]='puzzle';await assert.rejects(db.query(call,invalid),/Invalid proposed category/);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_category_review_requests_draft')).rows[0].n,0);await db.exec('set role authenticated');await as(admin);
  const result=(await db.query(call,first)).rows[0].revision;assert.notEqual(result,original);assert.equal((await db.query(call,first)).rows[0].revision,result);
  // Historical receipt replay is a read, but a new reservation cannot be
  // created under a mismatched collation/normalizer environment.
  await db.exec('reset role');const frozen=(await db.query('select * from public.game9k_category_collation_snapshot_draft')).rows[0];await db.exec("update public.game9k_category_collation_snapshot_draft set icu_version='fictional-drift'");await db.exec('set role authenticated');await as(admin);
  assert.equal((await db.query(call,first)).rows[0].revision,result);await assert.rejects(db.query(call,[admin,key(88),id,result,'changed-key','Changed words']),/Category collation unavailable/);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_category_review_requests_draft')).rows[0].n,1);assert.equal((await db.query('select category_key from public.game9k_category_reservations_draft where submission_id=$1',[id])).rows[0].category_key,'word-games');await db.query('update public.game9k_category_collation_snapshot_draft set icu_version=$1,server_version=$2',[frozen.icu_version,frozen.server_version]);await db.exec('set role authenticated');await as(admin);

  const decision={submissionId:id,requestId:key(1),oldRevision:original,key:'word-games',newName:'Word games'};
  const observe=async receipt=>classify({decision,receipt,submission:(await db.query('select id,status,categoria from public.game9k_submissions where id=$1',[id])).rows[0],details:(await db.query('select submission_id,review_revision,category_reviewed,reviewed_category_name from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0]});
  assert.equal(await observe(result),'current');
  for(const [i,value] of [[2,owner],[3,key(9)],[4,'arcade'],[5,'Other']]){const changed=[...first];changed[i]=value;await assert.rejects(db.query(call,changed),/Request key conflict/)}
  await assert.rejects(db.query('select * from public.game9k_category_review_requests_draft'),/permission denied/);
  await db.exec('reset role');await db.query('insert into public.game9k_admins values($1)',[other]);await db.exec('set role authenticated');await as(other);
  const second=[other,key(1),id,result,'arcade',null],updated=(await db.query(call,second)).rows[0].revision;assert.notEqual(result,updated);await as(admin);
  // A replay after an intervening decision returns the old receipt; callers
  // must not confuse it with the current decision or use it to authorize PRs.
  assert.equal((await db.query(call,first)).rows[0].revision,result);assert.equal((await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision,updated);assert.equal(await observe(result),'superseded');
  const history=(await db.query('select category_key from public.game9k_category_review_history_draft where submission_id=$1 order by id',[id])).rows;assert.deepEqual(history.map(x=>x.category_key),['word-games','arcade']);
  await assert.rejects(db.query(call,[admin,key(3),id,result,'puzzle',null]),/Category review stale/);
  await db.query('select public.game9k_claim_submission_pr($1)',[id]);await as(other);assert.equal((await db.query(call,second)).rows[0].revision,updated);await as(admin);await assert.rejects(db.query(call,[admin,key(3),id,updated,'puzzle',null]),/Submission unavailable/);
  await db.exec('begin isolation level repeatable read');await assert.rejects(db.query(call,first),/Unsupported transaction isolation/);await db.exec('rollback');
  await db.exec('reset role');await db.query('delete from public.game9k_admins where user_id=$1',[admin]);await db.exec('set role authenticated');await as(admin);await assert.rejects(db.query(call,first),/Not authorized/);
  await db.exec('reset role');await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query('delete from public.game9k_submissions where id=$1',[id]);
  const receipts=(await db.query('select submission_id,payload,result_revision from public.game9k_category_review_requests_draft where admin_id in ($1,$2)',[admin,other])).rows;assert.equal(receipts.length,2);for(const r of receipts)assert.deepEqual(r,{submission_id:null,payload:null,result_revision:null});
  await db.exec('set role authenticated');await as(admin);await assert.rejects(db.query(call,first),/Decision no longer available/);
 }finally{await db.close()}
});
