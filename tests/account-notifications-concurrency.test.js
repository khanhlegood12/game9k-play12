'use strict';
// Optional socket-only disposable PostgreSQL; never connects to Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111';
const call='select public.game9k_create_notification($1,$2,$3,$4) id';
test('notification draft handles concurrent writes and preserves keyset precision',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'notifications-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  async function connect(){const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c}
  const rootClient=await connect(),a=await connect(),b=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  await rootClient.query(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await rootClient.query('insert into auth.users values ($1)',[owner]);await a.query('set role service_role');await b.query('set role service_role');
  async function blocked(client){const until=Date.now()+5000;while(Date.now()<until){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[client.processID])).rows[0].n)return true;await new Promise(r=>setTimeout(r,10))}return false}
  const args=[owner,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Title','Body'];await a.query('begin');const id=(await a.query(call,args)).rows[0].id;const concurrent=b.query(call,args);concurrent.catch(()=>{});assert.equal(await blocked(b),true);await a.query('commit');assert.equal((await concurrent).rows[0].id,id);
  const conflict=[owner,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Original','Body'],changed=[...conflict];changed[2]='Changed';await a.query('begin');await a.query(call,conflict);const conflicting=b.query(call,changed);conflicting.catch(()=>{});assert.equal(await blocked(b),true);await a.query('commit');await assert.rejects(conflicting,/Notification event conflict/);
  const rollback=[owner,'cccccccc-cccc-4ccc-8ccc-cccccccccccc','Rolled back','Body'],winner=[...rollback];winner[2]='Committed';await a.query('begin');await a.query(call,rollback);const waiting=b.query(call,winner);waiting.catch(()=>{});assert.equal(await blocked(b),true);await a.query('rollback');const winningId=(await waiting).rows[0].id;assert.equal((await b.query(call,winner)).rows[0].id,winningId);await assert.rejects(b.query(call,rollback),/Notification event conflict/);
  const rows=(await rootClient.query('select event_id,title from public.game9k_notifications order by event_id')).rows;assert.deepEqual(rows.map(r=>r.title),['Title','Original','Committed']);
  // PostgREST serializes timestamps as strings. Keep the entire cursor string:
  // Date/millisecond conversions can skip entries within the same millisecond.
  await rootClient.query(`grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;delete from public.game9k_notifications;`);
  for(const [id,stamp] of [['dddddddd-dddd-4ddd-8ddd-000000000001','2026-01-01T00:00:00.123456Z'],['dddddddd-dddd-4ddd-8ddd-000000000002','2026-01-01T00:00:00.123455Z'],['dddddddd-dddd-4ddd-8ddd-000000000003','2026-01-01T00:00:00.123455Z']])await rootClient.query('insert into public.game9k_notifications(id,event_id,recipient_id,title,created_at) values($1,$1,$2,$3,$4)',[id,owner,id,stamp]);
  await a.query('reset role;set role authenticated');await a.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  let cursorTime=null,cursorId=null;const observed=[];
  for(let i=0;i<3;i++){
   const result=await a.query('select to_jsonb(x) row from public.game9k_list_notifications($3,false,$1,$2,1) x',[cursorTime,cursorId,owner]);assert.equal(result.rows.length,1);const row=result.rows[0].row;observed.push(row.id);cursorTime=row.created_at;cursorId=row.id;
   if(i===0)assert.match(cursorTime,/\.123456/);
  }
  assert.deepEqual(observed,['dddddddd-dddd-4ddd-8ddd-000000000001','dddddddd-dddd-4ddd-8ddd-000000000003','dddddddd-dddd-4ddd-8ddd-000000000002']);
  assert.equal((await a.query('select * from public.game9k_list_notifications($3,false,$1,$2,1)',[cursorTime,cursorId,owner])).rows.length,0);
  // Two sessions marking the same row must preserve the first timestamp.
  await b.query('reset role;set role authenticated');await b.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  const markId=observed[0];await a.query('begin');assert.equal((await a.query('select public.game9k_mark_notification_read($1,$2) result',[markId,owner])).rows[0].result,true);
  const firstRead=(await a.query('select read_at from public.game9k_notifications where id=$1',[markId])).rows[0].read_at;
  const concurrentMark=b.query('select public.game9k_mark_notification_read($1,$2) result',[markId,owner]);concurrentMark.catch(()=>{});assert.equal(await blocked(b),true);await a.query('commit');assert.equal((await concurrentMark).rows[0].result,true);
  const secondRead=(await b.query('select read_at from public.game9k_notifications where id=$1',[markId])).rows[0].read_at;assert.equal(String(secondRead),String(firstRead));
  // Under READ COMMITTED a refresh can finish while an earlier mark-read is
  // still uncommitted. That refresh is only an observation, not a write fence.
  const delayedId=observed[1];await a.query('begin');
  assert.equal((await a.query('select public.game9k_mark_notification_read($1,$2) result',[delayedId,owner])).rows[0].result,true);
  const before=(await b.query('select id from public.game9k_list_notifications($1,true,null,null,8)',[owner])).rows.map(row=>row.id);
  assert.ok(before.includes(delayedId));await a.query('commit');
  const after=(await b.query('select id from public.game9k_list_notifications($1,true,null,null,8)',[owner])).rows.map(row=>row.id);
  assert.ok(!after.includes(delayedId));
  await b.query("select set_config('request.jwt.claim.sub',$1,false)",['22222222-2222-4222-8222-222222222222']);assert.equal((await b.query('select public.game9k_mark_notification_read($1,$2) result',[markId,'22222222-2222-4222-8222-222222222222'])).rows[0].result,false);


 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
