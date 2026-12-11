'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createNotificationRpcFetcher}=require('../lib/account-notification-rpc');
const userId='11111111-1111-4111-8111-111111111111';
test('draft RPC adapter forwards expected user, opaque timestamp cursor and abort signal',async()=>{
 let captured;const controller=new AbortController(),result={data:[],error:null};
 const fetch=createNotificationRpcFetcher({rpc:(name,args)=>({abortSignal:signal=>{captured={name,args,signal};return Promise.resolve(result)}})});
 const cursor={createdAt:'2026-01-01T00:00:00.123456+00:00',id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
 assert.equal(await fetch({userId,unreadOnly:true,cursor,signal:controller.signal}),result);
 assert.deepEqual(captured.args,{p_expected_user_id:userId,p_unread_only:true,p_before_created_at:cursor.createdAt,p_before_id:cursor.id,p_limit:8});assert.equal(captured.name,'game9k_list_notifications');assert.equal(captured.signal,controller.signal);
 await fetch({userId,unreadOnly:false,cursor:null,signal:controller.signal});assert.equal(captured.args.p_before_id,null);assert.equal(captured.args.p_before_created_at,null);
});
test('draft RPC adapter rejects unsupported client and incomplete cursor',()=>{
 assert.throws(()=>createNotificationRpcFetcher(null));
 const fetch=createNotificationRpcFetcher({rpc:()=>({})});assert.throws(()=>fetch({userId:'invalid',unreadOnly:true,cursor:null,signal:new AbortController().signal}));assert.throws(()=>fetch({userId,unreadOnly:true,cursor:{id:'a'},signal:new AbortController().signal}));assert.throws(()=>fetch({userId,unreadOnly:true,cursor:null,signal:new AbortController().signal}));
});


test('adapter validates the captured cursor and rejects malformed or aborted input before RPC',()=>{
 let calls=0,captured;const fetch=createNotificationRpcFetcher({rpc:(name,args)=>{calls++;captured=args;return {abortSignal:()=>({data:[]})}}});
 const signal=new AbortController().signal,id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',time='2026-01-01T00:00:00.123456+00:00';
 for(const cursor of [{createdAt:'2026-02-30T00:00:00Z',id},{createdAt:time,id:'bad'},{createdAt:time},{createdAt:'bad',id},undefined]){
  assert.throws(()=>fetch({userId,unreadOnly:false,cursor,signal}),{message:'Invalid notification request'});
 }
 const aborted=new AbortController();aborted.abort();assert.throws(()=>fetch({userId,unreadOnly:false,cursor:null,signal:aborted.signal}),{message:'Invalid notification request'});
 for(const request of [null,{get userId(){throw Error('private')}},{userId,unreadOnly:false,cursor:{get createdAt(){throw Error('private')},id},signal},{userId,unreadOnly:false,cursor:null,signal:{aborted:false}}])assert.throws(()=>fetch(request),{message:'Invalid notification request'});
 assert.equal(calls,0);let times=0,ids=0;const changing={get createdAt(){return ++times===1?time:'bad'},get id(){return ++ids===1?id:'bad'}};
 fetch({userId,unreadOnly:true,cursor:changing,signal});assert.equal(times,1);assert.equal(ids,1);assert.equal(captured.p_before_created_at,time);assert.equal(captured.p_before_id,id);assert.equal(calls,1);
});
