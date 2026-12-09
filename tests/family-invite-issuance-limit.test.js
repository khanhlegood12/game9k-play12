// Isolated database only: no production accounts, invitations or data.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');
const user='11111111-1111-4111-8111-111111111111';

test('issuance quota survives cancellation and opt-out; expires and cascades on deletion',async()=>{
 const db=new PGlite();
 try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;");
  for(const file of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1)',[user]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const enable=()=>db.query("select public.game9k_enable_progress(true,'Player',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const issue=()=>db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))");
  const cancel=()=>db.query('select public.game9k_cancel_family_invites(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))');
  await enable();
  for(let i=0;i<10;i++){await issue();await cancel();}
  await assert.rejects(issue(),/Invitation issuance limit/);
  await db.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');
  await enable();await assert.rejects(issue(),/Invitation issuance limit/);
  await assert.rejects(db.query('select * from public.game9k_progress_consent_versions'));
  await db.exec('reset role');
  let row=(await db.query('select invite_window_count, invite_window_started_at from public.game9k_progress_consent_versions where user_id=$1',[user])).rows[0];
  assert.equal(row.invite_window_count,10);assert.ok(row.invite_window_started_at);
  await db.query("update public.game9k_progress_consent_versions set invite_window_started_at=clock_timestamp()-interval '61 minutes' where user_id=$1",[user]);
  await db.exec('set role authenticated');await issue();
  await db.exec('reset role');row=(await db.query('select invite_window_count from public.game9k_progress_consent_versions where user_id=$1',[user])).rows[0];assert.equal(row.invite_window_count,1);
  await db.query('delete from auth.users where id=$1',[user]);assert.equal((await db.query('select * from public.game9k_progress_consent_versions')).rows.length,0);
 } finally {await db.close();}
});
