// Optional integration test: set FAMILY_TEST_PG_BIN to a local PostgreSQL bin
// directory. A fresh temporary, socket-only cluster is created and destroyed;
// never supply an existing database or a remote connection string.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Client } = require('pg');

const bin = process.env.FAMILY_TEST_PG_BIN;
const parent='11111111-1111-4111-8111-111111111111';
const player='22222222-2222-4222-8222-222222222222';
const other='33333333-3333-4333-8333-333333333333';

test('family operations serialize across actual PostgreSQL sessions', { skip: !bin, timeout: 120000 }, async () => {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'family-pg-'));
 const data=path.join(root,'data'), socket=path.join(root,'socket');
 fs.mkdirSync(socket);
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 let started=false; const clients=[];
 try {
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);
  // No TCP listener. The private temporary socket directory limits access.
  run('pg_ctl',['-D',data,'-l',path.join(root,'postgres.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`, '-w','start']);
  started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432}); await c.connect(); clients.push(c); return c;};
  const admin=await connect(), a=await connect(), b=await connect(), c=await connect();
  await admin.query(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await admin.query(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await admin.query('insert into auth.users(id) values ($1),($2),($3)',[parent,player,other]);
  for(let i=0;i<12;i++) await admin.query('insert into public.game9k_progress_catalog(game_id) values($1)',[`game${i}`]);
  const as=async(c,id)=>{await c.query('set role authenticated'); await c.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
  for(const id of [parent,player,other]) { await as(a,id); await a.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))"); }
  // Run the draft nickname restrictions on real PostgreSQL as well as PGlite.
  await as(b,player);let unicodeProfile=(await b.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  for(const point of [0x61c,0x200e,0x200f,0x2028,0x2029,0x202a,0x202b,0x202c,0x202d,0x202e,0x2066,0x2067,0x2068,0x2069])
   await assert.rejects(b.query('select public.game9k_set_progress_nickname($1,auth.uid(),$2,$3)',['A'+String.fromCodePoint(point)+'B',unicodeProfile.progress_epoch,unicodeProfile.nickname_revision]),/Invalid nickname/);
  await b.query('select public.game9k_set_progress_nickname($1,auth.uid(),$2,$3)',['علي',unicodeProfile.progress_epoch,unicodeProfile.nickname_revision]);
  unicodeProfile=(await b.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  await b.query("select public.game9k_set_progress_nickname('Sample',auth.uid(),$1,$2)",[unicodeProfile.progress_epoch,unicodeProfile.nickname_revision]);
  await as(a,parent); await as(b,player);
  const invite=async(c,role)=> (await c.query('select public.game9k_create_family_invite($1,true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code',[role])).rows[0].code;
  const accept=(c,code,role)=>c.query("select public.game9k_accept_family_invite($1,$2,'Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,role]);
  // Observe a real server-side lock wait, not a timing guess.
  const blocked=async(c)=>{
   const pid=(await admin.query('select pid from pg_stat_activity where application_name=$1',[c._familyName])).rows[0]?.pid;
   assert.ok(pid);
   const until=Date.now()+5000;
   while(Date.now()<until) {
    if ((await admin.query('select cardinality(pg_blocking_pids($1)) n',[pid])).rows[0].n>0) return;
    await new Promise(resolve=>setTimeout(resolve,10));
   }
   throw new Error('Expected session to wait on a lock');
  };
  for(const [client,name] of [[a,'family-test-a'],[b,'family-test-b'],[c,'family-test-c']]) {client._familyName=name; await client.query(`set application_name='${name}'`);}

  // Reconciliation wins over an older create; no bearer code is issued.
  let invSnapshot=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await as(c,parent);await a.query('begin');assert.equal((await a.query('select public.game9k_fence_family_invites(auth.uid(),$1) n',[invSnapshot.progress_epoch])).rows[0].n,0);
  let invPending=c.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,$2)",[invSnapshot.progress_epoch,invSnapshot.invitation_version]);invPending.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(invPending,/Invitations changed/);

  // When create commits first, the fence waits and observes one pending code.
  invSnapshot=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,$2)",[invSnapshot.progress_epoch,invSnapshot.invitation_version]);
  invPending=c.query('select public.game9k_fence_family_invites(auth.uid(),$1) n',[invSnapshot.progress_epoch]);await blocked(c);
  await a.query('commit');assert.equal((await invPending).rows[0].n,1);

  // When reconciliation wins first, an earlier cancel cannot delete the code.
  invSnapshot=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');assert.equal((await a.query('select public.game9k_fence_family_invites(auth.uid(),$1) n',[invSnapshot.progress_epoch])).rows[0].n,1);
  invPending=c.query('select public.game9k_cancel_family_invites(auth.uid(),$1,$2)',[invSnapshot.progress_epoch,invSnapshot.invitation_version]);invPending.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(invPending,/Invitations changed/);

  // When cancellation commits first, reconciliation observes no pending codes.
  invSnapshot=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query('select public.game9k_cancel_family_invites(auth.uid(),$1,$2)',[invSnapshot.progress_epoch,invSnapshot.invitation_version]);
  invPending=c.query('select public.game9k_fence_family_invites(auth.uid(),$1) n',[invSnapshot.progress_epoch]);await blocked(c);
  await a.query('commit');assert.equal((await invPending).rows[0].n,0);

  // Cancellation first fences a delayed create, even when no invite exists.
  let state=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query('select public.game9k_cancel_family_invites(auth.uid(),$1,$2)',[state.progress_epoch,state.invitation_version]);
  await as(c,parent);let late=c.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,$2)",[state.progress_epoch,state.invitation_version]);late.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(late,/Invitations changed/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_invites where creator_id=$1',[parent])).rows[0].n,0);

  // Create first rotates the version; an older cancel must report a conflict.
  state=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,$2)",[state.progress_epoch,state.invitation_version]);
  late=c.query('select public.game9k_cancel_family_invites(auth.uid(),$1,$2)',[state.progress_epoch,state.invitation_version]);late.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(late,/Invitations changed/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_invites where creator_id=$1 and used_at is null',[parent])).rows[0].n,1);
  await a.query('select public.game9k_cancel_family_invites(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))');

  // Cancel wins against an acceptance that started earlier but waits for the creator.
  let code=await invite(a,'parent');
  await a.query('begin'); await a.query('select public.game9k_cancel_family_invites(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))');
  let pending=accept(b,code,'parent'); pending.catch(()=>{}); await blocked(b);
  await a.query('commit'); await assert.rejects(pending,/Invalid invitation/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);

  // Competing edits based on one revision: the first commit wins; the other
  // must not silently overwrite it or rotate preview versions.
  await as(c,parent);let nickSnapshot=(await a.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query("select public.game9k_set_progress_nickname('First',auth.uid(),$1,$2)",[nickSnapshot.progress_epoch,nickSnapshot.nickname_revision]);
  let nicknamePending=c.query("select public.game9k_set_progress_nickname('Second',auth.uid(),$1,$2)",[nickSnapshot.progress_epoch,nickSnapshot.nickname_revision]);nicknamePending.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(nicknamePending,/Progress not enabled or changed/);
  assert.equal((await a.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'First');
  nickSnapshot=(await a.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  await c.query('begin');await c.query("select public.game9k_set_progress_nickname('Second',auth.uid(),$1,$2)",[nickSnapshot.progress_epoch,nickSnapshot.nickname_revision]);
  nicknamePending=a.query("select public.game9k_set_progress_nickname('First',auth.uid(),$1,$2)",[nickSnapshot.progress_epoch,nickSnapshot.nickname_revision]);nicknamePending.catch(()=>{});await blocked(a);
  await c.query('commit');await assert.rejects(nicknamePending,/Progress not enabled or changed/);
  assert.equal((await a.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Second');
  // A fence waits for a committed edit and observes it; in the reverse
  // ordering it invalidates an edit based on the older revision.
  nickSnapshot=(await a.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query("select public.game9k_set_progress_nickname('Fence observed',auth.uid(),$1,$2)",[nickSnapshot.progress_epoch,nickSnapshot.nickname_revision]);
  let fencePending=c.query('select * from public.game9k_fence_progress_nickname(auth.uid(),$1)',[nickSnapshot.progress_epoch]);await blocked(c);
  await a.query('commit');const observedNick=(await fencePending).rows[0];assert.equal(observedNick.nickname,'Fence observed');assert.notEqual(observedNick.nickname_revision,nickSnapshot.nickname_revision);
  await a.query('begin');const fenced=(await a.query('select * from public.game9k_fence_progress_nickname(auth.uid(),$1)',[nickSnapshot.progress_epoch])).rows[0];
  nicknamePending=c.query("select public.game9k_set_progress_nickname('Too late',auth.uid(),$1,$2)",[nickSnapshot.progress_epoch,observedNick.nickname_revision]);nicknamePending.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(nicknamePending,/Progress not enabled or changed/);assert.notEqual(fenced.nickname_revision,observedNick.nickname_revision);
  await a.query("select public.game9k_set_progress_nickname('Sample',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");

  // A nickname change committed while acceptance waits invalidates the preview.
  code=await invite(a,'parent');
  await a.query('begin'); await a.query("select public.game9k_set_progress_nickname('Changed',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  pending=accept(b,code,'parent'); pending.catch(()=>{}); await blocked(b);
  await a.query('commit'); await assert.rejects(pending,/Invalid invitation/);
  await a.query("select public.game9k_set_progress_nickname('Sample',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  await a.query('select public.game9k_cancel_family_invites(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))');

  // The creator changes their nickname and changes it back while acceptance waits.
  code=await invite(a,'parent');
  const oldPreview=(await b.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];
  await a.query('begin');
  await a.query("select public.game9k_set_progress_nickname('Changed',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  await a.query("select public.game9k_set_progress_nickname('Sample',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  pending=b.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),$2,(select invitation_version from public.game9k_progress_profiles))",[code,oldPreview.creator_nickname_version]);pending.catch(()=>{});await blocked(b);
  await a.query('commit');await assert.rejects(pending,/Invalid invitation/);
  assert.notEqual((await b.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0].creator_nickname_version,oldPreview.creator_nickname_version);
  await a.query('select public.game9k_cancel_family_invites(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))');

  // Expiry is rechecked after the lock wait, rather than at transaction start.
  code=await invite(a,'parent');
  await a.query('begin'); await a.query('reset role'); await a.query('select 1 from public.game9k_progress_profiles where user_id=$1 for update',[parent]); await a.query('set role authenticated');
  pending=accept(b,code,'parent'); pending.catch(()=>{}); await blocked(b);
  await admin.query("update public.game9k_family_invites set expires_at=clock_timestamp() - interval '1 second' where code_hash=encode(sha256(convert_to($1,'UTF8')),'hex')",[code]);
  await a.query('commit'); await assert.rejects(pending,/Invalid invitation/);

  // Recipient fence invalidates a confirmation captured before it, without
  // consuming the creator's code. Conversely, a fence waits for acceptance.
  code=await invite(a,'parent');await as(c,player);
  const capturedPreview=(await b.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];
  let recipient=(await b.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await b.query('begin');await b.query('select public.game9k_fence_family_invites(auth.uid(),$1)',[recipient.progress_epoch]);
  pending=c.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),$2,$3,$4)",[code,recipient.progress_epoch,capturedPreview.creator_nickname_version,recipient.invitation_version]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Invalid invitation/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);
  recipient=(await b.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await b.query('begin');const accepted=(await b.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),$2,$3,$4) id",[code,recipient.progress_epoch,capturedPreview.creator_nickname_version,recipient.invitation_version])).rows[0].id;
  pending=c.query('select public.game9k_fence_family_invites(auth.uid(),$1)',[recipient.progress_epoch]);await blocked(c);
  await b.query('commit');await pending;
  assert.equal((await c.query('select count(*)::int n from public.game9k_family_links where id=$1',[accepted])).rows[0].n,1);
  await b.query('select public.game9k_unlink_family($1,auth.uid(),$2,public.game9k_prepare_unlink_family($1,auth.uid(),$2))',[accepted,recipient.progress_epoch]);

  // Acceptance wins: a second recipient of the same secret must fail.
  code=await invite(a,'parent');
  await b.query('begin'); const link=(await accept(b,code,'parent')).rows[0].id;
  await as(a,other); pending=accept(a,code,'parent'); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Invalid invitation/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,1);

  // An invitation committed after unlink preparation causes a conflict, even
  // if unlink began and waited for that creator's profile lock.
  await as(a,parent);const childEpochUnlink=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const unlinkToken=(await b.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[link,childEpochUnlink])).rows[0].token;
  const parentState=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await a.query('begin');await a.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,$2)",[parentState.progress_epoch,parentState.invitation_version]);
  pending=b.query('select public.game9k_unlink_family($1,auth.uid(),$2,$3)',[link,childEpochUnlink,unlinkToken]);pending.catch(()=>{});await blocked(b);
  await a.query('commit');await assert.rejects(pending,/Link changed or confirmation expired/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,1);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_invites where creator_id=$1 and used_at is null and expires_at>clock_timestamp()',[parent])).rows[0].n,1);

  // Unlink invalidates other pending invitations before an acceptance can proceed.
  await as(a,parent); code=await invite(a,'parent');
  const parentBefore=(await a.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  const playerBefore=(await b.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await as(c,parent);
  await b.query('begin'); await b.query('select public.game9k_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),public.game9k_prepare_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles)))',[link]);
  late=c.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,$2)",[parentBefore.progress_epoch,parentBefore.invitation_version]);late.catch(()=>{});await blocked(c);
  await as(a,other); pending=accept(a,code,'parent'); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Invalid invitation/);await assert.rejects(late,/Invitations changed/);
  await assert.rejects(b.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,$2)",[playerBefore.progress_epoch,playerBefore.invitation_version]),/Invitations changed/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);

  // Advance the provisional quota window between independent scenarios; these
  // fixtures intentionally issue more invitations than a single hour permits.
  await admin.query("update public.game9k_progress_consent_versions set invite_window_started_at=clock_timestamp()-interval '2 hours' where user_id=$1",[parent]);
  await c.query('reset role; set role service_role');
  await admin.query('begin');await admin.query('select 1 from public.game9k_progress_consent_versions where user_id=$1 for update',[parent]);
  assert.equal((await c.query('select public.game9k_clear_expired_invite_quotas_batch(1) n')).rows[0].n,0); // locked is not completion
  await admin.query('commit');
  assert.equal((await c.query('select public.game9k_clear_expired_invite_quotas_batch(1) n')).rows[0].n,1);

  // An in-flight acceptance waits for opt-out and then fails.
  await as(a,parent); code=await invite(a,'parent'); await as(c,player);
  await b.query('begin'); await b.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');
  pending=accept(c,code,'parent'); pending.catch(()=>{}); await blocked(c);
  await b.query('commit'); await assert.rejects(pending,/Invalid invitation/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);

  // A queued invitation creation must not survive an opt-out and re-enable.
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const inviteEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await b.query('begin');
  await b.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[inviteEpoch]);
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await as(a,player);pending=a.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles))",[inviteEpoch]);pending.catch(()=>{});await blocked(a);
  await b.query('commit');await assert.rejects(pending,/Progress not enabled or changed/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_invites where creator_id=$1 and used_at is null',[player])).rows[0].n,0);

  // Acceptance queued with a previously confirmed recipient epoch also fails.
  await as(a,parent);code=await invite(a,'parent');await as(c,player);
  const acceptingEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await b.query('begin');await b.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[acceptingEpoch]);
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  pending=c.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code,acceptingEpoch]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Invalid invitation/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links')).rows[0].n,0);

  // A start that holds the profile lock first commits before opt-out. The
  // waiting opt-out then removes both its history and the aggregate profile.
  await as(a,player);const offSnapshot=(await a.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('begin');assert.equal((await b.query("select public.game9k_record_play_start('game0',$1,auth.uid()) ok",[offSnapshot.progress_epoch])).rows[0].ok,true);
  pending=a.query('select public.game9k_disable_progress(auth.uid(),$1,$2) removed',[offSnapshot.progress_epoch,offSnapshot.consent_version]);await blocked(a);
  await b.query('commit');assert.equal((await pending).rows[0].removed,true);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_play_starts where user_id=$1',[player])).rows[0].n,0);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_progress_profiles where user_id=$1',[player])).rows[0].n,0);
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");

  // Concurrent starts are serialized, including the tenth-event daily limit.
  for(let i=0;i<9;i++) await b.query('select public.game9k_record_play_start($1,(select progress_epoch from public.game9k_progress_profiles),auth.uid())',[`game${i}`]);
  await as(a,player); await b.query('begin');
  assert.equal((await b.query("select public.game9k_record_play_start('game9',(select progress_epoch from public.game9k_progress_profiles),auth.uid()) ok")).rows[0].ok,true);
  pending=a.query("select public.game9k_record_play_start('game10',(select progress_epoch from public.game9k_progress_profiles),auth.uid()) ok"); await blocked(a);
  await b.query('commit'); assert.equal((await pending).rows[0].ok,false);
  assert.equal((await admin.query('select participation_points::int n from public.game9k_progress_profiles where user_id=$1',[player])).rows[0].n,10);

  // A queued start from the previous opt-in cannot record after opt-out/re-enable.
  const oldEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await b.query('begin'); await b.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  pending=a.query("select public.game9k_record_play_start('game11',$1,auth.uid())",[oldEpoch]); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Progress not enabled or changed/);
  const newEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  assert.notEqual(newEpoch,oldEpoch);
  assert.equal((await b.query("select public.game9k_record_play_start('game11',$1,auth.uid()) ok",[newEpoch])).rows[0].ok,true);

  // A delayed opt-out cannot delete a newer opt-in after the lock is released.
  await b.query('begin');
  await b.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[newEpoch]);
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  pending=a.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[newEpoch]); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Progress changed|Progress unavailable/);
  assert.notEqual((await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch,newEpoch);

  // A previously confirmed enable waiting behind a newer opt-out cannot revive it.
  const confirmed=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('begin');
  await b.query('select public.game9k_disable_progress(auth.uid(),$1,$2)',[confirmed.progress_epoch,confirmed.consent_version]);
  pending=a.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[confirmed.consent_version]); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Consent changed/);
  assert.equal((await b.query('select * from public.game9k_progress_profiles')).rows.length,0);
  const fresh=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  assert.equal(fresh.progress_epoch,null);assert.notEqual(fresh.consent_version,confirmed.consent_version);
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[fresh.consent_version]);

  // If enable wins first, an opt-out based on an older off snapshot fails
  // rather than pretending success; a fresh, explicit retry can disable it.
  let view=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('select public.game9k_disable_progress(auth.uid(),$1,$2)',[view.progress_epoch,view.consent_version]);
  view=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('begin'); await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[view.consent_version]);
  pending=a.query('select public.game9k_disable_progress(auth.uid(),null,$1)',[view.consent_version]); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Consent changed/);
  let freshView=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  assert.ok(freshView.progress_epoch);
  assert.equal((await b.query('select public.game9k_disable_progress(auth.uid(),$1,$2) ok',[freshView.progress_epoch,freshView.consent_version])).rows[0].ok,true);
  freshView=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[freshView.consent_version]);

  // A fence waits for an earlier in-flight enable, then observes its commit.
  let fenceView=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('select public.game9k_disable_progress(auth.uid(),$1,$2)',[fenceView.progress_epoch,fenceView.consent_version]);
  fenceView=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('begin'); await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[fenceView.consent_version]);
  pending=a.query('select * from public.game9k_fence_progress_consent(auth.uid())'); await blocked(a);
  await b.query('commit'); const observed=(await pending).rows[0]; assert.ok(observed.progress_epoch);
  assert.notEqual(observed.consent_version,fenceView.consent_version);

  // A fence that wins first invalidates a delayed old enable.
  await b.query('select public.game9k_disable_progress(auth.uid(),$1,$2)',[observed.progress_epoch,observed.consent_version]);
  fenceView=(await b.query('select * from public.game9k_prepare_progress_consent(auth.uid())')).rows[0];
  await b.query('begin');const fence=(await b.query('select * from public.game9k_fence_progress_consent(auth.uid())')).rows[0];
  pending=a.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[fenceView.consent_version]); pending.catch(()=>{}); await blocked(a);
  await b.query('commit');await assert.rejects(pending,/Consent changed/);assert.equal(fence.progress_epoch,null);
  await b.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),$1)",[fence.consent_version]);

  // Dismissal holds the player's lock; a racing suggestion cannot recreate it.
  await as(a,parent); code=await invite(a,'parent');
  const newLink=(await accept(b,code,'parent')).rows[0].id;
  // A suggestion fence winning first invalidates a queued old recommendation,
  // including another game's confirmation captured under the same link version.
  await as(c,parent);
  const recEpoch=(await a.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  let recVersion=(await a.query('select suggestion_version from public.game9k_family_links where id=$1',[newLink])).rows[0].suggestion_version;
  await a.query('begin');assert.equal((await a.query('select public.game9k_fence_family_suggestions($1,auth.uid(),$2) ok',[newLink,recEpoch])).rows[0].ok,true);
  pending=c.query("select public.game9k_recommend_game($1,'game2','gentle',auth.uid(),$2,$3)",[newLink,recEpoch,recVersion]);pending.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(pending,/Suggestion unavailable/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations')).rows[0].n,0);
  // If recommendation commits first, the fence waits and preserves it, but
  // its boolean cannot tell whether this or another request created it.
  recVersion=(await a.query('select suggestion_version from public.game9k_family_links where id=$1',[newLink])).rows[0].suggestion_version;
  await a.query('begin');await a.query("select public.game9k_recommend_game($1,'game2','gentle',auth.uid(),$2,$3)",[newLink,recEpoch,recVersion]);
  pending=c.query('select public.game9k_fence_family_suggestions($1,auth.uid(),$2) ok',[newLink,recEpoch]);await blocked(c);
  await a.query('commit');assert.equal((await pending).rows[0].ok,true);
  const recToRemove=(await a.query("select id from public.game9k_family_recommendations where game_id='game2'")).rows[0].id;
  await assert.rejects(a.query("select public.game9k_recommend_game($1,'game3','direct',auth.uid(),$2,$3)",[newLink,recEpoch,recVersion]),/Suggestion unavailable/);
  // Fence first invalidates a queued removal using an older parent token.
  const oldRemoval=(await a.query('select removal_version from public.game9k_progress_profiles')).rows[0].removal_version;
  await a.query('begin');assert.equal((await a.query('select public.game9k_fence_remove_recommendation($1,auth.uid(),$2) v',[recToRemove,recEpoch])).rows[0].v,true);
  pending=c.query('select public.game9k_remove_recommendation($1,auth.uid(),$2,$3)',[recToRemove,recEpoch,oldRemoval]);pending.catch(()=>{});await blocked(c);
  await a.query('commit');await assert.rejects(pending,/Recommendation unavailable/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations where id=$1',[recToRemove])).rows[0].n,1);
  // If removal commits first the fence waits and sees the recommendation absent.
  const freshRemoval=(await a.query('select removal_version from public.game9k_progress_profiles')).rows[0].removal_version;
  await a.query('begin');await a.query('select public.game9k_remove_recommendation($1,auth.uid(),$2,$3)',[recToRemove,recEpoch,freshRemoval]);
  pending=c.query('select public.game9k_fence_remove_recommendation($1,auth.uid(),$2) v',[recToRemove,recEpoch]);await blocked(c);
  await a.query('commit');assert.equal((await pending).rows[0].v,false);
  await a.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]);
  let rec=(await b.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  // A player dismissal in another transaction can be uncommitted while the
  // parent's fence observes the previous MVCC snapshot. It is not a guarantee.
  await a.query("select public.game9k_recommend_game($1,'game3','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]);
  const racingRec=(await b.query("select id from public.game9k_family_recommendations where game_id='game3'")).rows[0].id;
  await b.query('begin');await b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[racingRec]);
  assert.equal((await a.query('select public.game9k_fence_remove_recommendation($1,auth.uid(),$2) v',[racingRec,recEpoch])).rows[0].v,true);
  await b.query('commit');assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations where id=$1',[racingRec])).rows[0].n,0);
  await b.query("select public.game9k_restore_suppressed_game('game3',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suppression_version from public.game9k_family_suppressed_games where game_id='game3'))");
  // Fence first invalidates a delayed dismissal, without modifying the suggestion.
  await as(c,player);
  const dismissState=(await b.query('select progress_epoch,dismiss_version from public.game9k_progress_profiles')).rows[0];
  await b.query('begin');assert.equal((await b.query('select public.game9k_fence_dismiss_recommendation($1,auth.uid(),$2) v',[rec,dismissState.progress_epoch])).rows[0].v,true);
  pending=c.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,$3)',[rec,dismissState.progress_epoch,dismissState.dismiss_version]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Recommendation unavailable/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations where id=$1',[rec])).rows[0].n,1);
  // A committed dismissal wins first: the fence waits and sees no suggestion.
  const freshDismiss=(await b.query('select dismiss_version from public.game9k_progress_profiles')).rows[0].dismiss_version;
  await b.query('begin');await b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,$3)',[rec,dismissState.progress_epoch,freshDismiss]);
  pending=c.query('select public.game9k_fence_dismiss_recommendation($1,auth.uid(),$2) v',[rec,dismissState.progress_epoch]);await blocked(c);
  await b.query('commit');assert.equal((await pending).rows[0].v,false);
  await b.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),$1,(select suppression_version from public.game9k_family_suppressed_games where game_id='game1'))",[dismissState.progress_epoch]);
  await a.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]);
  rec=(await b.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  // Parent's previously captured request is queued while the player dismisses
  // and restores in one transaction: the game is no longer suppressed at commit.
  const captured=(await a.query('select suggestion_version from public.game9k_family_links where id=$1',[newLink])).rows[0].suggestion_version;
  const parentEpoch=(await a.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await b.query('begin');await b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[rec]);
  await b.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suppression_version from public.game9k_family_suppressed_games where game_id='game1'))");
  pending=a.query("select public.game9k_recommend_game($1,'game1','direct',auth.uid(),$2,$3)",[newLink,parentEpoch,captured]);pending.catch(()=>{});await blocked(a);
  await b.query('commit');await assert.rejects(pending,/Suggestion unavailable/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_suppressed_games')).rows[0].n,0);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations')).rows[0].n,0);
  await a.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),$2,(select suggestion_version from public.game9k_family_links where id=$1))",[newLink,parentEpoch]);
  rec=(await b.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  await b.query('begin'); await b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[rec]);
  pending=a.query("select public.game9k_recommend_game($1,'game1','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]); pending.catch(()=>{}); await blocked(a);
  await b.query('commit'); await assert.rejects(pending,/Suggestion unavailable/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations')).rows[0].n,0);

  // If suggestion wins the lock first, dismissal subsequently removes it too.
  await b.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suppression_version from public.game9k_family_suppressed_games where game_id='game1'))");
  await a.query('begin'); await a.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]);
  const newRec=(await a.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  pending=b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[newRec]); pending.catch(()=>{}); await blocked(b);
  await a.query('commit'); await pending;
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_recommendations')).rows[0].n,0);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_suppressed_games')).rows[0].n,1);

  // A player's fence that wins first prevents a delayed restore of that game.
  await as(c,player);
  const restoreEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  let restoreVersion=(await b.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game1'")).rows[0].suppression_version;
  await b.query('begin');assert.equal((await b.query("select public.game9k_fence_suppressed_game('game1',auth.uid(),$1) suppressed",[restoreEpoch])).rows[0].suppressed,true);
  pending=c.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),$1,$2)",[restoreEpoch,restoreVersion]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Game unavailable/);
  restoreVersion=(await b.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game1'")).rows[0].suppression_version;
  // Conversely, fence waits for restore and sees the suppression was removed.
  await b.query('begin');await b.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),$1,$2)",[restoreEpoch,restoreVersion]);
  pending=c.query("select public.game9k_fence_suppressed_game('game1',auth.uid(),$1) suppressed",[restoreEpoch]);await blocked(c);
  await b.query('commit');assert.equal((await pending).rows[0].suppressed,false);
  // Recreate suppression for subsequent stale-confirmation tests.
  await a.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]);
  const rerec=(await b.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  await b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,(select dismiss_version from public.game9k_progress_profiles))',[rerec,restoreEpoch]);

  // A restore confirmed before a later dismissal cannot undo that dismissal.
  const suppression=(await b.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game1'")).rows[0].suppression_version;
  const playerEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await b.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),$1,$2)",[playerEpoch,suppression]);
  await a.query("select public.game9k_recommend_game($1,'game1','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[newLink]);
  const lastRec=(await b.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  await as(c,player);await b.query('begin');await b.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,(select dismiss_version from public.game9k_progress_profiles))',[lastRec,playerEpoch]);
  pending=c.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),$1,$2)",[playerEpoch,suppression]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Game unavailable/);
  assert.notEqual((await b.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game1'")).rows[0].suppression_version,suppression);

  // A pause that commits first invalidates a previously captured enable.
  await b.query("select public.game9k_record_play_start('game2',$1,auth.uid())",[playerEpoch]);
  assert.equal((await a.query('select count(*)::int n from public.game9k_play_starts')).rows[0].n,0);
  let shareVersion=(await b.query('select activity_sharing_version from public.game9k_family_links where id=$1',[newLink])).rows[0].activity_sharing_version;
  await b.query('begin');await b.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,false)',[newLink,playerEpoch,shareVersion]);
  // A SELECT started before the pause commits can still observe the old MVCC
  // snapshot. This illustrates why already-delivered data cannot be recalled.
  const oldRead=(await a.query('select public.game9k_read_family_activity($1,auth.uid(),$2,$3) data',[newLink,parentEpoch,shareVersion])).rows[0].data;
  assert.equal(oldRead.starts.length,1);
  pending=c.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,true)',[newLink,playerEpoch,shareVersion]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Sharing changed/);
  await assert.rejects(a.query('select public.game9k_read_family_activity($1,auth.uid(),$2,$3)',[newLink,parentEpoch,shareVersion]),/Activity unavailable/);
  assert.equal((await a.query('select count(*)::int n from public.game9k_play_starts')).rows[0].n,0);
  await assert.rejects(a.query('select public.game9k_family_score($1)',[newLink]),/Link unavailable/);

  // Reconciliation wins first: the old change cannot undo the observed pause.
  shareVersion=(await b.query('select activity_sharing_version from public.game9k_family_links where id=$1',[newLink])).rows[0].activity_sharing_version;
  await b.query('begin');assert.equal((await b.query('select public.game9k_fence_family_activity_sharing($1,auth.uid(),$2) enabled',[newLink,playerEpoch])).rows[0].enabled,false);
  pending=c.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,true)',[newLink,playerEpoch,shareVersion]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Sharing changed/);

  // An enable that wins first is observed by a waiting fence; a stale pause
  // must conflict rather than falsely reporting success.
  shareVersion=(await b.query('select activity_sharing_version from public.game9k_family_links where id=$1',[newLink])).rows[0].activity_sharing_version;
  await b.query('begin');await b.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,true)',[newLink,playerEpoch,shareVersion]);
  pending=c.query('select public.game9k_fence_family_activity_sharing($1,auth.uid(),$2) enabled',[newLink,playerEpoch]);await blocked(c);
  await b.query('commit');assert.equal((await pending).rows[0].enabled,true);
  await assert.rejects(b.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,false)',[newLink,playerEpoch,shareVersion]),/Sharing changed/);
  assert.equal((await a.query('select count(*)::int n from public.game9k_play_starts')).rows[0].n,0);

  // A successful fence invalidates an unlink queued under the old challenge.
  const unlinkEpoch=(await b.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  let unlinkChallenge=(await b.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[newLink,unlinkEpoch])).rows[0].token;
  await b.query('begin');assert.equal((await b.query('select public.game9k_fence_unlink_family($1,auth.uid(),$2) linked',[newLink,unlinkEpoch])).rows[0].linked,true);
  pending=c.query('select public.game9k_unlink_family($1,auth.uid(),$2,$3)',[newLink,unlinkEpoch,unlinkChallenge]);pending.catch(()=>{});await blocked(c);
  await b.query('commit');await assert.rejects(pending,/Link changed or confirmation expired/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links where id=$1',[newLink])).rows[0].n,1);

  // If unlink commits first, a waiting fence observes the link unavailable.
  unlinkChallenge=(await b.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[newLink,unlinkEpoch])).rows[0].token;
  await b.query('begin');await b.query('select public.game9k_unlink_family($1,auth.uid(),$2,$3)',[newLink,unlinkEpoch,unlinkChallenge]);
  pending=c.query('select public.game9k_fence_unlink_family($1,auth.uid(),$2) linked',[newLink,unlinkEpoch]);await blocked(c);
  await b.query('commit');assert.equal((await pending).rows[0].linked,false);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links where id=$1',[newLink])).rows[0].n,0);


  // Locked retention rows are skipped, not treated as proof that no work exists.
  await admin.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,'purgeA',(clock_timestamp() at time zone 'UTC')::date-101),($1,'purgeB',(clock_timestamp() at time zone 'UTC')::date-100),($1,'purgeCutoff',(clock_timestamp() at time zone 'UTC')::date-90)",[player]);
  const scoreBefore=(await admin.query('select participation_points from public.game9k_progress_profiles where user_id=$1',[player])).rows[0].participation_points;
  await admin.query('begin');await admin.query("select 1 from public.game9k_play_starts where user_id=$1 and game_id='purgeA' for update",[player]);
  await b.query('reset role;set role service_role');
  assert.equal((await b.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,1) n")).rows[0].n,1);
  assert.equal((await b.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,1) n")).rows[0].n,0);
  // The aggregate read sees a committed row despite its lock.
  assert.equal((await b.query('select public.game9k_retention_backlog() v')).rows[0].v.history_at_least,1);
  await admin.query('commit');
  assert.equal((await b.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,1) n")).rows[0].n,1);
  assert.equal((await admin.query("select count(*)::int n from public.game9k_play_starts where user_id=$1 and game_id='purgeCutoff'",[player])).rows[0].n,1);
  assert.equal((await admin.query('select participation_points from public.game9k_progress_profiles where user_id=$1',[player])).rows[0].participation_points,scoreBefore);

  // Expired invitation batches skip locks; zero while locked is not a clean backlog.
  await admin.query("delete from public.game9k_family_invites where expires_at <= clock_timestamp()");
  await admin.query("insert into public.game9k_family_invites(creator_id,creator_role,code_hash,expires_at) values($1,'parent','retention-a',clock_timestamp()-interval '2 hours'),($1,'parent','retention-b',clock_timestamp()-interval '1 hour'),($1,'parent','retention-live',clock_timestamp()+interval '1 hour')",[parent]);
  await admin.query('begin');await admin.query("select 1 from public.game9k_family_invites where code_hash='retention-a' for update");
  assert.equal((await b.query('select public.game9k_purge_expired_family_invites_batch(1) n')).rows[0].n,1);
  assert.equal((await b.query('select public.game9k_purge_expired_family_invites_batch(1) n')).rows[0].n,0);
  assert.equal((await b.query('select public.game9k_retention_backlog() v')).rows[0].v.invitations_at_least,1);
  await admin.query('commit');assert.equal((await b.query('select public.game9k_purge_expired_family_invites_batch(1) n')).rows[0].n,1);
  assert.equal((await admin.query("select count(*)::int n from public.game9k_family_invites where code_hash='retention-live'")).rows[0].n,1);


  // The cutoff clock can advance while REPEATABLE READ retains an older MVCC
  // snapshot: a timestamp is not a freshness certificate for the rows seen.
  await admin.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,'mvcc-retention',(clock_timestamp() at time zone 'UTC')::date-100)",[player]);
  await c.query('reset role;set role service_role;begin isolation level repeatable read');
  const snap=(await c.query('select public.game9k_retention_backlog() v')).rows[0].v;
  assert.equal(snap.history_at_least,1);
  assert.equal((await b.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,100) n")).rows[0].n,1);
  const stale=(await c.query('select public.game9k_retention_backlog() v')).rows[0].v;
  assert.equal(stale.history_at_least,1);assert.ok(stale.cutoff_at>=snap.cutoff_at);
  await c.query('commit');assert.equal((await c.query('select public.game9k_retention_backlog() v')).rows[0].v.history_at_least,0);

  // New expired data may commit after a zero observation.
  await admin.query('begin');await admin.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,'later-retention',(clock_timestamp() at time zone 'UTC')::date-100)",[player]);
  assert.equal((await c.query('select public.game9k_retention_backlog() v')).rows[0].v.history_at_least,0);
  await admin.query('commit');assert.equal((await c.query('select public.game9k_retention_backlog() v')).rows[0].v.history_at_least,1);

  // SKIP LOCKED does not skip table locks. An explicit database-side timeout
  // cancels the blocked statement, unlike the JavaScript wait timeout.
  await admin.query('begin;lock table public.game9k_play_starts in access exclusive mode');
  await b.query("set statement_timeout='200ms'");
  const waiting=b.query("select public.game9k_purge_old_play_starts_batch((clock_timestamp() at time zone 'UTC')::date-90,1)");waiting.catch(()=>{});await blocked(b);
  await assert.rejects(waiting,e=>e.code==='57014');await b.query('reset statement_timeout');await admin.query('commit');
  assert.equal((await c.query('select public.game9k_retention_backlog() v')).rows[0].v.history_at_least,1);


  // A renewal already holding the expired row must be skipped; after commit
  // its renewed expiry prevents the next pass from deleting the new token.
  const retentionLink=(await admin.query('insert into public.game9k_family_links(parent_id,player_id) values($1,$2) returning id',[parent,player])).rows[0].id;
  await admin.query("insert into public.game9k_family_unlink_challenges(link_id,actor_id,parent_invitation_version,player_invitation_version,expires_at) values($1,$2,gen_random_uuid(),gen_random_uuid(),clock_timestamp()-interval '1 hour')",[retentionLink,parent]);
  await admin.query('begin');await admin.query("update public.game9k_family_unlink_challenges set expires_at=clock_timestamp()+interval '10 minutes' where link_id=$1 and actor_id=$2",[retentionLink,parent]);
  assert.equal((await b.query('select public.game9k_purge_expired_unlink_challenges_batch(1) n')).rows[0].n,0);
  assert.equal((await b.query('select public.game9k_retention_backlog() v')).rows[0].v.unlink_challenges_at_least,1);
  await admin.query('commit');assert.equal((await b.query('select public.game9k_purge_expired_unlink_challenges_batch(1) n')).rows[0].n,0);
  assert.equal((await b.query('select public.game9k_retention_backlog() v')).rows[0].v.unlink_challenges_at_least,0);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_unlink_challenges where link_id=$1',[retentionLink])).rows[0].n,1);

  // Conversely, a purge holding the row makes a real preparation wait; once
  // committed the upsert creates a fresh usable token, not a deleted one.
  await admin.query("update public.game9k_family_unlink_challenges set expires_at=clock_timestamp()-interval '1 hour' where link_id=$1",[retentionLink]);
  await b.query('begin');assert.equal((await b.query('select public.game9k_purge_expired_unlink_challenges_batch(1) n')).rows[0].n,1);
  assert.equal((await c.query('select public.game9k_retention_backlog() v')).rows[0].v.unlink_challenges_at_least,1);
  await a.query('reset role');await as(a,parent);const retentionEpoch=(await a.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const preparation=a.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[retentionLink,retentionEpoch]);preparation.catch(()=>{});await blocked(a);
  await b.query('commit');const freshToken=(await preparation).rows[0].token;
  await a.query('select public.game9k_unlink_family($1,auth.uid(),$2,$3)',[retentionLink,retentionEpoch,freshToken]);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_family_links where id=$1',[retentionLink])).rows[0].n,0);

 } finally {
  await Promise.all(clients.map(c=>c.end().catch(()=>{})));
  if(started) run('pg_ctl',['-D',data,'-m','immediate','-w','stop']);
  fs.rmSync(root,{recursive:true,force:true});
 }
});
