'use strict';
// PGlite with a PostgREST-shaped stub: not a network or real PostgREST test.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {createNotificationRpcFetcher}=require('../lib/account-notification-rpc');
const {createNotificationReader}=require('../lib/account-notification-reader');
const {createNotificationNavigation}=require('../lib/account-notification-navigation');
const {createNotificationMarkRead}=require('../lib/account-notification-mark-read');
const {createNotificationInbox}=require('../lib/account-notification-inbox');
const {createNotificationMarkController}=require('../lib/account-notification-mark-controller');
test('draft adapter, reader and navigation agree with owner-scoped SQL pagination',{timeout:30000},async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));
  const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
  await db.query('insert into auth.users values ($1),($2)',[owner,other]);
  for(let i=0;i<10;i++){
   const id=`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`;
   await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title,created_at,read_at) values ($1,$1,$2,$3,$4,$5)',[id,owner,`Notice ${i}`,`2026-01-01T00:00:00.12345${i%2}Z`,i===9?'2026-01-02T00:00:00Z':null]);
  }
  await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title) values ($1,$1,$2,$3)',['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other,'Other']);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  const calls=[];
  const client={rpc:(name,args)=>({abortSignal:async signal=>{
   calls.push({name,args,signal});
   if(name==='game9k_mark_notification_read'){
    const result=await db.query('select public.game9k_mark_notification_read($1,$2) result',[args.p_id,args.p_expected_user_id]);
    return {data:result.rows[0].result,error:null};
   }
   assert.equal(name,'game9k_list_notifications');
   // Format in SQL so the stub does not round PostgreSQL microseconds to JS milliseconds.
   const result=await db.query(`select id,title,body,to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') created_at, case when read_at is null then null else to_char(read_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end read_at from public.game9k_list_notifications($1,$2,$3,$4,$5)`,[args.p_expected_user_id,args.p_unread_only,args.p_before_created_at,args.p_before_id,args.p_limit]);
   return {data:result.rows,error:null};
  }})};
  const nav=createNotificationNavigation(),states=[];
  const reader=createNotificationReader({fetchPage:createNotificationRpcFetcher(client),onState:state=>states.push(state)});
  let ticket=nav.beginRead();await reader.load({userId:owner,...ticket});let state=states.at(-1);
  assert.equal(state.status,'ready');assert.equal(state.rows.length,8);assert.equal(nav.advance(ticket,state.rows),true);
  ticket=nav.beginRead();await reader.load({userId:owner,...ticket});state=states.at(-1);
  assert.equal(state.status,'ready');assert.equal(state.rows.length,2);assert.equal(new Set([...states[1].rows,...state.rows].map(r=>r.id)).size,10);
  assert.equal(calls[1].args.p_before_created_at,states[1].nextCursor.createdAt);
  assert.equal(nav.advance(ticket,state.rows),false);
  nav.setFilter(true);ticket=nav.beginRead();await reader.load({userId:owner,...ticket});assert.ok(states.at(-1).rows.every(r=>r.read_at===null));assert.equal(states.at(-1).rows.length,8);
  const mark=createNotificationMarkRead(client),signal=new AbortController().signal;
  const target=states.at(-1).rows[0].id,otherId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  assert.equal(await mark({id:otherId,userId:owner,signal}),'not-found-or-not-owned');
  assert.equal(await mark({id:target,userId:owner,signal}),'marked');
  const firstRead=(await db.query('select read_at::text read_at from public.game9k_notifications where id=$1',[target])).rows[0].read_at;
  assert.ok(firstRead);assert.equal(await mark({id:target,userId:owner,signal}),'marked');
  assert.equal((await db.query('select read_at::text read_at from public.game9k_notifications where id=$1',[target])).rows[0].read_at,firstRead);
  nav.setFilter(true);ticket=nav.beginRead();await reader.load({userId:owner,...ticket});
  assert.equal(states.at(-1).rows.length,8);assert.ok(states.at(-1).rows.every(r=>r.id!==target && r.read_at===null));
  // Simulate a lost response after the DB commits. Unknown is not rollback;
  // no automatic retry occurs, and a fresh read reveals the actual state.
  const uncertainId=states.at(-1).rows[0].id;let writes=0;
  const loseResponse=createNotificationMarkRead({rpc:(name,args)=>({abortSignal:async()=>{
   writes++;assert.equal(name,'game9k_mark_notification_read');
   assert.equal((await db.query('select public.game9k_mark_notification_read($1,$2) result',[args.p_id,args.p_expected_user_id])).rows[0].result,true);
   throw Error('simulated response loss');
  }})});
  assert.equal(await loseResponse({id:uncertainId,userId:owner,signal}),'unknown');assert.equal(writes,1);
  nav.setFilter(true);ticket=nav.beginRead();await reader.load({userId:owner,...ticket});
  assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).rows.length,7);assert.ok(states.at(-1).rows.every(r=>r.id!==uncertainId));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
  await reader.load({userId:owner,unreadOnly:false,cursor:null});assert.equal(states.at(-1).status,'error');assert.deepEqual(states.at(-1).rows,[]);
  nav.clear();ticket=nav.beginRead();await reader.load({userId:other,...ticket});assert.deepEqual(states.at(-1).rows.map(r=>r.title),['Other']);
  assert.equal(await mark({id:target,userId:owner,signal}),'unknown');
  assert.equal(await mark({id:target,userId:other,signal}),'not-found-or-not-owned');
  assert.equal(await mark({id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',userId:other,signal}),'not-found-or-not-owned');
  assert.equal(states.at(-1).rows[0].read_at,null);
  reader.dispose();
  // Exercise the composed inbox against the same isolated SQL and RPC stub.
  const inboxStates=[],inbox=createNotificationInbox({fetchPage:createNotificationRpcFetcher(client),onState:s=>inboxStates.push(s)});
  inbox.setSession(other);await inbox.load();assert.deepEqual(inboxStates.at(-1).rows.map(r=>r.title),['Other']);
  inbox.setSession(owner);await inbox.load();assert.equal(inboxStates.at(-1).status,'error');assert.deepEqual(inboxStates.at(-1).rows,[]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await inbox.load();
  assert.equal(inboxStates.at(-1).status,'ready');assert.equal(inboxStates.at(-1).rows.length,8);assert.equal(inboxStates.at(-1).page,1);
  assert.equal(await inbox.next(),true);assert.equal(inboxStates.at(-1).rows.length,2);assert.equal(inboxStates.at(-1).page,2);
  assert.equal(await inbox.refresh(),true);assert.equal(inboxStates.at(-1).page,1);assert.equal(inboxStates.at(-1).rows.length,8);assert.equal(calls.at(-1).args.p_before_created_at,null);assert.equal(calls.at(-1).args.p_before_id,null);assert.equal(await inbox.back(),false);
  assert.equal(await inbox.next(),true);assert.equal(await inbox.back(),true);assert.equal(inboxStates.at(-1).page,1);
  inbox.setFilter(true);await inbox.load();assert.equal(inboxStates.at(-1).rows.length,7);assert.ok(inboxStates.at(-1).rows.every(r=>r.read_at===null));
  const actionStates=[],write=createNotificationMarkController({markRead:mark,onState:s=>actionStates.push(s)});write.setSession(owner);
  const toMark=inboxStates.at(-1).rows[0].id;assert.equal(await write.mark(toMark),true);assert.equal(actionStates.at(-1).status,'marked');
  // No optimistic list mutation: the caller must request a fresh observation.
  assert.ok(inboxStates.at(-1).rows.some(r=>r.id===toMark));await inbox.load();assert.equal(inboxStates.at(-1).rows.length,6);assert.ok(inboxStates.at(-1).rows.every(r=>r.id!==toMark));
  write.dispose();
  // A UI callback can fail after the database write has succeeded. A rejected
  // controller promise is not evidence that the transaction rolled back.
  const uiFailureId=inboxStates.at(-1).rows[0].id,uiEvents=[],beforeCalls=calls.length;
  const uiFailure=createNotificationMarkController({markRead:mark,onState:s=>{uiEvents.push(s.status);if(s.status==='marked')throw Error('fictional UI failure')}});
  uiFailure.setSession(owner);await assert.rejects(uiFailure.mark(uiFailureId),/fictional UI failure/);
  assert.deepEqual(uiEvents,['idle','pending','marked']);assert.equal(calls.length,beforeCalls+1);
  assert.ok((await db.query('select read_at from public.game9k_notifications where id=$1',[uiFailureId])).rows[0].read_at);
  await inbox.load();assert.ok(inboxStates.at(-1).rows.every(r=>r.id!==uiFailureId));uiFailure.dispose();
  // Simulate a server already holding A's session when the browser switches
  // to B. Aborting local waiting cannot roll back the eventual A transaction.
  const lateId=inboxStates.at(-1).rows[0].id;let release,started,completed;
  const gate=new Promise(r=>{release=r}),began=new Promise(r=>{started=r}),finished=new Promise(r=>{completed=r}),lateStates=[];
  const lateWrite=createNotificationMarkController({onState:s=>lateStates.push(s),markRead:async p=>{
   started();await gate;
   const r=await db.query('select public.game9k_mark_notification_read($1,$2) result',[p.id,p.userId]);completed();return r.rows[0].result?'marked':'not-found-or-not-owned';
  }});
  lateWrite.setSession(owner);const pendingWrite=lateWrite.mark(lateId);await began;lateWrite.setSession(other);await pendingWrite;
  assert.deepEqual(lateStates.at(-1),{status:'idle',userId:null,id:null});release();await finished;
  assert.equal(lateStates.at(-1).status,'idle');
  const committed=(await db.query('select read_at from public.game9k_notifications where id=$1',[lateId])).rows[0].read_at;assert.ok(committed);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);inbox.setSession(other);await inbox.load();assert.deepEqual(inboxStates.at(-1).rows.map(r=>r.title),['Other']);
  assert.equal(inboxStates.at(-1).rows[0].read_at,null);lateWrite.dispose();
  inbox.setSession(null);assert.deepEqual(inboxStates.at(-1),{status:'idle',userId:null,rows:[]});inbox.dispose();
 }finally{await db.close()}
});
