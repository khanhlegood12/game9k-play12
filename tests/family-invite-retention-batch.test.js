'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const creator='11111111-1111-4111-8111-111111111111',recipient='22222222-2222-4222-8222-222222222222';
test('invite expiry purge is service-only, bounded, transactional and retains unexpired codes',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[creator,recipient]);
  await db.query("insert into public.game9k_progress_consent_versions(user_id) values($1),($2)",[creator,recipient]);
  await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'Creator'),($2,'Recipient')",[creator,recipient]);
  await db.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at,used_at) select $1,'player','hash'||i,clock_timestamp() + (i||' hour')::interval,case when i=1 then clock_timestamp() else null end from generate_series(-4,1) i",[creator]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[creator]);
  await assert.rejects(db.query('select public.game9k_purge_expired_family_invites_batch(1)'),/permission denied/);
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  // Reinsert expired fixtures because creating an invite also cleans the creator's old records.
  await db.exec('reset role');await db.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at) select $1,'player','hash'||i,clock_timestamp()+(i||' hour')::interval from generate_series(-4,0) i",[creator]);
  await db.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at,used_at) values($1,'player','used-unexpired',clock_timestamp()+interval '1 hour',clock_timestamp())",[creator]);
  await db.exec('set role anon');await assert.rejects(db.query('select public.game9k_purge_expired_family_invites_batch(1)'),/permission denied/);
  await db.exec('reset role;set role service_role');for(const limit of [0,1001,null])await assert.rejects(db.query('select public.game9k_purge_expired_family_invites_batch($1)',[limit]),/Invalid purge request/);
  const purge=async limit=>(await db.query('select public.game9k_purge_expired_family_invites_batch($1) n',[limit])).rows[0].n;
  // The zero-hour test fixture expires by the time the purge runs.
  await db.exec('begin');assert.equal(await purge(2),2);await db.exec('rollback');
  assert.equal(await purge(2),2);assert.equal(await purge(2),2);assert.equal(await purge(2),1);assert.equal(await purge(2),0);
  await db.exec('reset role');const rows=(await db.query('select code_hash,used_at from public.game9k_family_invites')).rows;assert.equal(rows.length,2);assert.ok(rows.some(r=>r.code_hash==='used-unexpired'&&r.used_at));
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[recipient]);
  const preview=(await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];assert.equal(preview.creator_role,'player');
  const accepted=await db.query("select public.game9k_accept_family_invite($1,'player','Creator',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),$2,(select invitation_version from public.game9k_progress_profiles)) id",[code,preview.creator_nickname_version]);assert.ok(accepted.rows[0].id);
 }finally{await db.close()}
});
