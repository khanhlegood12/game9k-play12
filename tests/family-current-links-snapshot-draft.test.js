'use strict';
// Disposable PGlite only. This SQL is not a migration or a deployed feature.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333';
const sql=fs.readFileSync('supabase/drafts/family_current_links_snapshot.sql','utf8');
test('draft snapshot is bounded, minimally scoped to participant and bound to consent epoch',{timeout:30000},async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.exec(sql);
  await db.query('insert into auth.users values($1),($2),($3)',[a,b,c]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'A'),($2,'B'),($3,'C')",[a,b,c]);
  const epoch=(await db.query('select progress_epoch from public.game9k_progress_profiles where user_id=$1',[a])).rows[0].progress_epoch;
  await db.query('insert into public.game9k_family_links(parent_id,player_id) values($1,$2),($3,$2)',[a,b,c]);
  const as=async(id,role='authenticated')=>{await db.exec('reset role');await db.exec('set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||''])};
  const read=(id=a,e=epoch)=>db.query('select public.game9k_current_family_links_snapshot_draft($1,$2) result',[id,e]);
  await as(a);assert.deepEqual((await read()).rows[0].result,{links:[{role:'player',nickname:'B'}],truncated:false});
  await assert.rejects(read(c,epoch),/Links unavailable/);await assert.rejects(read(a,c),/Links unavailable/);await assert.rejects(read(a,null),/Links unavailable/);
  await as(c);await assert.rejects(read(),/Links unavailable/);await as(null);await assert.rejects(read(),/Links unavailable/);await as(a,'anon');await assert.rejects(read(),/permission denied/);
  // Other participant sees the correct self-declared counterpart roles, never IDs.
  await as(b);const bepoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;const shown=(await read(b,bepoch)).rows[0].result;assert.equal(shown.links.length,2);assert.deepEqual(shown.links.map(x=>x.nickname).sort(),['A','C']);assert.ok(shown.links.every(x=>x.role==='parent'&&Object.keys(x).sort().join(',')==='nickname,role'));
  // Change to a new epoch; the old epoch never sees the new profile's data.
  await db.exec('reset role');await db.query('update public.game9k_progress_profiles set progress_epoch=gen_random_uuid() where user_id=$1',[a]);await as(a);await assert.rejects(read(),/Links unavailable/);
  const fresh=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;assert.equal((await read(a,fresh)).rows[0].result.links.length,1);
  await db.exec('reset role');await db.query('delete from public.game9k_family_links where parent_id=$1',[a]);await as(a);assert.deepEqual((await read(a,fresh)).rows[0].result,{links:[],truncated:false});
 }finally{await db.close()}
});
test('draft snapshot caps output and flags omitted rows',{timeout:30000},async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.exec(sql);await db.query('insert into auth.users values($1)',[a]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'A')",[a]);
  for(let i=0;i<42;i++){const id=`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`;await db.query('insert into auth.users values($1)',[id]);await db.query('insert into public.game9k_progress_profiles(user_id,nickname) values($1,$2)',[id,`Sample${i}`]);await db.query('insert into public.game9k_family_links(parent_id,player_id) values($1,$2)',i%2?[id,a]:[a,id])}
  // The two indexed top-N scans must have the same global ordering as a full
  // sort, even when both participant sides each have more than 20 links.
  const expected=(await db.query("select p.nickname, case when l.parent_id=$1 then 'player' else 'parent' end role from public.game9k_family_links l join public.game9k_progress_profiles p on p.user_id=case when l.parent_id=$1 then l.player_id else l.parent_id end where l.parent_id=$1 or l.player_id=$1 order by l.id limit 20",[a])).rows;
  const epoch=(await db.query('select progress_epoch from public.game9k_progress_profiles where user_id=$1',[a])).rows[0].progress_epoch;await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);const output=(await db.query('select public.game9k_current_family_links_snapshot_draft($1,$2) result',[a,epoch])).rows[0].result;
  assert.equal(output.links.length,20);assert.equal(output.truncated,true);assert.deepEqual(output.links,expected);assert.doesNotMatch(JSON.stringify(output),/00000000/);
  await db.exec('reset role');await db.query('delete from public.game9k_family_links where id in (select id from public.game9k_family_links order by id offset 20)');await db.exec('set role authenticated');const exact=(await db.query('select public.game9k_current_family_links_snapshot_draft($1,$2) result',[a,epoch])).rows[0].result;assert.equal(exact.links.length,20);assert.equal(exact.truncated,false);assert.deepEqual(exact.links,expected);
 }finally{await db.close()}
});

test('after a fence a fresh snapshot observes current links, not the outcome of a particular acceptance',{timeout:30000},async()=>{
 const {readFamilyCurrentLinksDraft:readDraft}=require('../lib/family-current-links-reader-draft'),db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.exec(sql);
  await db.query('insert into auth.users values($1),($2)',[a,b]);await db.exec('set role authenticated');const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  for(const id of [a,b]){await as(id);await db.query("select public.game9k_enable_progress(true,$1,auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))",[id===a?'Recipient':'Parent'])}
  await as(b);const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(a);let profile=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];const preview=(await db.query('select * from public.game9k_preview_family_invite($1,$2,$3,$4)',[code,a,profile.progress_epoch,profile.invitation_version])).rows[0];
  const context={getContext:()=>({enabled:true,userId:a,epoch:profile.progress_epoch,revision:1}),subscribe:()=>()=>{}};
  const client={rpc:(name,p)=>({abortSignal:async()=>{assert.equal(name,'game9k_current_family_links_snapshot_draft');try{return {data:(await db.query('select public.game9k_current_family_links_snapshot_draft($1,$2) value',[p.p_expected_user_id,p.p_progress_epoch])).rows[0].value}}catch(error){return {error}}}})};
  const snapshot=()=>readDraft({client,context,signal:new AbortController().signal});assert.deepEqual((await snapshot()).links,[]);
  await db.query('select public.game9k_fence_family_invites($1,$2)',[a,profile.progress_epoch]);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Parent',true,$2,$3,$4,$5)",[code,a,profile.progress_epoch,preview.creator_nickname_version,profile.invitation_version]),/Invalid invitation/);assert.deepEqual((await snapshot()).links,[]);
  profile=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];const link=(await db.query("select public.game9k_accept_family_invite($1,'parent','Parent',true,$2,$3,$4,$5) id",[code,a,profile.progress_epoch,preview.creator_nickname_version,profile.invitation_version])).rows[0].id;
  // Simulate losing the acceptance response: fencing does not undo a commit.
  await db.query('select public.game9k_fence_family_invites($1,$2)',[a,profile.progress_epoch]);assert.deepEqual((await snapshot()).links,[{role:'parent',nickname:'Parent'}]);
  await db.query('select public.game9k_unlink_family($1,$2,$3,public.game9k_prepare_unlink_family($1,$2,$3))',[link,a,profile.progress_epoch]);assert.deepEqual((await snapshot()).links,[]);
 }finally{await db.close()}
});
