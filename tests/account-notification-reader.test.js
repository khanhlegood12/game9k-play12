'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{createNotificationReader}=require('../lib/account-notification-reader');
const row={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Hello',body:'',created_at:'2026-01-01T00:00:00.123456+00:00',read_at:null};
test('reader clears old identity and ignores late responses',async()=>{
 const states=[],pending=[];const reader=createNotificationReader({onState:s=>states.push(s),fetchPage:p=>new Promise(resolve=>pending.push({p,resolve}))});
 const first=reader.load({userId:'first'});await Promise.resolve();const second=reader.load({userId:'second',unreadOnly:true});await Promise.resolve();assert.equal(pending[0].p.signal.aborted,true);assert.deepEqual(states.map(s=>[s.status,s.userId,s.rows.length]),[['loading','first',0],['loading','second',0]]);
 pending[0].resolve({data:[row]});pending[1].resolve({data:[{...row,title:'Second'}]});await Promise.all([first,second]);assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).userId,'second');assert.equal(states.at(-1).rows[0].title,'Second');
 reader.clear();assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[],nextCursor:null});reader.dispose();
});
test('reader treats malformed, failed and timeout responses as unavailable',async()=>{
 for(const fetchPage of [async()=>({data:[{...row,id:'invalid'}]}),async()=>({error:{message:'secret'}}),()=>new Promise(()=>{})]){
  const states=[];const reader=createNotificationReader({fetchPage,onState:s=>states.push(s),timeoutMs:20});await reader.load({userId:'first'});assert.deepEqual(states.at(-1),{status:'error',userId:'first',rows:[],nextCursor:null});reader.dispose();
 }
});
test('clear and disposal prevent stale responses from updating the UI',async()=>{
 let finish;const states=[];const reader=createNotificationReader({onState:s=>states.push(s),fetchPage:()=>new Promise(resolve=>{finish=resolve})});const task=reader.load({userId:'one'});await Promise.resolve();reader.clear();finish({data:[row]});await task;assert.equal(states.at(-1).status,'idle');const before=states.length;reader.dispose();await reader.load({userId:'two'});assert.equal(states.length,before);
});
test('in-flight cursor is detached from later caller mutations',async()=>{
 const states=[];let complete,request;
 const reader=createNotificationReader({onState:s=>states.push(s),fetchPage:p=>{request=p;return new Promise(r=>{complete=r})}});
 const cursor={createdAt:'2026-01-02T00:00:00.123456Z',id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
 const loading=reader.load({userId:'one',cursor});await Promise.resolve();
 cursor.createdAt='2025-01-01T00:00:00Z';cursor.id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 assert.deepEqual(request.cursor,{createdAt:'2026-01-02T00:00:00.123456Z',id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'});assert.ok(Object.isFrozen(request.cursor));
 complete({data:[row]});await loading;assert.equal(states.at(-1).status,'ready');reader.dispose();
});
test('invalid next request clears old rows and cancels an in-flight response',async()=>{
 const states=[];let complete,firstSignal;
 const reader=createNotificationReader({onState:s=>states.push(s),fetchPage:({signal})=>{firstSignal=signal;return new Promise(r=>{complete=r})}});
 const first=reader.load({userId:'old'});await Promise.resolve();
 await assert.rejects(reader.load({userId:''}),/Invalid request/);
 assert.equal(firstSignal.aborted,true);assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[],nextCursor:null});
 complete({data:[row]});await first;assert.equal(states.at(-1).status,'idle');
 const broken={get id(){throw Error('sensitive')},createdAt:'2026-01-01T00:00:00Z'};
 await assert.rejects(reader.load({userId:'new',cursor:broken}),{message:'Invalid request'});
 await assert.rejects(reader.load(null),{message:'Invalid request'});
 await assert.rejects(reader.load({get userId(){throw Error('sensitive')}}),{message:'Invalid request'});assert.equal(states.at(-1).status,'idle');reader.dispose();
});


test('reader rejects a malformed cursor before dispatch and clears prior data',async()=>{
 const states=[];let calls=0;const reader=createNotificationReader({onState:s=>states.push(s),fetchPage:async()=>{calls++;return {data:[row]}}});
 await reader.load({userId:'first'});assert.equal(states.at(-1).status,'ready');
 for(const cursor of [{createdAt:'2026-02-30T00:00:00Z',id:row.id},{createdAt:row.created_at,id:'invalid'}]){
  await assert.rejects(reader.load({userId:'second',cursor}),{message:'Invalid request'});assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[],nextCursor:null});assert.equal(calls,1);
 }
 reader.dispose();
});

test('reader cleans up after caller callback errors without inventing transport failures',async()=>{
 for(const failStatus of ['loading','ready','error']){
  const events=[],calls=[];let fail=true;
  const reader=createNotificationReader({onState:s=>{events.push(s.status);if(fail&&s.status===failStatus)throw Error('UI failed')},fetchPage:async request=>{calls.push(request);return failStatus==='error'?{error:{message:'fictional'}}:{data:[row]}}});
  await assert.rejects(reader.load({userId:'one'}),/UI failed/);assert.deepEqual(events,failStatus==='loading'?['loading']:['loading',failStatus]);
  assert.equal(calls.length,failStatus==='loading'?0:1);if(calls.length)assert.equal(calls[0].signal.aborted,true);
  fail=false;await reader.load({userId:'two'});assert.equal(events.at(-1),failStatus==='error'?'error':'ready');reader.dispose();
 }
});

test('a throwing old callback cannot cancel a nested newer read',async()=>{
 const states=[],requests=[];let reader,nested;
 reader=createNotificationReader({onState:s=>{states.push([s.status,s.userId]);if(s.status==='loading'&&s.userId==='old'){nested=reader.load({userId:'new'});throw Error('old callback')}},fetchPage:async request=>{requests.push(request);return {data:[row]}}});
 await assert.rejects(reader.load({userId:'old'}),/old callback/);await nested;
 assert.equal(requests.length,1);assert.equal(requests[0].userId,'new');assert.deepEqual(states.at(-1),['ready','new']);reader.dispose();
});
