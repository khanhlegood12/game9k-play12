'use strict';
// Actual installed SDK, fictional token and intercepted transport to local PGlite.
// This is NOT PostgREST, real JWT verification, a network or Supabase test.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {createClient}=require('@supabase/supabase-js');
const {createNotificationRpcFetcher}=require('../lib/account-notification-rpc');
const {createNotificationMarkRead}=require('../lib/account-notification-mark-read');
const {createNotificationInbox}=require('../lib/account-notification-inbox');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
test('installed SDK serializes draft notification RPCs into the local SQL stub',{timeout:30000},async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await db.query('insert into auth.users values ($1),($2)',[a,b]);
  for(let i=0;i<10;i++){const id=`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`;await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title,created_at) values($1,$1,$2,$3,$4)',[id,a,`Notice ${i}`,`2026-01-01T00:00:00.12345${i%2}Z`])}
  await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title) values($1,$1,$2,$3)',['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',b,'Other']);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);
  const requests=[];
  const transport=async (input,init)=>{
   const url=new URL(typeof input==='string'?input:input.url),headers=new Headers(init.headers),body=JSON.parse(init.body);
   assert.equal(url.origin,'https://project.invalid');assert.equal(url.search,'');assert.equal(init.method,'POST');assert.equal(headers.get('authorization'),'Bearer fictional-token');assert.equal(headers.get('content-type'),'application/json');assert.ok(init.signal);requests.push({path:url.pathname,body});
   try{
    if(url.pathname==='/rest/v1/rpc/game9k_list_notifications'){
     const rows=(await db.query(`select id,title,body,to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') created_at,case when read_at is null then null else to_char(read_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end read_at from public.game9k_list_notifications($1,$2,$3,$4,$5)`,[body.p_expected_user_id,body.p_unread_only,body.p_before_created_at,body.p_before_id,body.p_limit])).rows;
     return Response.json(rows);
    }
    if(url.pathname==='/rest/v1/rpc/game9k_mark_notification_read'){
     const result=await db.query('select public.game9k_mark_notification_read($1,$2) result',[body.p_id,body.p_expected_user_id]);return Response.json(result.rows[0].result);
    }
    throw Error('unexpected endpoint');
   }catch(error){return Response.json({message:'fictional RPC failure',code:'P0001'},{status:400})}
  };
  const client=createClient('https://project.invalid','fictional-key',{accessToken:async()=> 'fictional-token',global:{fetch:transport}});
  const states=[],inbox=createNotificationInbox({fetchPage:createNotificationRpcFetcher(client),onState:s=>states.push(s)});
  inbox.setSession(a);assert.equal(await inbox.load(),true);assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).rows.length,8);
  assert.deepEqual(requests[0].body,{p_expected_user_id:a,p_unread_only:false,p_before_created_at:null,p_before_id:null,p_limit:8});
  const first=states.at(-1).rows,tail=first.at(-1);assert.match(tail.created_at,/\.12345[01]Z$/);
  assert.equal(await inbox.next(),true);assert.equal(states.at(-1).rows.length,2);assert.equal(requests[1].body.p_before_created_at,tail.created_at);assert.equal(requests[1].body.p_before_id,tail.id);assert.equal(new Set([...first,...states.at(-1).rows].map(row=>row.id)).size,10);
  const mark=createNotificationMarkRead(client),signal=new AbortController().signal;
  assert.equal(await mark({id:tail.id,userId:a,signal}),'marked');assert.deepEqual(requests.at(-1).body,{p_id:tail.id,p_expected_user_id:a});
  assert.equal(await mark({id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',userId:a,signal}),'not-found-or-not-owned');
  inbox.setFilter(true);await inbox.load();assert.ok(states.at(-1).rows.every(row=>row.id!==tail.id&&row.read_at===null));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[b]);await inbox.refresh();assert.equal(states.at(-1).status,'error');assert.deepEqual(states.at(-1).rows,[]);assert.equal(await mark({id:tail.id,userId:a,signal}),'unknown');
  inbox.setSession(b);await inbox.load();assert.deepEqual(states.at(-1).rows.map(row=>row.title),['Other']);inbox.dispose();
 }finally{await db.close()}
});
test('installed SDK transports cancel stale inbox reads without retrying them',{timeout:10000},async()=>{
 const started=[],states=[];let notify;const requestSeen=new Promise(resolve=>{notify=resolve});
 const transport=(input,init)=>{
  const url=new URL(typeof input==='string'?input:input.url);assert.equal(url.origin,'https://project.invalid');assert.equal(url.pathname,'/rest/v1/rpc/game9k_list_notifications');
  const body=JSON.parse(init.body);started.push({body,signal:init.signal});notify();
  return new Promise((resolve,reject)=>{if(init.signal.aborted)return reject(Object.assign(Error('fictional abort'),{name:'AbortError'}));init.signal.addEventListener('abort',()=>reject(Object.assign(Error('fictional abort'),{name:'AbortError'})),{once:true})});
 };
 const client=createClient('https://project.invalid','fictional-key',{accessToken:async()=> 'fictional-token',global:{fetch:transport}});
 const inbox=createNotificationInbox({fetchPage:createNotificationRpcFetcher(client),onState:s=>states.push(s)});
 try{
  inbox.setSession(a);const pending=inbox.load();await requestSeen;inbox.setSession(b);await pending;
  assert.equal(started.length,1);assert.equal(started[0].body.p_expected_user_id,a);assert.equal(started[0].signal.aborted,true);assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[]});
 }finally{inbox.dispose()}
});
test('installed SDK reports an uncertain write response without automatic retry',{timeout:10000},async()=>{
 let writes=0;const transport=async(input,init)=>{
  const url=new URL(typeof input==='string'?input:input.url);assert.equal(url.origin,'https://project.invalid');assert.equal(url.pathname,'/rest/v1/rpc/game9k_mark_notification_read');assert.equal(init.method,'POST');writes++;
  // Simulate a write reaching the server but a broken response: no assertion
  // can determine whether a real remote transaction committed.
  throw Error('fictional connection loss');
 };
 const client=createClient('https://project.invalid','fictional-key',{accessToken:async()=> 'fictional-token',global:{fetch:transport}});
 const mark=createNotificationMarkRead(client,{timeoutMs:1000});
 assert.equal(await mark({userId:a,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',signal:new AbortController().signal}),'unknown');assert.equal(writes,1);
});
test('already dispatched SDK write may finish after account switch but its result stays hidden',{timeout:10000},async()=>{
 const {createNotificationMarkController}=require('../lib/account-notification-mark-controller');
 const states=[];let notify,release,finished,writes=0,committed=false,signal;
 const started=new Promise(resolve=>{notify=resolve}),done=new Promise(resolve=>{finished=resolve});
 const transport=async(input,init)=>{
  const url=new URL(typeof input==='string'?input:input.url);assert.equal(url.origin,'https://project.invalid');assert.equal(url.pathname,'/rest/v1/rpc/game9k_mark_notification_read');assert.equal(JSON.parse(init.body).p_expected_user_id,a);writes++;signal=init.signal;notify();
  // Server-side work ignores the client's abort, modeling an operation that
  // already arrived. A real server may instead roll back or fail.
  await new Promise(resolve=>{release=resolve});committed=true;finished();return Response.json(true);
 };
 const client=createClient('https://project.invalid','fictional-key',{accessToken:async()=> 'fictional-token',global:{fetch:transport}});
 const controller=createNotificationMarkController({markRead:createNotificationMarkRead(client),onState:s=>states.push(s)});
 try{
  controller.setSession(a);const pending=controller.mark('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');await started;controller.setSession(b);assert.equal(await pending,true);assert.equal(signal.aborted,true);assert.deepEqual(states.at(-1),{status:'idle',userId:null,id:null});
  release();await done;await new Promise(resolve=>setImmediate(resolve));assert.equal(committed,true);assert.equal(writes,1);assert.deepEqual(states.at(-1),{status:'idle',userId:null,id:null});
 }finally{release?.();controller.dispose()}
});

test('invalid notification cursors never reach the installed SDK transport',{timeout:10000},async()=>{
 let calls=0,body;const transport=async(input,init)=>{calls++;body=JSON.parse(init.body);return Response.json([])};
 const client=createClient('https://project.invalid','fictional-key',{accessToken:async()=> 'fictional-token',global:{fetch:transport}}),fetchPage=createNotificationRpcFetcher(client),signal=new AbortController().signal;
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',timestamp='2026-01-01T00:00:00.123456Z';
 assert.throws(()=>fetchPage({userId:a,unreadOnly:false,cursor:{id,createdAt:'2026-02-30T00:00:00Z'},signal}),/Invalid notification request/);
 assert.throws(()=>fetchPage({userId:a,unreadOnly:false,cursor:{id:'bad',createdAt:timestamp},signal}),/Invalid notification request/);
 const canceled=new AbortController();canceled.abort();assert.throws(()=>fetchPage({userId:a,unreadOnly:false,cursor:null,signal:canceled.signal}),/Invalid notification request/);assert.equal(calls,0);
 let count=0;const cursor={id,get createdAt(){return ++count===1?timestamp:'private invalid'}};
 const response=await fetchPage({userId:a,unreadOnly:true,cursor,signal});assert.equal(response.error,null);assert.equal(calls,1);assert.equal(count,1);assert.equal(body.p_before_created_at,timestamp);assert.equal(body.p_before_id,id);
});
