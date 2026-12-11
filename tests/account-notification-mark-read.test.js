'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createNotificationMarkRead}=require('../lib/account-notification-mark-read');
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',userId='11111111-1111-4111-8111-111111111111';
test('mark-read draft forwards notification and expected user IDs, interpreting exact booleans',async()=>{
 let captured,reply={data:true,error:null};const controller=new AbortController();
 const mark=createNotificationMarkRead({rpc:(name,args)=>({abortSignal:signal=>{captured={name,args,signal};return Promise.resolve(reply)}})});
 assert.equal(await mark({id,userId,signal:controller.signal}),'marked');assert.equal(captured.name,'game9k_mark_notification_read');assert.deepEqual(captured.args,{p_id:id,p_expected_user_id:userId});assert.ok(captured.signal instanceof AbortSignal);
 reply={data:false,error:null};assert.equal(await mark({id,userId,signal:controller.signal}),'not-found-or-not-owned');
 for(const result of [null,{data:null},{data:'true'},{data:1},{data:true,error:{message:'sensitive'}}]){reply=result;assert.equal(await mark({id,userId,signal:controller.signal}),'unknown')}
});
test('mark-read aborts and failures are unknown, not confirmation of rollback',async()=>{
 let resolve,calls=0,started;const seen=new Promise(r=>{started=r}),controller=new AbortController();
 const mark=createNotificationMarkRead({rpc:()=>{calls++;return {abortSignal:()=>new Promise(r=>{resolve=r;started()})}}});
 const pending=mark({id,userId,signal:controller.signal});await seen;controller.abort();assert.equal(await pending,'unknown');resolve({data:true,error:null});
 assert.equal(await mark({id,userId,signal:controller.signal}),'unknown');assert.equal(calls,1);
 const broken=createNotificationMarkRead({rpc:()=>{throw Error('private')}});assert.equal(await broken({id,userId,signal:new AbortController().signal}),'unknown');
 const invalid=createNotificationMarkRead({rpc:()=>({})});assert.equal(await invalid({id,userId,signal:new AbortController().signal}),'unknown');
 await assert.rejects(mark({id:'bad',userId,signal:new AbortController().signal}));await assert.rejects(mark({id,userId,signal:null}));assert.throws(()=>createNotificationMarkRead(null));
});

test('deadline bounds wait even if transport ignores cancellation; no retry',async()=>{
 let calls=0,captured,resolve;const mark=createNotificationMarkRead({rpc:()=>{calls++;return {abortSignal:signal=>{captured=signal;return new Promise(r=>{resolve=r})}}}},{timeoutMs:20});
 assert.equal(await mark({id,userId,signal:new AbortController().signal}),'unknown');assert.equal(calls,1);assert.equal(captured.aborted,true);resolve({data:true,error:null});
 assert.throws(()=>createNotificationMarkRead({rpc(){}},{timeoutMs:0}));
});
