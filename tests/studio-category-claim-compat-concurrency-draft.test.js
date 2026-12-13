'use strict';
// Disposable socket-only PostgreSQL, no network and only fictional data.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN;
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',admin2='33333333-3333-4333-8333-333333333333';
const key=n=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const call='select public.game9k_review_category_once_draft($1,$2,$3,$4,$5,$6) revision';
test('compatible claims serialize with old clients, review and details attachment in PostgreSQL',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'category-once-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};
  const rootClient=await connect(),writer=await connect(),a=await connect(),b=await connect(),c=await connect(),revoker=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await rootClient.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const f of ['studio_submission_details.sql','studio_category_review_once.sql','studio_category_claim_compat.sql','studio_publication_checkpoint.sql'])await rootClient.query(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  await rootClient.query('insert into auth.users values($1),($2),($3)',[owner,admin,admin2]);await rootClient.query('insert into public.game9k_admins values($1),($2)',[admin,admin2]);await rootClient.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  for(const [client,id] of [[writer,owner],[a,admin],[b,admin],[c,admin2]]){await client.query('set role authenticated');await client.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await client.query("set statement_timeout='8s'")}
  async function submission(){const id=(await writer.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','vi','Local',null,'Word games') id",[owner])).rows[0].id;return {id,revision:(await writer.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision}}
  async function blocked(client){const end=Date.now()+5000;while(Date.now()<end){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[client.processID])).rows[0].n)return;await new Promise(r=>setTimeout(r,10))}assert.fail('Expected database lock wait')}
  const args=(who,req,s,category='arcade')=>[who,req,s.id,s.revision,category,null];
  let s=await submission(),input=args(admin,key(1),s);await a.query('begin');const first=(await a.query(call,input)).rows[0].revision;
  const retry=b.query(call,input);retry.catch(()=>{});await blocked(b);await a.query('commit');assert.equal((await retry).rows[0].revision,first);
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_category_review_history_draft where submission_id=$1',[s.id])).rows[0].n),1);
  // Different admins racing on the same submission must not hold FK locks in
  // front of the shared guard: the loser sees a stale revision, no deadlock.
  s=await submission();await a.query('begin');const accepted=(await a.query(call,args(admin,key(2),s,'puzzle'))).rows[0].revision;
  const competing=c.query(call,args(admin2,key(3),s,'arcade'));competing.catch(()=>{});await blocked(c);await a.query('commit');await assert.rejects(competing,/Category review stale/);
  assert.equal((await rootClient.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[s.id])).rows[0].review_revision,accepted);
  // Rollback restores the prior state and frees the request key for a retry.
  s=await submission();await a.query('begin');const rolled=(await a.query(call,args(admin,key(4),s,'puzzle'))).rows[0].revision;
  const after=b.query(call,args(admin,key(4),s,'arcade'));after.catch(()=>{});await blocked(b);await a.query('rollback');const result=(await after).rows[0].revision;assert.notEqual(result,rolled);
  assert.equal((await rootClient.query('select categoria from public.game9k_submissions where id=$1',[s.id])).rows[0].categoria,'arcade');
  // PR claim must wait for the decision and sees the committed category.
  s=await submission();await a.query('begin');const reviewInput=args(admin,key(5),s,'racing'),revision=(await a.query(call,reviewInput)).rows[0].revision;
  const claim=c.query('select (public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)).*',[admin2,s.id,revision]);claim.catch(()=>{});await blocked(c);await a.query('commit');assert.equal((await claim).rows[0].categoria,'racing');assert.equal((await b.query(call,reviewInput)).rows[0].revision,revision);

  await assert.rejects(c.query('select public.game9k_claim_submission_pr($1)',[s.id]),/Revision-fenced claim required/);
  // Claiming an old revision while a new review is uncommitted must not
  // silently publish the newer decision after waiting for the row lock.
  s=await submission();const initial=(await a.query(call,args(admin,key(10),s,'puzzle'))).rows[0].revision;
  const changed={id:s.id,revision:initial};await a.query('begin');const newRevision=(await a.query(call,args(admin,key(11),changed,'arcade'))).rows[0].revision;
  const staleClaim=c.query('select public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)',[admin2,s.id,initial]);staleClaim.catch(()=>{});await blocked(c);await a.query('commit');await assert.rejects(staleClaim,/Category review stale/);
  assert.equal((await rootClient.query('select status from public.game9k_submissions where id=$1',[s.id])).rows[0].status,'pending');
  assert.equal((await c.query('select (public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)).*',[admin2,s.id,newRevision])).rows[0].categoria,'arcade');
  assert.equal((await c.query('select (public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)).*',[admin2,s.id,newRevision])).rows[0].status,'pr_creating');
  await assert.rejects(a.query(call,args(admin,key(12),{id:s.id,revision:newRevision},'puzzle')),/Submission unavailable/);

  // Conversely, a claim that owns the submission lock freezes the reviewed
  // decision; an editor queued behind it cannot change the category afterward.
  s=await submission();const lockedRev=(await a.query(call,args(admin,key(13),s,'puzzle'))).rows[0].revision;
  await c.query('begin');await c.query('select public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)',[admin2,s.id,lockedRev]);
  const lateEdit=a.query(call,args(admin,key(14),{id:s.id,revision:lockedRev},'arcade'));lateEdit.catch(()=>{});await blocked(a);await c.query('commit');await assert.rejects(lateEdit,/Submission unavailable/);
  assert.equal((await rootClient.query('select categoria from public.game9k_submissions where id=$1',[s.id])).rows[0].categoria,'puzzle');


  // The revision-fenced claim also holds admin membership through commit.
  s=await submission();const revBeforeClaim=(await a.query(call,args(admin,key(15),s,'arcade'))).rows[0].revision;
  await a.query('begin');await a.query('select public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)',[admin,s.id,revBeforeClaim]);
  const waitRevoke=revoker.query('delete from public.game9k_admins where user_id=$1',[admin]);waitRevoke.catch(()=>{});await blocked(revoker);await a.query('commit');await waitRevoke;
  await rootClient.query('insert into public.game9k_admins values($1)',[admin]);
  s=await submission();const beforeRevoke=(await a.query(call,args(admin,key(16),s,'arcade'))).rows[0].revision;
  await revoker.query('begin');await revoker.query('delete from public.game9k_admins where user_id=$1',[admin]);
  const deniedClaim=a.query('select public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)',[admin,s.id,beforeRevoke]);deniedClaim.catch(()=>{});await blocked(a);await revoker.query('commit');await assert.rejects(deniedClaim,/Not authorized/);
  assert.equal((await rootClient.query('select status from public.game9k_submissions where id=$1',[s.id])).rows[0].status,'pending');await rootClient.query('insert into public.game9k_admins values($1)',[admin]);
  // A legacy caller cannot race details insertion into an unversioned claim.
  // Insert-first: claim waits, then recognizes that the row requires a fence.
  async function legacy(){return (await writer.query("insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,\"desc\",categoria) values($1,'Studio','Legacy','https://example.invalid/old','https://example.invalid/image','Text','puzzle') returning id",[owner])).rows[0].id}
  let old=await legacy();await revoker.query('begin');await revoker.query("insert into public.game9k_submission_details_draft(submission_id,language) values($1,'en')",[old]);
  const legacyClaim=c.query('select public.game9k_claim_submission_pr($1)',[old]);legacyClaim.catch(()=>{});await blocked(c);await revoker.query('commit');await assert.rejects(legacyClaim,/Revision-fenced claim required/);
  assert.equal((await rootClient.query('select status from public.game9k_submissions where id=$1',[old])).rows[0].status,'pending');
  // Claim-first: the attachment waits for the parent lock and is rejected
  // after the old claim commits, rather than altering an already claimed row.
  old=await legacy();await a.query('begin');assert.equal((await a.query('select (public.game9k_claim_submission_pr($1)).*',[old])).rows[0].status,'pr_creating');
  const attach=revoker.query("insert into public.game9k_submission_details_draft(submission_id,language) values($1,'en')",[old]);attach.catch(()=>{});await blocked(revoker);await a.query('commit');await assert.rejects(attach,/Submission unavailable for details/);
  assert.equal((await c.query('select (public.game9k_claim_submission_pr($1)).*',[old])).rows[0].status,'pr_creating');
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_submission_details_draft where submission_id=$1',[old])).rows[0].n),0);
  await assert.rejects(writer.query('select public.game9k_claim_submission_pr($1)',[old]),/Not authorized/);

  // If the attachment rolls back, the waiting legacy claim may proceed.
  old=await legacy();await revoker.query('begin');await revoker.query("insert into public.game9k_submission_details_draft(submission_id,language) values($1,'en')",[old]);
  const claimAfterRollback=c.query('select (public.game9k_claim_submission_pr($1)).*',[old]);claimAfterRollback.catch(()=>{});await blocked(c);await revoker.query('rollback');assert.equal((await claimAfterRollback).rows[0].status,'pr_creating');
  // If the claim rolls back, a waiting attachment sees pending and succeeds.
  old=await legacy();await a.query('begin');await a.query('select public.game9k_claim_submission_pr($1)',[old]);
  const attachAfterRollback=revoker.query("insert into public.game9k_submission_details_draft(submission_id,language) values($1,'en')",[old]);attachAfterRollback.catch(()=>{});await blocked(revoker);await a.query('rollback');await attachAfterRollback;
  assert.equal((await rootClient.query('select status from public.game9k_submissions where id=$1',[old])).rows[0].status,'pending');await assert.rejects(c.query('select public.game9k_claim_submission_pr($1)',[old]),/Revision-fenced claim required/);


  // A revocation starting after the membership row lock waits for the review;
  // the returned historical receipt is inaccessible once membership is gone.
  s=await submission();await a.query('begin');await a.query(call,args(admin,key(6),s));const revoke=revoker.query('delete from public.game9k_admins where user_id=$1',[admin]);revoke.catch(()=>{});await blocked(revoker);await a.query('commit');await revoke;
  await assert.rejects(b.query(call,args(admin,key(6),s)),/Not authorized/);
  await rootClient.query('insert into public.game9k_admins values($1)',[admin]);
  // If revocation wins first, the blocked review must fail, leaving no receipt.
  s=await submission();await revoker.query('begin');await revoker.query('delete from public.game9k_admins where user_id=$1',[admin]);const denied=a.query(call,args(admin,key(7),s));denied.catch(()=>{});await blocked(a);await revoker.query('commit');await assert.rejects(denied,/Not authorized/);
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_category_review_requests_draft where admin_id=$1 and request_id=$2',[admin,key(7)])).rows[0].n),0);

  // A snapshot checkpoint is atomic within PostgreSQL, but its locks do not
  // survive commit and therefore cannot fence a later GitHub request.
  await rootClient.query('insert into public.game9k_admins values($1)',[admin]);
  s=await submission();const checkpointRevision=(await a.query(call,args(admin,key(17),s,'arcade'))).rows[0].revision;
  await a.query('select public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)',[admin,s.id,checkpointRevision]);
  const row=(await rootClient.query('select * from public.game9k_submissions where id=$1',[s.id])).rows[0],detail=(await rootClient.query('select * from public.game9k_submission_details_draft where submission_id=$1',[s.id])).rows[0];
  const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
  const ss=pick(row,['id','studio_user_id','studio_profile_id','status','studio_name','titolo','url','img','desc','categoria']),ds=pick(detail,['submission_id','review_revision','category_reviewed','reviewed_category_name','proposed_category','language','local_description']);
  const checkpoint='select public.game9k_publication_checkpoint_draft($1,$2,$3,$4::jsonb,$5::jsonb) ok',params=[admin,s.id,checkpointRevision,JSON.stringify(ss),JSON.stringify(ds)];
  await a.query('begin');assert.equal((await a.query(checkpoint,params)).rows[0].ok,true);
  const edit=revoker.query('update public.game9k_submissions set titolo=$2 where id=$1',[s.id,'Changed']);edit.catch(()=>{});await blocked(revoker);await a.query('commit');await edit;await assert.rejects(a.query(checkpoint,params),/unavailable/);
  await rootClient.query('update public.game9k_submissions set titolo=$2 where id=$1',[s.id,ss.titolo]);
  await a.query('begin');assert.equal((await a.query(checkpoint,params)).rows[0].ok,true);const revokeCheckpoint=revoker.query('delete from public.game9k_admins where user_id=$1',[admin]);revokeCheckpoint.catch(()=>{});await blocked(revoker);await a.query('commit');await revokeCheckpoint;await assert.rejects(a.query(checkpoint,params),/unavailable/);
  await rootClient.query('insert into public.game9k_admins values($1)',[admin]);await revoker.query('begin');await revoker.query('delete from public.game9k_admins where user_id=$1',[admin]);const deniedCheckpoint=a.query(checkpoint,params);deniedCheckpoint.catch(()=>{});await blocked(a);await revoker.query('commit');await assert.rejects(deniedCheckpoint,/unavailable/);

  // The per-admin limit is checked after the advisory-lock wait. A normal
  // retry remains available even when a competing new key exceeds the quota.
  await rootClient.query('insert into public.game9k_admins values($1)',[admin]);
  await rootClient.query("insert into public.game9k_category_review_requests_draft(admin_id,request_id) select $1,md5('filler-'||g)::uuid from generate_series(1,999-(select count(*)::int from public.game9k_category_review_requests_draft where admin_id=$1)) g",[admin]);
  const almost=await submission(),overflow=await submission(),finalInput=args(admin,key(8),almost);await a.query('begin');const finalRevision=(await a.query(call,finalInput)).rows[0].revision;
  const over=b.query(call,args(admin,key(9),overflow));over.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(over,/Review limit reached/);
  assert.equal((await b.query(call,finalInput)).rows[0].revision,finalRevision);
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_category_review_requests_draft where admin_id=$1',[admin])).rows[0].n),1000);

 }finally{for(const client of clients)await client.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
