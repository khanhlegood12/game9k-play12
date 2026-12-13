'use strict';
// Fictional accounts in disposable PGlite only. No network or live data.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const {normalizeProgressNickname:normalize}=require('../lib/progress-nickname');
const owner='11111111-1111-4111-8111-111111111111';
const spaces=[0x0009,0x000a,0x000b,0x000c,0x000d,0x0020,0x00a0,0x1680,...Array.from({length:11},(_,i)=>0x2000+i),0x2028,0x2029,0x202f,0x205f,0x3000,0xfeff].map(c=>String.fromCodePoint(c));
async function setup(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[owner]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);return db;
}
test('every ECMAScript whitespace-only nickname is refused by direct enable and edit RPCs',async()=>{
 const db=await setup();try{
  const challenge=(await db.query('select * from public.game9k_prepare_progress_consent($1)',[owner])).rows[0];
  for(const name of [...spaces,...spaces.map(ch=>' '+ch+' '),spaces.join('')]){
   assert.equal(normalize(name),null,JSON.stringify(name));await assert.rejects(db.query('select public.game9k_enable_progress(true,$1,$2,$3)',[name,owner,challenge.consent_version]),/Invalid nickname/,JSON.stringify(name));
  }
  assert.equal((await db.query('select count(*)::int n from public.game9k_progress_profiles')).rows[0].n,0);
  await db.query('select public.game9k_enable_progress(true,$1,$2,$3)',['Original',owner,challenge.consent_version]);
  const before=(await db.query('select nickname,nickname_revision,progress_epoch from public.game9k_progress_profiles')).rows[0];
  for(const name of [...spaces,spaces.join('')])await assert.rejects(db.query('select public.game9k_set_progress_nickname($1,$2,$3,$4)',[name,owner,before.progress_epoch,before.nickname_revision]),/Invalid nickname/,JSON.stringify(name));
  assert.deepEqual((await db.query('select nickname,nickname_revision,progress_epoch from public.game9k_progress_profiles')).rows[0],before);
  // Visible text remains supported and SQL retains non-ASCII boundary spaces,
  // matching the existing JS normalization rather than silently rewriting it.
  const name='\u00a0'+'😀'.repeat(38)+'\u00a0';assert.equal(normalize(name),name);await db.query('select public.game9k_set_progress_nickname($1,$2,$3,$4)',[name,owner,before.progress_epoch,before.nickname_revision]);assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,name);
  const fresh=(await db.query('select nickname_revision,progress_epoch from public.game9k_progress_profiles')).rows[0];assert.equal(normalize('😀'.repeat(41)),null);await assert.rejects(db.query('select public.game9k_set_progress_nickname($1,$2,$3,$4)',['😀'.repeat(41),owner,fresh.progress_epoch,fresh.nickname_revision]),/Invalid nickname/);
 }finally{await db.close()}
});
test('table invariant also rejects non-ASCII whitespace-only values for direct privileged writes',async()=>{
 const db=await setup();try{
  // Authenticated cannot bypass the definer RPC with direct updates or inserts.
  await assert.rejects(db.query('insert into public.game9k_progress_profiles(user_id,nickname) values($1,$2)',[owner,'Valid']),/permission denied/);
  await db.exec('reset role');for(const name of ['\u00a0','\u1680\u2000\u3000','\ufeff'])await assert.rejects(db.query('insert into public.game9k_progress_profiles(user_id,nickname) values($1,$2)',[owner,name]),/check constraint/);
  assert.equal((await db.query('select count(*)::int n from public.game9k_progress_profiles')).rows[0].n,0);
 }finally{await db.close()}
});
test('failed blank rename does not change the invitation shown to the other consenting participant',async()=>{
 const db=await setup(),other='22222222-2222-4222-8222-222222222222';try{
  await db.exec('reset role');await db.query('insert into auth.users values($1)',[other]);await db.exec('set role authenticated');
  const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  await db.query("select public.game9k_enable_progress(true,'Parent',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(other);await db.query("select public.game9k_enable_progress(true,'Player',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const show=()=>db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code]);const before=(await show()).rows[0];
  await as(owner);const actor=(await db.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];await assert.rejects(db.query('select public.game9k_set_progress_nickname($1,$2,$3,$4)',['\u00a0\u3000',owner,actor.progress_epoch,actor.nickname_revision]),/Invalid nickname/);
  await as(other);const after=(await show()).rows[0];assert.deepEqual(after,before);assert.equal(after.creator_nickname,'Parent');
  const accepted=(await db.query("select public.game9k_accept_family_invite($1,'parent',$2,true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),$3,(select invitation_version from public.game9k_progress_profiles)) id",[code,after.creator_nickname,after.creator_nickname_version])).rows[0].id;assert.ok(accepted);assert.deepEqual((await db.query('select * from public.game9k_family_counterpart($1)',[accepted])).rows[0],{nickname:'Parent',role:'parent'});
 }finally{await db.close()}
});
