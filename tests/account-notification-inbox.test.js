'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createNotificationInbox}=require('../lib/account-notification-inbox');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
function page(start=0,count=8){return Array.from({length:count},(_,i)=>({id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(999-start-i).padStart(12,'0')}`,title:'Notice',body:'',created_at:'2026-01-01T00:00:00.123456Z',read_at:null}))}
test('session and filter changes cancel stale reads and reset navigation',async()=>{
 const states=[],pending=[];const inbox=createNotificationInbox({onState:s=>states.push(s),fetchPage:req=>new Promise(resolve=>pending.push({req,resolve}))});
 inbox.setSession(a);const old=inbox.load();await Promise.resolve();inbox.setSession(b);assert.equal(pending[0].req.signal.aborted,true);
 const fresh=inbox.load();await Promise.resolve();pending[0].resolve({data:page()});pending[1].resolve({data:page(0,1)});await Promise.all([old,fresh]);
 assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).userId,b);assert.equal(states.at(-1).page,1);
 inbox.setFilter(true);assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[]});const filtered=inbox.load();await Promise.resolve();assert.equal(pending[2].req.unreadOnly,true);assert.equal(pending[2].req.cursor,null);pending[2].resolve({data:page(0,1)});await filtered;
 inbox.setSession(b);assert.equal(states.at(-1).status,'idle');const reset=inbox.load();await Promise.resolve();assert.equal(pending[3].req.unreadOnly,false);pending[3].resolve({data:[]});await reset;inbox.dispose();
});
test('navigation uses captured validated rows, not UI mutations or stale pages',async()=>{
 const states=[],requests=[];const inbox=createNotificationInbox({onState:s=>{states.push(s);if(s.status==='ready' && s.page===1)s.rows[7].id='invalid'},fetchPage:async req=>{requests.push(req);return {data:req.cursor?page(8,2):page()}}});
 inbox.setSession(a);await inbox.load();assert.equal(states.at(-1).canNext,true);assert.equal(await inbox.next(),true);assert.equal(requests[1].cursor.id,page()[7].id);assert.equal(states.at(-1).page,2);assert.equal(states.at(-1).canNext,false);assert.equal(await inbox.next(),false);
 assert.equal(await inbox.back(),true);assert.equal(states.at(-1).page,1);assert.equal(requests[2].cursor,null);inbox.dispose();assert.equal(await inbox.load(),false);
});
test('invalid session input clears state and cancels prior request',async()=>{
 const states=[];let complete,signal;
 const inbox=createNotificationInbox({onState:s=>states.push(s),fetchPage:p=>{signal=p.signal;return new Promise(r=>{complete=r})}});
 inbox.setSession(a);const old=inbox.load();await Promise.resolve();assert.throws(()=>inbox.setSession('invalid'),/Invalid session/);assert.equal(signal.aborted,true);assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[]});complete({data:page()});await old;assert.equal(states.at(-1).status,'idle');assert.equal(await inbox.load(),false);inbox.dispose();
});
test('page failure is not an empty inbox and supports explicit retry or back',async()=>{
 const states=[],requests=[];let fail=true;
 const inbox=createNotificationInbox({onState:s=>states.push(s),fetchPage:async req=>{
  requests.push(req);if(req.cursor && fail)return {data:null,error:{message:'private'}};
  return {data:req.cursor?page(8,2):page()};
 }});
 inbox.setSession(a);await inbox.load();assert.equal(states.at(-1).status,'ready');assert.equal(await inbox.next(),true);
 assert.deepEqual(states.at(-1),{status:'error',userId:a,rows:[]});assert.equal(await inbox.next(),false);
 fail=false;await inbox.load();assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).page,2);assert.equal(states.at(-1).rows.length,2);
 assert.equal(await inbox.back(),true);assert.equal(states.at(-1).page,1);assert.equal(requests.at(-1).cursor,null);inbox.dispose();
});
test('same-account session refresh and overlapping loads cannot revive old data',async()=>{
 const states=[],pending=[];const inbox=createNotificationInbox({onState:s=>states.push(s),fetchPage:req=>new Promise(resolve=>pending.push({req,resolve}))});
 inbox.setSession(a);const first=inbox.load();await Promise.resolve();const second=inbox.load();await Promise.resolve();assert.equal(pending[0].req.signal.aborted,true);
 inbox.setSession(a);assert.equal(pending[1].req.signal.aborted,true);const current=inbox.load();await Promise.resolve();
 pending[2].resolve({data:[{...page()[0],title:'Current'}]});await current;
 pending[0].resolve({data:[{...page()[0],title:'Old'}]});pending[1].resolve({data:[{...page()[0],title:'Older session'}]});await Promise.all([first,second]);
 assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).rows[0].title,'Current');assert.equal(states.at(-1).page,1);inbox.dispose();
});
test('a synchronous account switch during loading stops the old transport before it starts',async()=>{
 const states=[],requests=[];let inbox,switched=false;
 inbox=createNotificationInbox({onState:state=>{states.push(state);if(state.status==='loading' && !switched){switched=true;inbox.setSession(b)}},fetchPage:async req=>{requests.push(req);return {data:page(0,1)}}});
 inbox.setSession(a);assert.equal(await inbox.load(),true);assert.equal(requests.length,0);assert.deepEqual(states.at(-1),{status:'idle',userId:null,rows:[]});
 assert.equal(await inbox.load(),true);assert.equal(requests.length,1);assert.equal(requests[0].userId,b);assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).userId,b);inbox.dispose();
});

test('refresh restarts at head, preserves filter, and cancels an old page read',async()=>{
 const states=[],pending=[];const inbox=createNotificationInbox({onState:s=>states.push(s),fetchPage:req=>new Promise(resolve=>pending.push({req,resolve}))});
 inbox.setSession(a);inbox.setFilter(true);let first=inbox.load();await Promise.resolve();pending[0].resolve({data:page()});await first;
 const next=inbox.next();await Promise.resolve();assert.ok(pending[1].req.cursor);const refreshed=inbox.refresh();await Promise.resolve();
 assert.equal(pending[1].req.signal.aborted,true);assert.equal(pending[2].req.cursor,null);assert.equal(pending[2].req.unreadOnly,true);
 pending[2].resolve({data:page(0,2)});await refreshed;pending[1].resolve({data:page(8,1)});await next;
 assert.equal(states.at(-1).status,'ready');assert.equal(states.at(-1).page,1);assert.equal(states.at(-1).rows.length,2);assert.equal(states.at(-1).unreadOnly,true);assert.equal(await inbox.back(),false);inbox.dispose();assert.equal(await inbox.refresh(),false);
});
test('refresh does not dispatch after synchronous session switch, dispose, or nested load',async()=>{
 for(const action of ['switch','dispose','load']){
  const states=[],requests=[];let inbox,armed=false,nested;
  inbox=createNotificationInbox({onState:s=>{states.push(s);if(armed&&s.status==='idle'){armed=false;if(action==='switch')inbox.setSession(b);else if(action==='dispose')inbox.dispose();else nested=inbox.load()}},fetchPage:async req=>{requests.push(req);return {data:page(0,1)}}});
  inbox.setSession(a);await inbox.load();armed=true;assert.equal(await inbox.refresh(),false,action);if(nested)await nested;
  assert.equal(requests.length,action==='load'?2:1,action);if(action==='switch'){assert.equal(await inbox.load(),true);assert.equal(requests.at(-1).userId,b)}
  inbox.dispose();
 }
});
test('refresh after a page error restarts at head rather than retrying the failed cursor',async()=>{
 const states=[],requests=[];let fail=true;
 const inbox=createNotificationInbox({onState:s=>states.push(s),fetchPage:async req=>{requests.push(req);return req.cursor&&fail?{error:{message:'private'},data:null}:{data:req.cursor?page(8,1):page()}}});
 inbox.setSession(a);await inbox.load();await inbox.next();assert.equal(states.at(-1).status,'error');assert.ok(requests.at(-1).cursor);
 fail=false;assert.equal(await inbox.refresh(),true);assert.equal(requests.at(-1).cursor,null);assert.equal(states.at(-1).page,1);assert.equal(states.at(-1).rows.length,8);assert.equal(await inbox.back(),false);inbox.dispose();
});
