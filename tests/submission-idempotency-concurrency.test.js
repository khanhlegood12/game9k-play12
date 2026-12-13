'use strict';
// Optional, disposable socket-only PostgreSQL; never uses production.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',key='33333333-3333-4333-8333-333333333333';
const sql='select public.game9k_submit_game_once($1,$2,$3,$4,$5,$6,$7,$8) id',args=[owner,key,'Studio','Game','https://example.invalid/g','https://example.invalid/i','Description','puzzle'];
test('draft simultaneous same-key requests yield one submission and one history event',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'submission-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootClient=await connect(),a=await connect(),b=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await rootClient.query(fs.readFileSync('supabase/migrations/'+file,'utf8'));await rootClient.query(fs.readFileSync('supabase/drafts/submission_idempotency.sql','utf8'));await rootClient.query('insert into auth.users values($1)',[owner]);
  await rootClient.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  for(const c of [a,b]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[owner])}
  await a.query('begin');const first=(await a.query(sql,args)).rows[0].id;const pending=b.query(sql,args);pending.catch(()=>{});
  const until=Date.now()+5000;let waiting=false;while(Date.now()<until){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[b.processID])).rows[0].n){waiting=true;break}await new Promise(r=>setTimeout(r,10))}assert.equal(waiting,true);
  await a.query('commit');assert.equal((await pending).rows[0].id,first);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,1);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submission_history')).rows[0].n,1);
  const secondKey='44444444-4444-4444-8444-444444444444',next=[...args];next[1]=secondKey;await a.query('begin');await a.query(sql,next);const changed=[...next];changed[3]='Changed';const mismatch=b.query(sql,changed);mismatch.catch(()=>{});let blocked=false;const limit=Date.now()+5000;while(Date.now()<limit){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[b.processID])).rows[0].n){blocked=true;break}await new Promise(r=>setTimeout(r,10))}assert.equal(blocked,true);await a.query('commit');await assert.rejects(mismatch,/Request key conflict/);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,2);
  const third=[...args];third[1]='55555555-5555-4555-8555-555555555555';await a.query('begin');await a.query(sql,third);await a.query('rollback');assert.ok((await b.query(sql,third)).rows[0].id);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,3);
  await rootClient.query('begin');await rootClient.query('delete from public.game9k_submissions where id=$1',[first]);const retry=b.query(sql,args);retry.catch(()=>{});let deleteBlocked=false;const waitUntil=Date.now()+5000;while(Date.now()<waitUntil){if((await a.query('select cardinality(pg_blocking_pids($1)) n',[b.processID])).rows[0].n){deleteBlocked=true;break}await new Promise(r=>setTimeout(r,10))}assert.equal(deleteBlocked,true);await rootClient.query('commit');await assert.rejects(retry,/Submission no longer available/);const receipt=(await rootClient.query('select payload,submission_id from public.game9k_submission_requests where owner_id=$1 and request_id=$2',[owner,key])).rows[0];assert.equal(receipt.payload,null);assert.equal(receipt.submission_id,null);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,2);
  // Tombstones count: the owner has three receipts already. Add 16 for 19.
  for(let i=0;i<16;i++){const row=[...args];row[1]=`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`;await a.query(sql,row)}
  const twentieth=[...args];twentieth[1]='bbbbbbbb-bbbb-4bbb-8bbb-000000000001';const twentyfirst=[...args];twentyfirst[1]='bbbbbbbb-bbbb-4bbb-8bbb-000000000002';
  await a.query('begin');const last=(await a.query(sql,twentieth)).rows[0].id;const extra=b.query(sql,twentyfirst);extra.catch(()=>{});let quotaBlocked=false;const quotaUntil=Date.now()+5000;while(Date.now()<quotaUntil){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[b.processID])).rows[0].n){quotaBlocked=true;break}await new Promise(r=>setTimeout(r,10))}assert.equal(quotaBlocked,true);await a.query('commit');await assert.rejects(extra,/Submission limit reached/);assert.equal((await b.query(sql,twentieth)).rows[0].id,last);
  await b.query('begin isolation level repeatable read');await assert.rejects(b.query(sql,twentieth),/Unsupported transaction isolation/);await b.query('rollback');
  await rootClient.query("update public.game9k_submission_requests set created_at=clock_timestamp()-interval '25 hours' where owner_id=$1 and request_id=$2",[owner,secondKey]);assert.ok((await b.query(sql,twentyfirst)).rows[0].id);

  // A waiting request must not inherit a reservation from a rolled-back call.
  // Make one quota slot available; the rolled-back call never consumes it.
  await rootClient.query("update public.game9k_submission_requests set created_at=clock_timestamp()-interval '25 hours' where owner_id=$1 and request_id=$2",[owner,twentieth[1]]);
  const rolled=[...args];rolled[1]='cccccccc-cccc-4ccc-8ccc-000000000001';
  const winner=[...rolled];winner[3]='Winning payload';
  await a.query('begin');await a.query(sql,rolled);
  const waitingRetry=b.query(sql,winner);waitingRetry.catch(()=>{});
  let rollbackBlocked=false;const rollbackUntil=Date.now()+5000;
  while(Date.now()<rollbackUntil){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[b.processID])).rows[0].n){rollbackBlocked=true;break}await new Promise(r=>setTimeout(r,10))}
  assert.equal(rollbackBlocked,true);await a.query('rollback');
  const winningId=(await waitingRetry).rows[0].id;
  assert.equal((await b.query(sql,winner)).rows[0].id,winningId);
  await assert.rejects(b.query(sql,rolled),/Request key conflict/);
  assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submission_requests where owner_id=$1 and request_id=$2',[owner,rolled[1]])).rows[0].n,1);
  assert.equal((await rootClient.query('select count(*)::int n from public.game9k_submissions where id=$1 and titolo=$2',[winningId,winner[3]])).rows[0].n,1);

 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
