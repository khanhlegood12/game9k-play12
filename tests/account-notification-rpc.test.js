'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createNotificationRpcFetcher}=require('../lib/account-notification-rpc');
test('draft RPC adapter forwards opaque timestamp cursor and abort signal without user ID',async()=>{
 let captured;const controller=new AbortController(),result={data:[],error:null};
 const fetch=createNotificationRpcFetcher({rpc:(name,args)=>({abortSignal:signal=>{captured={name,args,signal};return Promise.resolve(result)}})});
 const cursor={createdAt:'2026-01-01T00:00:00.123456+00:00',id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
 assert.equal(await fetch({userId:'local-only',unreadOnly:true,cursor,signal:controller.signal}),result);
 assert.deepEqual(captured.args,{p_unread_only:true,p_before_created_at:cursor.createdAt,p_before_id:cursor.id,p_limit:8});assert.equal(captured.name,'game9k_list_notifications');assert.equal(captured.signal,controller.signal);
 await fetch({unreadOnly:false,cursor:null,signal:controller.signal});assert.equal(captured.args.p_before_id,null);assert.equal(captured.args.p_before_created_at,null);
});
test('draft RPC adapter rejects unsupported client and incomplete cursor',()=>{
 assert.throws(()=>createNotificationRpcFetcher(null));
 const fetch=createNotificationRpcFetcher({rpc:()=>({})});assert.throws(()=>fetch({unreadOnly:true,cursor:{id:'a'},signal:new AbortController().signal}));assert.throws(()=>fetch({unreadOnly:true,cursor:null,signal:new AbortController().signal}));
});
