'use strict';
// Isolated database fixtures only; no real accounts or production data.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {runFamilyRetentionPass}=require('../lib/family-retention-pass');
test('service-only quota cleanup is bounded, transactional and preserves live windows and consent tokens',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
  for(const id of ids)await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query("insert into public.game9k_progress_consent_versions(user_id,invite_window_started_at,invite_window_count) values ($1,clock_timestamp()-interval '3 hours',10),($2,clock_timestamp()-interval '2 hours',4),($3,clock_timestamp()-interval '30 minutes',10)",ids);
  const before=(await db.query('select user_id,consent_version from public.game9k_progress_consent_versions order by user_id')).rows;
  for(const role of ['anon','authenticated']){await db.exec(`set role ${role}`);await assert.rejects(db.query('select public.game9k_clear_expired_invite_quotas_batch(1)'),/permission denied/);await db.exec('reset role')}
  await db.exec('set role service_role');for(const value of [0,1001,null])await assert.rejects(db.query('select public.game9k_clear_expired_invite_quotas_batch($1)',[value]),/Invalid purge request/);
  const purge=async n=>(await db.query('select public.game9k_clear_expired_invite_quotas_batch($1) n',[n])).rows[0].n;
  const backlog=async()=>(await db.query('select public.game9k_retention_backlog() v')).rows[0].v;
  assert.equal((await backlog()).invite_quotas_at_least,2);
  await db.exec('begin');assert.equal(await purge(1),1);await db.exec('rollback');assert.equal((await backlog()).invite_quotas_at_least,2);
  const client={rpc:(name,args)=>({abortSignal:async()=>{assert.equal(name,'game9k_clear_expired_invite_quotas_batch');return {data:await purge(args.p_limit)}}})};
  assert.deepEqual(await runFamilyRetentionPass({client,kind:'invite_quotas',signal:new AbortController().signal,batchSize:1,maxBatches:3}),{status:'zero',batches:3,removed:2});
  assert.equal((await backlog()).invite_quotas_at_least,0);
  await db.exec('reset role');
  const after=(await db.query('select user_id,consent_version,invite_window_count,invite_window_started_at from public.game9k_progress_consent_versions order by user_id')).rows;
  assert.deepEqual(after.map(({user_id,consent_version})=>({user_id,consent_version})),before);
  assert.equal(after[0].invite_window_count,0);assert.equal(after[0].invite_window_started_at,null);
  assert.equal(after[1].invite_window_count,0);assert.equal(after[2].invite_window_count,10);assert.ok(after[2].invite_window_started_at);
 }finally{await db.close()}
});
