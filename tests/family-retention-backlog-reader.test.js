'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFamilyRetentionBacklog}=require('../lib/family-retention-backlog');
const sig=()=>new AbortController().signal;
const good={cutoff_at:'2025-03-01T00:30:00.123456Z',history_before:'2024-12-01',history_at_least:3,history_capped:false,invitations_at_least:1000,invitations_capped:true,unlink_challenges_at_least:4,unlink_challenges_capped:false,invite_quotas_at_least:2,invite_quotas_capped:false};
test('validates exact aggregate fields and only returns a point-in-time observation',async()=>{
 let called;const client={rpc:(name,args)=>{called={name,args};return {abortSignal:async()=>({data:good,error:null})}}};
 const result=await readFamilyRetentionBacklog({client,signal:sig()});assert.deepEqual(called,{name:'game9k_retention_backlog',args:{}});
 assert.deepEqual(result,{status:'observed',cutoffAt:good.cutoff_at,historyBefore:good.history_before,historyAtLeast:3,historyCapped:false,invitationsAtLeast:1000,invitationsCapped:true,unlinkChallengesAtLeast:4,unlinkChallengesCapped:false,inviteQuotasAtLeast:2,inviteQuotasCapped:false});assert.ok(Object.isFrozen(result));
});
test('malformed, oversized, extra-sensitive-field and transport responses are unavailable',async()=>{
 for(const data of [{...good,invite_quotas_at_least:1001},Object.fromEntries(Object.entries(good).filter(([k])=>k!=='invite_quotas_capped')),null,[],{...good,history_at_least:-1},{...good,history_at_least:1001},{...good,history_at_least:'3'},{...good,history_capped:true},{...good,invitations_capped:1},{...good,unlink_challenges_at_least:1001},{...good,unlink_challenges_at_least:1,unlink_challenges_capped:true},{...good,unlink_challenges_capped:'false'},Object.fromEntries(Object.entries(good).filter(([k])=>k!=='unlink_challenges_at_least')),{...good,user:'sensitive'},{...good,cutoff_at:'invalid'},{...good,cutoff_at:'2025-02-30T00:30:00.123456Z'},{...good,history_before:'2025-01-01'}]){
  const client={rpc:()=>({abortSignal:async()=>({data,error:null})})};assert.deepEqual(await readFamilyRetentionBacklog({client,signal:sig()}),{status:'unavailable'});
 }
 const client={rpc:()=>({abortSignal:async()=>({data:good,error:{message:'secret'}})})};assert.deepEqual(await readFamilyRetentionBacklog({client,signal:sig()}),{status:'unavailable'});
});
test('abort and timeout suppress late results even when transport ignores signals',async()=>{
 let resolve,remote;const client={rpc:()=>({abortSignal:signal=>{remote=signal;return new Promise(r=>resolve=r)}})};
 const c=new AbortController(),pending=readFamilyRetentionBacklog({client,signal:c.signal});c.abort();assert.deepEqual(await pending,{status:'unavailable'});assert.equal(remote.aborted,true);resolve({data:good});
 assert.deepEqual(await readFamilyRetentionBacklog({client,signal:sig(),timeoutMs:50}),{status:'unavailable'});assert.equal(remote.aborted,true);resolve({data:good});
});
test('aborted inputs, browser use and synchronous abort fail closed',async()=>{
 let calls=0;const client={rpc:()=>{calls++;throw Error('private')}};const c=new AbortController();c.abort();assert.deepEqual(await readFamilyRetentionBacklog({client,signal:c.signal}),{status:'unavailable'});assert.equal(calls,0);
 const old=global.window;try{global.window={};await assert.rejects(readFamilyRetentionBacklog({client,signal:sig()}),/Retention unavailable/)}finally{if(old===undefined)delete global.window;else global.window=old}
 const x=new AbortController();const weird={rpc:()=>{x.abort();return {abortSignal:async()=>({data:good})}}};assert.deepEqual(await readFamilyRetentionBacklog({client:weird,signal:x.signal}),{status:'unavailable'});
});
test('installed Supabase builder sends only the expected RPC to mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');let captured;const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{captured={url:String(url),method:opts.method,body:JSON.parse(opts.body)};return Response.json(good)}}});
 assert.equal((await readFamilyRetentionBacklog({client,signal:sig()})).status,'observed');assert.deepEqual(captured,{url:'https://project.invalid/rest/v1/rpc/game9k_retention_backlog',method:'POST',body:{}});
});
