'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const user='11111111-1111-4111-8111-111111111111';
test('only service can observe capped anonymous backlog counts; reading makes no changes',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[user]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname,participation_points) values($1,'Sample',19)",[user]);
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) select $1,'g'||i,(clock_timestamp() at time zone 'UTC')::date-91 from generate_series(1,1002) i",[user]);
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,'cutoff',(clock_timestamp() at time zone 'UTC')::date-90)",[user]);
  await db.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at) select $1,'player','hash'||i,clock_timestamp()-interval '1 day' from generate_series(1,1001) i",[user]);
  await db.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at) values($1,'player','future',clock_timestamp()+interval '1 hour')",[user]);
  for(const role of ['anon','authenticated']){await db.exec(`set role ${role}`);await assert.rejects(db.query('select public.game9k_retention_backlog()'),/permission denied/);await db.exec('reset role')}
  await db.exec('set role service_role');const read=async()=>(await db.query('select public.game9k_retention_backlog() v')).rows[0].v;
  const first=await read();assert.match(first.cutoff_at,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);assert.equal(first.history_before,new Date(Date.parse(first.cutoff_at.slice(0,10)+'T00:00:00Z')-90*86400000).toISOString().slice(0,10));
  assert.deepEqual({...first,cutoff_at:undefined,history_before:undefined},{cutoff_at:undefined,history_before:undefined,history_at_least:1000,history_capped:true,invitations_at_least:1000,invitations_capped:true,unlink_challenges_at_least:0,unlink_challenges_capped:false,invite_quotas_at_least:0,invite_quotas_capped:false});
  assert.equal((await db.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,2) v")).rows[0].v,2);
  assert.equal((await db.query('select public.game9k_purge_expired_family_invites_batch(1) v')).rows[0].v,1);
  const exact=await read();assert.equal(exact.history_at_least,1000);assert.equal(exact.history_capped,false);assert.equal(exact.invitations_at_least,1000);assert.equal(exact.invitations_capped,false);
  assert.equal((await db.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,998) v")).rows[0].v,998);
  assert.equal((await db.query('select public.game9k_purge_expired_family_invites_batch(999) v')).rows[0].v,999);
  const second=await read();assert.deepEqual({...second,cutoff_at:undefined,history_before:undefined},{cutoff_at:undefined,history_before:undefined,history_at_least:2,history_capped:false,invitations_at_least:1,invitations_capped:false,unlink_challenges_at_least:0,unlink_challenges_capped:false,invite_quotas_at_least:0,invite_quotas_capped:false});
  const {createClient}=require('@supabase/supabase-js');const {readFamilyRetentionBacklog}=require('../lib/family-retention-backlog');
  const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{assert.equal(String(url),'https://project.invalid/rest/v1/rpc/game9k_retention_backlog');assert.deepEqual(JSON.parse(opts.body),{});return Response.json(await read())}}});
  const result=await readFamilyRetentionBacklog({client,signal:new AbortController().signal});assert.equal(result.status,'observed');assert.equal(result.historyBefore,second.history_before);assert.equal(result.historyAtLeast,2);assert.equal(result.invitationsAtLeast,1);assert.equal(result.unlinkChallengesAtLeast,0);
  await db.exec('reset role');assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,19);assert.equal((await db.query('select count(*)::int n from public.game9k_play_starts')).rows[0].n,3);assert.equal((await db.query('select count(*)::int n from public.game9k_family_invites')).rows[0].n,2);
 }finally{await db.close()}
});
