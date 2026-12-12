'use strict';
// Unit-only prototype: no real Supabase traffic or persistent client storage.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {captureRoundRequest,createRoundOnceDraft}=require('../lib/funding-round-once-draft');
const admin='11111111-1111-4111-8111-111111111111',key='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const value={adminId:admin,requestId:key,studioName:'Studio',gameTitle:'Game',version:'v1',description:'Draft',status:'open'};
const ok=data=>({status:200,error:null,data});
const clientFor=handler=>({rpc:(name,args)=>({abortSignal:signal=>handler(name,args,signal)})});
test('capture copies and freezes exact content with bounded validation',()=>{
 const input={...value},capture=captureRoundRequest(input);input.description='Other';assert.equal(capture.description,'Draft');assert.ok(Object.isFrozen(capture));
 for(const changed of [{adminId:'no'},{requestId:null},{studioName:''},{gameTitle:'\n '},{version:'a'.repeat(121)},{description:'😀'.repeat(3001)},{description:'\ud800'},{description:'\udc00'},{description:'x\ud800x'},{status:'unknown'}])assert.throws(()=>captureRoundRequest({...value,...changed}),/unavailable/);
 assert.equal(captureRoundRequest({...value,description:'😀'.repeat(3000)}).description.length,6000);
});
test('dispatch uses the exact captured request and does not retry on an unconfirmed result',async()=>{
 let calls=0,seen;const c=clientFor((name,args)=>{calls++;seen={name,args};return Promise.resolve(ok(id))}),captured=captureRoundRequest(value);
 assert.deepEqual(await createRoundOnceDraft(c,captured,new AbortController().signal,()=>true),{status:'confirmed',id});assert.equal(calls,1);assert.deepEqual(seen,{name:'game9k_create_funding_round_once',args:{p_expected_admin_id:admin,p_request_id:key,p_studio_name:'Studio',p_game_title:'Game',p_version:'v1',p_description:'Draft',p_status:'open'}});
 const mutable={...value};const queued=createRoundOnceDraft(c,mutable,new AbortController().signal,()=>true);mutable.description='Changed after click';assert.deepEqual(await queued,{status:'confirmed',id});assert.equal(seen.args.p_description,'Draft');assert.equal(calls,2);
 for(const result of [null,{data:id,error:null,status:500},ok('not-a-uuid'),{data:id,status:200},ok(null)])assert.deepEqual(await createRoundOnceDraft(clientFor(()=>Promise.resolve(result)),captured,new AbortController().signal,()=>true),{status:'unknown'});
});
test('abort, delayed response and identity change cannot leak a stale result or dispatch automatically',async()=>{
 let calls=0,resolve;const c=clientFor(()=>{calls++;return new Promise(r=>resolve=r)}),controller=new AbortController();const pending=createRoundOnceDraft(c,value,controller.signal,()=>true);await Promise.resolve();controller.abort();assert.deepEqual(await pending,{status:'unknown'});resolve(ok(id));await new Promise(r=>setImmediate(r));assert.equal(calls,1);
 let current=true;const stale=createRoundOnceDraft(c,value,new AbortController().signal,()=>current);await Promise.resolve();current=false;resolve(ok(id));assert.deepEqual(await stale,{status:'stale'});assert.equal(calls,2);
 let epoch=0;const observed=epoch;const notSent=createRoundOnceDraft(c,value,new AbortController().signal,()=>epoch===observed);epoch++;epoch++;assert.deepEqual(await notSent,{status:'stale'});assert.equal(calls,2);
 const aborted=new AbortController();aborted.abort();assert.deepEqual(await createRoundOnceDraft(c,value,aborted.signal,()=>true),{status:'unavailable'});assert.deepEqual(await createRoundOnceDraft(c,{...value,requestId:'bad'},new AbortController().signal,()=>true),{status:'unavailable'});assert.deepEqual(await createRoundOnceDraft({get rpc(){throw Error('private detail')}},value,new AbortController().signal,()=>true),{status:'unavailable'});assert.deepEqual(await createRoundOnceDraft(c,value,new AbortController().signal,()=>{throw Error('private detail')}),{status:'stale'});assert.equal(calls,2);
});
