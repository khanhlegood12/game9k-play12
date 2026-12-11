'use strict';
// Optional disposable socket-only PostgreSQL, never Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',event='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
test('tombstone experiment: concurrent creation and scrub need coordination',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'notification-tombstone-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  async function connect(){const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c}
  const admin=await connect(),a=await connect(),b=await connect(),c=await connect(),observer=await connect();
  await admin.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
  await admin.query(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await admin.query(fs.readFileSync('supabase/drafts/account_notification_tombstones.sql','utf8'));await admin.query('insert into auth.users values($1)',[owner]);
  await a.query('set role service_role');await b.query('set role service_role');await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  const create='select public.game9k_create_notification($1,$2,$3,$4) id',args=[owner,event,'Title','Body'];
  async function blocked(client){const until=Date.now()+5000;while(Date.now()<until){if((await observer.query('select cardinality(pg_blocking_pids($1)) n',[client.processID])).rows[0].n)return true;await new Promise(r=>setTimeout(r,10))}return false}
  // Producer has inserted but not committed. Scrub must wait on the shared
  // unique key, then scrub the winner rather than report a false absence.
  await a.query('begin');const id=(await a.query(create,args)).rows[0].id;
  const scrubbing=b.query('select public.game9k_scrub_notification($1,$2) result',[owner,event]);scrubbing.catch(()=>{});
  assert.equal(await blocked(b),true);await a.query('commit');assert.equal((await scrubbing).rows[0].result,true);
  assert.equal((await c.query('select * from public.game9k_list_notifications($1)',[owner])).rows.length,0);
  await assert.rejects(b.query(create,args),/Notification event conflict/);
  // Reversed order: a tombstone inserted first blocks the delayed creation,
  // including when the event had never existed before the scrub.
  const early='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',earlyArgs=[owner,early,'Late','Body'];
  await b.query('begin');assert.equal((await b.query('select public.game9k_scrub_notification($1,$2) result',[owner,early])).rows[0].result,true);
  const lateCreate=a.query(create,earlyArgs);lateCreate.catch(()=>{});assert.equal(await blocked(a),true);await b.query('commit');await assert.rejects(lateCreate,/Notification event conflict/);
  // A stale mark waits for an in-progress scrub and cannot restore read_at.
  const next='cccccccc-cccc-4ccc-8ccc-cccccccccccc',nextArgs=[owner,next,'Another','Body'];
  const nextId=(await a.query(create,nextArgs)).rows[0].id;await a.query('begin');
  await a.query('select public.game9k_scrub_notification($1,$2)',[owner,next]);
  const marking=c.query('select public.game9k_mark_notification_read($1,$2) result',[nextId,owner]);marking.catch(()=>{});
  assert.equal(await blocked(c),true);await a.query('commit');assert.equal((await marking).rows[0].result,false);
  const row=(await admin.query('select title,body,read_at,deleted_at from public.game9k_notifications where id=$1',[id])).rows[0];assert.equal(row.title,'[deleted]');assert.equal(row.body,'');assert.equal(row.read_at,null);assert.ok(row.deleted_at);
  // A rolled-back scrub leaves no committed fence; a waiting create may win.
  // A client must not claim deletion based on an aborted/unknown transaction.
  const rollbackScrub='ffffffff-ffff-4fff-8fff-ffffffffffff',rollbackScrubArgs=[owner,rollbackScrub,'Visible after rollback','Body'];
  await b.query('begin');await b.query('select public.game9k_scrub_notification($1,$2)',[owner,rollbackScrub]);
  const afterRollback=a.query(create,rollbackScrubArgs);afterRollback.catch(()=>{});assert.equal(await blocked(a),true);
  await b.query('rollback');const visibleId=(await afterRollback).rows[0].id;
  assert.equal((await c.query('select id from public.game9k_list_notifications($1)',[owner])).rows.some(row=>row.id===visibleId),true);
  // Conversely, a scrub waiting for a producer that rolls back can create the
  // tombstone itself; the delayed producer retry remains rejected.
  const rollbackCreate='99999999-9999-4999-8999-999999999999',rollbackCreateArgs=[owner,rollbackCreate,'Rolled back','Body'];
  await a.query('begin');await a.query(create,rollbackCreateArgs);
  const scrubAfterRollback=b.query('select public.game9k_scrub_notification($1,$2) result',[owner,rollbackCreate]);scrubAfterRollback.catch(()=>{});
  assert.equal(await blocked(b),true);await a.query('rollback');assert.equal((await scrubAfterRollback).rows[0].result,true);
  await assert.rejects(a.query(create,rollbackCreateArgs),/Notification event conflict/);
  // Concurrent scrubs of an unseen event serialize on the same unique key.
  // Both may report success but there is one retained row and one first time.
  const duplicate='12345678-1234-4234-8234-123456789abc';await a.query('begin');
  assert.equal((await a.query('select public.game9k_scrub_notification($1,$2) result',[owner,duplicate])).rows[0].result,true);
  await a.query('reset role');const firstTime=(await a.query('select deleted_at::text t from public.game9k_notifications where recipient_id=$1 and event_id=$2',[owner,duplicate])).rows[0].t;await a.query('set role service_role');
  const duplicateScrub=b.query('select public.game9k_scrub_notification($1,$2) result',[owner,duplicate]);duplicateScrub.catch(()=>{});
  assert.equal(await blocked(b),true);await a.query('commit');assert.equal((await duplicateScrub).rows[0].result,true);
  const duplicates=(await admin.query('select deleted_at::text t,title,body from public.game9k_notifications where recipient_id=$1 and event_id=$2',[owner,duplicate])).rows;
  assert.equal(duplicates.length,1);assert.equal(duplicates[0].t,firstTime);assert.equal(duplicates[0].title,'[deleted]');assert.equal(duplicates[0].body,'');
  // User deletion first: the scrub waits on the FK, then fails after the user
  // has gone. No retained row or tombstone may be inserted for that user.
  const other='22222222-2222-4222-8222-222222222222',otherEvent='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  await admin.query('insert into auth.users values($1)',[other]);await admin.query('begin');await admin.query('delete from auth.users where id=$1',[other]);
  const lateScrub=a.query('select public.game9k_scrub_notification($1,$2)',[other,otherEvent]);lateScrub.catch(()=>{});
  assert.equal(await blocked(a),true);await admin.query('commit');await assert.rejects(lateScrub,/foreign key constraint/);
  assert.equal((await admin.query('select count(*)::int n from public.game9k_notifications where recipient_id=$1',[other])).rows[0].n,0);
  // Reversed order: delete waits for scrub, then cascades its retained keys.
  const another='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';await b.query('begin');await b.query('select public.game9k_scrub_notification($1,$2)',[owner,another]);
  const deleting=admin.query('delete from auth.users where id=$1',[owner]);deleting.catch(()=>{});
  assert.equal(await blocked(admin),true);await b.query('commit');await deleting;
  assert.equal((await admin.query('select count(*)::int n from public.game9k_notifications where recipient_id=$1',[owner])).rows[0].n,0);


 }finally{for(const client of clients)await client.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
