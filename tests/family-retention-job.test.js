'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {runFamilyRetentionJob}=require('../lib/family-retention-job');
const sig=()=>new AbortController().signal;
const backlog={cutoff_at:'2025-03-01T00:30:00.123456Z',history_before:'2024-12-01',history_at_least:0,history_capped:false,invitations_at_least:0,invitations_capped:false,unlink_challenges_at_least:0,unlink_challenges_capped:false,invite_quotas_at_least:0,invite_quotas_capped:false};
const names=['game9k_purge_old_play_starts_batch','game9k_purge_expired_family_invites_batch','game9k_purge_expired_unlink_challenges_batch','game9k_clear_expired_invite_quotas_batch','game9k_retention_backlog'];
function clientFor(responses,calls){return {rpc:(name,args)=>({abortSignal:async()=>{calls.push({name,args});return responses.shift()}})}}
test('bounded sequential job observes backlog but never claims cleanup complete',async()=>{
 const calls=[],client=clientFor([{data:1},{data:0},{data:0},{data:0},{data:0},{data:backlog}],calls);
 const result=await runFamilyRetentionJob({client,signal:sig(),batchSize:2,maxBatches:2,now:()=>new Date('2025-03-01T00:30:00Z')});
 assert.equal(result.status,'observed');assert.equal(result.passes.history.removed,1);assert.equal(result.backlog.historyAtLeast,0);
 assert.deepEqual(calls.map(x=>x.name),[names[0],names[0],...names.slice(1)]);assert.deepEqual(calls[0].args,{p_before:'2024-12-01',p_limit:2});
 assert.deepEqual(calls[4].args,{p_limit:2});assert.deepEqual(calls[5].args,{});
});
test('unknown writes stop all further work without retry, even after prior successes',async()=>{
 const calls=[],client=clientFor([{data:0},{error:{message:'secret'}}],calls);
 const result=await runFamilyRetentionJob({client,signal:sig()});
 assert.equal(result.status,'unknown');assert.deepEqual(Object.keys(result.passes),['history','invitations']);assert.deepEqual(calls.map(x=>x.name),names.slice(0,2));
 assert.equal(JSON.stringify(result).includes('secret'),false);
});
test('backlog failure does not turn completed batches into a completion claim',async()=>{
 const calls=[],client=clientFor([{data:0},{data:0},{data:0},{data:0},{error:{message:'sensitive'}}],calls);
 const result=await runFamilyRetentionJob({client,signal:sig()});assert.equal(result.status,'unavailable');assert.equal(calls.length,5);assert.equal(result.passes.history.status,'zero');assert.equal('backlog' in result,false);
});
test('pre-abort and invalid inputs dispatch nothing; timeouts stop following categories',async()=>{
 const calls=[],client=clientFor([],calls),ctrl=new AbortController();ctrl.abort();
 assert.deepEqual(await runFamilyRetentionJob({client,signal:ctrl.signal}),{status:'stopped',passes:{}});assert.equal(calls.length,0);
 for(const patch of [{batchSize:1001},{maxBatches:0},{signal:null},{timeoutMs:49},{now:'bad'}])await assert.rejects(runFamilyRetentionJob({client,signal:sig(),...patch}),/Retention unavailable/);
 let n=0;const hanging={rpc:()=>({abortSignal:()=>{n++;return new Promise(()=>{})}})};
 assert.equal((await runFamilyRetentionJob({client:hanging,signal:sig(),timeoutMs:50})).status,'unknown');assert.equal(n,1);
});

test('isolated service-only SQL and mocked Supabase transport run the complete four-kind pass',async()=>{
 const fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite'),{createClient}=require('@supabase/supabase-js');
 const db=new PGlite(),calls=[];
 const u='11111111-1111-4111-8111-111111111111',v='22222222-2222-4222-8222-222222222222';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values($1),($2)',[u,v]);
  await db.query("insert into public.game9k_progress_consent_versions(user_id,invite_window_started_at,invite_window_count) values($1,clock_timestamp()-interval '2 hours',10)",[u]);
  await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'A'),($2,'B')",[u,v]);
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,'g',(clock_timestamp() at time zone 'UTC')::date-100)",[u]);
  await db.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at) values($1,'player','expired',clock_timestamp()-interval '1 hour')",[u]);
  const link=(await db.query('insert into public.game9k_family_links(parent_id,player_id) values($1,$2) returning id,parent_id,player_id',[u,v])).rows[0];
  await db.query("insert into public.game9k_family_unlink_challenges(link_id,actor_id,parent_invitation_version,player_invitation_version,expires_at) select $1,$2,p.invitation_version,c.invitation_version,clock_timestamp()-interval '1 hour' from public.game9k_progress_profiles p,public.game9k_progress_profiles c where p.user_id=$2 and c.user_id=$3",[link.id,u,v]);
  await db.exec('set role service_role');
  const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{
   const path=new URL(url).pathname, name=path.split('/').pop(),args=JSON.parse(opts.body);calls.push(name);assert.ok(names.includes(name));
   let row;
   if(name===names[0])row=(await db.query('select public.game9k_purge_old_play_starts_batch($1,$2) n',[args.p_before,args.p_limit])).rows[0].n;
   else if(name===names[1])row=(await db.query('select public.game9k_purge_expired_family_invites_batch($1) n',[args.p_limit])).rows[0].n;
   else if(name===names[2])row=(await db.query('select public.game9k_purge_expired_unlink_challenges_batch($1) n',[args.p_limit])).rows[0].n;
   else if(name===names[3])row=(await db.query('select public.game9k_clear_expired_invite_quotas_batch($1) n',[args.p_limit])).rows[0].n;
   else row=(await db.query('select public.game9k_retention_backlog() n')).rows[0].n;
   return Response.json(row);
  }}});
  const result=await runFamilyRetentionJob({client,signal:sig(),batchSize:2,maxBatches:2});
  assert.equal(result.status,'observed');for(const k of ['history','invitations','unlink_challenges','invite_quotas'])assert.equal(result.passes[k].removed,1);
  assert.deepEqual(calls,[names[0],names[0],names[1],names[1],names[2],names[2],names[3],names[3],names[4]]);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,1);
  assert.equal((await db.query('select invite_window_count from public.game9k_progress_consent_versions where user_id=$1',[u])).rows[0].invite_window_count,0);
 }finally{await db.close()}
});
