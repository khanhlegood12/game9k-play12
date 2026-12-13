'use strict';
// Isolated, socket-only PostgreSQL and fictional records. Never a live project.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN;
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const key=n=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const call='select public.game9k_submit_game_details_once_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id';
const args=(id,k,title='Game')=>[id,k,id===owner?'Studio':'Other',title,'https://example.invalid/game','https://example.invalid/image','English','vi','Việt',null,'Word games'];

test('detail request retries and quota serialize across PostgreSQL transactions',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-details-retry-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,argv)=>execFileSync(path.join(bin,exe),argv,{stdio:'pipe'});
 try {
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);
  run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};
  const rootClient=await connect(),a=await connect(),b=await connect(),c=await connect(),profileWriter=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await rootClient.query(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  for(const file of ['studio_submission_details.sql','studio_submission_details_once.sql','studio_category_claim_compat.sql','studio_submission_receipt_lookup.sql'])await rootClient.query(fs.readFileSync('supabase/drafts/'+file,'utf8'));
  await rootClient.query('insert into auth.users values($1),($2)',[owner,other]);
  await rootClient.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio'),($2,'Other')",[owner,other]);
  for(const [client,id] of [[a,owner],[b,owner],[c,other]]){await client.query('set role authenticated');await client.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await client.query("set statement_timeout='8s'")}
  async function blocked(client){const end=Date.now()+5000;while(Date.now()<end){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[client.processID])).rows[0].n)return;await new Promise(r=>setTimeout(r,10))}assert.fail('Expected database lock wait')}
  const count=async table=>Number((await rootClient.query(`select count(*) n from public.${table}`)).rows[0].n);
  // A committed response lost in transit: a concurrent exact retry sees the
  // winner, while a different owner is not held behind the first owner's lock.
  await a.query('begin');const first=(await a.query(call,args(owner,key(1)))).rows[0].id;
  // An uncommitted write is invisible: an empty list is never proof of failure.
  const list='select public.game9k_recent_submission_receipts_draft($1) result';assert.deepEqual((await b.query(list,[owner])).rows[0].result,{items:[],has_more:false});
  const retry=b.query(call,args(owner,key(1)));retry.catch(()=>{});await blocked(b);
  const independent=(await c.query(call,args(other,key(1)))).rows[0].id;assert.notEqual(first,independent);
  await a.query('commit');assert.equal((await retry).rows[0].id,first);assert.equal(await count('game9k_submissions'),2);
  const observed=(await b.query(list,[owner])).rows[0].result;assert.equal(observed.items.length,1);assert.equal(observed.items[0].submission_id,first);
  // A changed retry cannot create a second submission even after waiting.
  await a.query('begin');const second=(await a.query(call,args(owner,key(2)))).rows[0].id;
  const changed=b.query(call,args(owner,key(2),'Changed'));changed.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(changed,/Request key conflict/);
  assert.equal((await b.query(call,args(owner,key(2)))).rows[0].id,second);
  // On rollback the blocked request can use the key; no phantom receipt or
  // partially created submission from the aborted attempt may remain.
  await a.query('begin');const aborted=(await a.query(call,args(owner,key(3),'Aborted'))).rows[0].id;
  const afterRollback=b.query(call,args(owner,key(3),'Committed'));afterRollback.catch(()=>{});await blocked(b);await a.query('rollback');const committed=(await afterRollback).rows[0].id;assert.notEqual(aborted,committed);
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_submissions where id=$1',[aborted])).rows[0].n),0);
  // Fill to 19 receipts, then race two distinct keys for the final slot. The
  // waiting transaction must re-check the count after the winner commits.
  for(let n=4;n<=19;n++)await a.query(call,args(owner,key(n)));
  await a.query('begin');await a.query(call,args(owner,key(20)));
  const over=b.query(call,args(owner,key(21)));over.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(over,/Submission limit reached/);
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_submission_detail_requests_draft where owner_id=$1',[owner])).rows[0].n),20);
  assert.equal((await b.query(call,args(owner,key(1)))).rows[0].id,first);await assert.rejects(b.query(call,args(owner,key(1),'Changed')),/Request key conflict/);
  await b.query('begin isolation level repeatable read');await assert.rejects(b.query(call,args(owner,key(1))),/Unsupported transaction isolation/);await b.query('rollback');
  // The UTF-16 boundary is checked on real PostgreSQL as well as PGlite.
  const boundary=args(other,key(2));boundary[6]='😀'.repeat(1500);boundary[8]='😀'.repeat(1500);await c.query('begin');await c.query(call,boundary);await c.query('rollback');
  for(const field of [6,8]){const tooLong=[...boundary];tooLong[field]+='a';await assert.rejects(c.query(call,tooLong),/Invalid descriptions/)}
  const whitespace='\u0009\u000a\u000b\u000c\u000d \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
  for(const char of whitespace){const blank=args(other,key(3));blank[6]=char;await assert.rejects(c.query(call,blank),/Invalid descriptions/)}
  const padded=args(other,key(3));padded[6]=whitespace+'English'+whitespace;padded[8]=whitespace+'Local'+whitespace;const paddedId=(await c.query(call,padded)).rows[0].id;const stored=(await rootClient.query('select s.\"desc\",d.local_description from public.game9k_submissions s join public.game9k_submission_details_draft d on d.submission_id=s.id where s.id=$1',[paddedId])).rows[0];assert.equal(stored.desc,'English');assert.equal(stored.local_description,'Local');

  // Compare the SQL helpers against JavaScript on deterministic mixed-script
  // strings including combining marks, astral symbols and trim characters.
  const alphabet=['a','字','한','é','\u0301','😀','𐐷','\u2003','\ufeff','\t',' '];let state=92834;
  for(let n=0;n<100;n++){
   let sample='';for(let j=0;j<n%23;j++){state=(Math.imul(state,1664525)+1013904223)>>>0;sample+=alphabet[state%alphabet.length]}
   const r=(await rootClient.query('select public.game9k_trim_description_draft($1) t,public.game9k_utf16_length_draft($1) n',[sample])).rows[0];assert.equal(r.t,sample.trim());assert.equal(r.n,sample.length);
  }

  // The profile lock fences a new submission against concurrent suspension in
  // either order. A committed pre-suspension retry is only a receipt lookup.
  const suspend="update public.game9k_studio_profiles set status='suspended',reason='Test',submitted_at=now(),reviewed_at=now(),reviewed_by=user_id where user_id=$1";
  await c.query('begin');const beforeSuspension=(await c.query(call,args(other,key(4)))).rows[0].id;
  const waitSuspend=profileWriter.query(suspend,[other]);waitSuspend.catch(()=>{});await blocked(profileWriter);await c.query('commit');await waitSuspend;
  assert.equal((await c.query(call,args(other,key(4)))).rows[0].id,beforeSuspension);await assert.rejects(c.query(call,args(other,key(5))),/Studio profile unavailable/);
  await rootClient.query("update public.game9k_studio_profiles set status='draft',reason=null,submitted_at=null,reviewed_at=null,reviewed_by=null where user_id=$1",[other]);
  await profileWriter.query('begin');await profileWriter.query(suspend,[other]);const waitSubmit=c.query(call,args(other,key(5)));waitSubmit.catch(()=>{});await blocked(c);await profileWriter.query('commit');await assert.rejects(waitSubmit,/Studio profile unavailable/);
  assert.equal(Number((await rootClient.query('select count(*) n from public.game9k_submission_detail_requests_draft where owner_id=$1 and request_id=$2',[other,key(5)])).rows[0].n),0);

  // Deletion redacts and tombstones the receipt atomically: a retry blocked
  // behind a rolled-back delete succeeds, and one behind a committed delete
  // fails rather than silently recreating the submission.
  await profileWriter.query('begin');await profileWriter.query('delete from public.game9k_submissions where id=$1',[paddedId]);
  const retryDeleteRollback=c.query(call,padded);retryDeleteRollback.catch(()=>{});await blocked(c);await profileWriter.query('rollback');assert.equal((await retryDeleteRollback).rows[0].id,paddedId);
  await profileWriter.query('begin');await profileWriter.query('delete from public.game9k_submissions where id=$1',[paddedId]);
  const beforeDelete=(await c.query(list,[other])).rows[0].result.items.find(x=>x.submission_id===paddedId);assert.equal(beforeDelete.state,'recorded');
  const retryDeleted=c.query(call,padded);retryDeleted.catch(()=>{});await blocked(c);await profileWriter.query('commit');await assert.rejects(retryDeleted,/Submission no longer available/);
  const deletedView=(await c.query(list,[other])).rows[0].result.items.find(x=>x.request_id===key(3));assert.equal(deletedView.state,'deleted');assert.equal(deletedView.title,null);
  const tombstone=(await rootClient.query('select submission_id,payload from public.game9k_submission_detail_requests_draft where owner_id=$1 and request_id=$2',[other,key(3)])).rows[0];assert.equal(tombstone.submission_id,null);assert.equal(tombstone.payload,null);


 } finally {for(const client of clients)await client.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
