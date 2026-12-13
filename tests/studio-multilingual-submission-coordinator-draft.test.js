'use strict';
// Fully synthetic RPCs. No network, storage, or real users.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createMultilingualSubmissionCoordinatorDraft:create}=require('../lib/studio-multilingual-submission-coordinator-draft');
const owner='11111111-1111-4111-8111-111111111111',request='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const payload=()=>({studio:'Studio',title:'Game',url:'https://example.invalid/game',image:'https://example.invalid/image',english:'English',language:'vi',local:'Tiếng Việt',category:null,proposal:'Word games'});
function client(impl){const calls=[];return {calls,rpc(name,args){calls.push({name,args});return {abortSignal(signal){calls.at(-1).signal=signal;return impl(name,args)}}}}}
const item=(state='recorded')=>({request_id:request,submission_id:state==='recorded'?id:null,created_at:'2026-01-01T00:00:00.000Z',state,title:state==='recorded'?'Game':null});
function setup(impl,extra={}){const rpc=client(impl),c=create({ownerId:owner,client:rpc,randomUUID:()=>request,current:()=>true,getSessionRevision:()=>0,...extra});return{rpc,c}}
test('response loss, observation and explicit exact retry do not create a second request',async()=>{
 let first=true;const s=setup(async(name,args)=>{if(name==='game9k_prepare_multilingual_receipt_by_request')return {data:item(),error:null};if(first){first=false;throw Error('response lost')}return {data:id,error:null}}),p=payload();assert.equal(s.c.prepare(p),true);p.title='Mutated';assert.deepEqual(await s.c.send(),{state:'uncertain'});assert.deepEqual(await s.c.observe(),{state:'observed',submissionId:id,title:'Game'});assert.equal(s.c.inspect().state,'uncertain');assert.equal(s.c.acknowledge(id),false);assert.equal(s.c.prepare(payload()),false);assert.deepEqual(s.rpc.calls.find(c=>c.name==='game9k_prepare_multilingual_receipt_by_request').args,{p_expected_user:owner,p_request_id:request});
 assert.deepEqual(await s.c.send(),{state:'confirmed',submissionId:id});const calls=s.rpc.calls.filter(x=>x.name==='game9k_prepare_multilingual_submission');assert.equal(calls.length,2);assert.deepEqual(calls[0].args,calls[1].args);assert.equal(calls[0].args.p_title,'Game');assert.equal(calls[0].args.p_request_id,request);assert.equal(s.c.acknowledge('bad'),false);assert.equal(s.c.acknowledge(id),true);assert.equal(s.c.inspect().state,'empty');assert.equal(s.c.prepare(payload()),false,'never reuse an ID in the same coordinator');
});
test('missing, deleted or malformed observations never confirm or trigger retries',async()=>{
 for(const [response,expected] of [[null,{state:'inconclusive'}],[item('deleted'),{state:'deleted'}],[item('unavailable'),{state:'unavailable'}],[{...item(),request_id:'44444444-4444-4444-8444-444444444444'},{state:'unavailable'}],[{...item(),title:'leaked',extra:true},{state:'unavailable'}]]){
  const s=setup(async(name)=>name==='game9k_prepare_multilingual_receipt_by_request'?{data:response,error:null}:Promise.reject(Error('uncertain')));assert.equal(s.c.prepare(payload()),true);assert.deepEqual(await s.c.send(),{state:'uncertain'});assert.deepEqual(await s.c.observe(),expected);assert.equal(s.c.inspect().state,'uncertain');assert.equal(s.rpc.calls.filter(c=>c.name==='game9k_prepare_multilingual_submission').length,1);assert.equal(s.c.acknowledge(id),false);
 }
});
test('rejects malformed inputs and keeps English-only or local-language constraints',async()=>{
 for(const change of [p=>p.language='xx',p=>{p.language='en';p.local='twice'},p=>p.local=null,p=>p.english=' ',p=>p.title='\ud800',p=>p.url='https://user:pass@example.invalid/x',p=>p.url='https://example.invalid\\@evil.invalid',p=>p.proposal='\n bad',p=>p.category='puzzle',p=>p.extra='unexpected',p=>Object.defineProperty(p,'title',{enumerable:true,get(){return 'Game'}})]){const s=setup(async()=>{throw Error('not called')}),p=payload();change(p);assert.equal(s.c.prepare(p),false);assert.equal(s.rpc.calls.length,0)}
 for(const lang of ['en','vi','fr']){const s=setup(async()=>({data:id,error:null})),p=payload();p.language=lang;p.local=lang==='en'?null:'Translated';p.category='sports';p.proposal=null;assert.equal(s.c.prepare(p),true);assert.equal((await s.c.send()).state,'confirmed');assert.equal(s.rpc.calls[0].args.p_local,p.local)}
});
test('timeout, cancellation, concurrent calls and session change never confirm',async()=>{
 let resolve;const ac=new AbortController();let current=true;const s=setup(()=>new Promise(r=>{resolve=r}),{signal:ac.signal,current:()=>current});assert.equal(s.c.prepare(payload()),true);const pending=s.c.send();assert.equal(s.c.inspect().state,'sending');assert.deepEqual(await s.c.send(),{state:'unavailable'});assert.equal(s.c.acknowledge(id),false);current=false;resolve({data:id,error:null});assert.deepEqual(await pending,{state:'uncertain'});current=true;assert.equal(s.c.inspect().state,'uncertain');ac.abort();assert.deepEqual(await s.c.send(),{state:'unavailable'});
 const timed=setup(()=>new Promise(()=>{}),{timeoutMs:50});assert.equal(timed.c.prepare(payload()),true);assert.deepEqual(await timed.c.send(),{state:'uncertain'});assert.equal(timed.rpc.calls[0].signal.aborted,true);assert.equal(timed.c.inspect().state,'uncertain');
});
test('late observation cannot attach to a different in-memory request',async()=>{
 let resolve,seq=0;const second='44444444-4444-4444-8444-444444444444';const s=setup(name=>name==='game9k_prepare_multilingual_receipt_by_request'?new Promise(r=>{resolve=r}):Promise.resolve({data:id,error:null}),{randomUUID:()=>seq++?second:request});assert.equal(s.c.prepare(payload()),true);const pending=s.c.observe();assert.equal((await s.c.send()).state,'confirmed');assert.equal(s.c.acknowledge(id),true);assert.equal(s.c.prepare(payload()),true);resolve({data:item(),error:null});assert.deepEqual(await pending,{state:'unavailable'});assert.equal(s.c.inspect().requestId,second);
});

test('only a never-dispatched draft can be explicitly discarded',async()=>{
 let n=0;const s=setup(async()=>{throw Error('lost')},{randomUUID:()=>n++?'55555555-5555-4555-8555-555555555555':request});assert.equal(s.c.discardPrepared(),false);assert.equal(s.c.prepare(payload()),true);assert.equal(s.c.discardPrepared(),true);assert.equal(s.c.inspect().state,'empty');assert.equal(s.c.prepare(payload()),true);assert.deepEqual(await s.c.send(),{state:'uncertain'});assert.equal(s.c.discardPrepared(),false);assert.equal(s.c.inspect().state,'uncertain');
});


test('auth revision fences a transient switch away and back, even for the same owner',async()=>{
 let revision=4,resolve;const s=setup(()=>new Promise(r=>{resolve=r}),{getSessionRevision:()=>revision});assert.equal(s.c.prepare(payload()),true);const pending=s.c.send();revision++;resolve({data:id,error:null});assert.deepEqual(await pending,{state:'uncertain'});assert.deepEqual(s.c.inspect(),{state:'unavailable'});assert.equal(s.c.acknowledge(id),false);assert.equal(s.c.discardPrepared(),false);assert.deepEqual(await s.c.send(),{state:'unavailable'});revision=4;assert.deepEqual(s.c.inspect(),{state:'unavailable'});
 let finish;revision=1;const lookup=setup(()=>new Promise(r=>{finish=r}),{getSessionRevision:()=>revision});assert.equal(lookup.c.prepare(payload()),true);const observed=lookup.c.observe();revision++;finish({data:item(),error:null});assert.deepEqual(await observed,{state:'unavailable'});assert.deepEqual(lookup.c.inspect(),{state:'unavailable'});
});
test('bad or inaccessible auth revisions fail closed',()=>{
 const opts={ownerId:owner,client:client(async()=>({data:id,error:null})),randomUUID:()=>request,current:()=>true};
 for(const getter of [undefined,()=>null,()=>-1,()=>1.5,()=>Number.MAX_SAFE_INTEGER+1,()=>{throw Error('no session')}])assert.throws(()=>create({...opts,getSessionRevision:getter}),/unavailable/);
 let revision=1;const s=setup(async()=>({data:id,error:null}),{getSessionRevision:()=>revision});assert.equal(s.c.prepare(payload()),true);revision=NaN;assert.deepEqual(s.c.inspect(),{state:'unavailable'});revision=1;assert.deepEqual(s.c.inspect(),{state:'unavailable'});
});
