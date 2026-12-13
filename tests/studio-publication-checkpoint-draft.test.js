'use strict';
// Synthetic RPC client only; no network, service role or Supabase connection.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createStudioPublicationCheckpointDraft:create}=require('../lib/studio-publication-checkpoint-draft');
const {fixture}=require('./helpers/fictional-github-evidence');
const adminId='33333333-3333-4333-8333-333333333333';
const subKeys=['id','studio_user_id','studio_profile_id','status','studio_name','titolo','url','img','desc','categoria'],detailKeys=['submission_id','review_revision','category_reviewed','reviewed_category_name','proposed_category','language','local_description'];
function input(){const f=fixture(),pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));return {adminId,submission:pick(f.submission,subKeys),details:pick(f.details,detailKeys),expectedReviewRevision:f.expectedReviewRevision}}
function mock(result={data:true,error:null}){const calls=[];return {calls,rpc:(name,args)=>{const item={name,args};calls.push(item);return {abortSignal(signal){item.signal=signal;return this},then(resolve){resolve(result)}}}}}
test('typed checkpoint sends exactly one fenced authenticated RPC',async()=>{
 const client=mock(),controller=new AbortController(),checkpoint=create({client,current:()=>true,signal:controller.signal}),value=input();assert.equal(await checkpoint(value),true);assert.equal(client.calls.length,1);
 assert.deepEqual(client.calls[0],{name:'game9k_publication_checkpoint_draft',args:{p_expected_admin:adminId,p_submission:value.submission.id,p_expected_revision:value.expectedReviewRevision,p_submission_snapshot:value.submission,p_details_snapshot:value.details},signal:controller.signal});
});
test('malformed snapshots and stale context fail before dispatch',async()=>{
 for(const change of [x=>delete x.details.language,x=>x.submission.extra=1,x=>x.adminId='bad',x=>x.submission.status='pr_open',x=>x.details.review_revision=x.adminId,x=>x.details.category_reviewed=false,x=>x.submission.img={url:'x'},x=>Object.defineProperty(x.details,'language',{enumerable:true,get(){return 'vi'}})]){
  const client=mock(),value=input();change(value);assert.equal(await create({client,current:()=>true})(value),false);assert.equal(client.calls.length,0);
 }
 const controller=new AbortController();controller.abort();const client=mock();assert.equal(await create({client,current:()=>true,signal:controller.signal})(input()),false);assert.equal(client.calls.length,0);
});
test('RPC errors, non-boolean results and session loss fail closed',async()=>{
 for(const result of [{data:true,error:{message:'denied'}},{data:false,error:null},{data:'true',error:null},{data:true},{data:null,error:null},null])assert.equal(await create({client:mock(result),current:()=>true})(input()),false);
 let current=true,resolve;const client={rpc:()=>({abortSignal(){return this},then(r){resolve=r}})};const checkpoint=create({client,current:()=>current}),promise=checkpoint(input());await new Promise(r=>setImmediate(r));current=false;resolve({data:true,error:null});assert.equal(await promise,false);
 const throwing={rpc(){throw Error('private')}};assert.equal(await create({client:throwing,current:()=>true})(input()),false);
});
