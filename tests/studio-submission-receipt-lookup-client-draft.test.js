'use strict';
// Fake RPC only; listing is never evidence that an absent write failed.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createStudioReceiptLookupDraft:create}=require('../lib/studio-submission-receipt-lookup-draft');
const owner='11111111-1111-4111-8111-111111111111',request='aaaaaaaa-aaaa-4aaa-8aaa-000000000001',id='bbbbbbbb-bbbb-4bbb-8bbb-000000000001';
const receipt=()=>({request_id:request,submission_id:id,created_at:'2026-01-01T00:00:00+00:00',state:'recorded',title:'Game'});
function client(value){let calls=0;return {get calls(){return calls},rpc(name,args){calls++;assert.equal(name,'game9k_recent_submission_receipts_draft');assert.deepEqual(args,{p_expected_user:owner});return {abortSignal(){return Promise.resolve(value)}}}}}
test('returns only an observation, including an empty or truncated list',async()=>{
 for(const data of [{items:[],has_more:false},{items:[receipt()],has_more:true}]){const c=client({data,error:null}),result=await create({client:c,current:()=>true})(owner);assert.equal(result.state,'observed');assert.equal(result.items.length,data.items.length);assert.equal(result.hasMore,data.has_more);assert.equal(c.calls,1)}
});
test('malformed, oversized, duplicated or unsafe responses fail closed',async()=>{
 const invalid=[{items:[{...receipt(),title:'x'.repeat(121)}],has_more:false},{items:[{...receipt(),state:'deleted'}],has_more:false},{items:[{...receipt(),state:'unavailable',title:null}],has_more:false},{items:[{...receipt(),created_at:'bad'}],has_more:false},{items:[receipt(),receipt()],has_more:false},{items:Array.from({length:21},receipt),has_more:true},{items:[{...receipt(),private_description:'secret'}],has_more:false},{items:[],has_more:'false'}];
 for(const data of invalid)assert.deepEqual(await create({client:client({data,error:null}),current:()=>true})(owner),{state:'unavailable'});
 for(const result of [null,{data:{items:[],has_more:false}},{data:{items:[],has_more:false},error:{message:'private'}},{data:null,error:null}])assert.deepEqual(await create({client:client(result),current:()=>true})(owner),{state:'unavailable'});
});
test('session changes, cancellations and timeouts cannot return stale results',async()=>{
 const c=client({data:{items:[],has_more:false},error:null});assert.deepEqual(await create({client:c,current:()=>false})(owner),{state:'unavailable'});assert.equal(c.calls,0);assert.deepEqual(await create({client:c,current:()=>{throw Error('private')}})(owner),{state:'unavailable'});
 let cancelSignal;const stuck={rpc(){return {abortSignal(signal){cancelSignal=signal;return new Promise(()=>{})}}}},lookup=create({client:stuck,current:()=>true,timeoutMs:50});assert.deepEqual(await lookup(owner),{state:'unavailable'});assert.equal(cancelSignal.aborted,true);
 const controller=new AbortController(),pending=create({client:stuck,current:()=>true,signal:controller.signal})(owner);controller.abort();assert.deepEqual(await pending,{state:'unavailable'});assert.equal(cancelSignal.aborted,true);
});
