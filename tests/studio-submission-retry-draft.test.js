'use strict';
// Storage, identities and RPCs are entirely synthetic; no network requests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createStudioSubmissionRetryDraft:create}=require('../lib/studio-submission-retry-draft');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',key='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
const payload=()=>({studio:'Studio',title:'Game',url:'https://example.invalid/game',image:'https://example.invalid/img',english:'English',language:'vi',local:'Tiếng Việt',category:null,proposal:'Word games'});
function storage(){const map=new Map();return {map,getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}}
function rpc(impl=async()=>({data:id,error:null})){const calls=[];return {calls,rpc:(name,args)=>{calls.push({name,args});return {abortSignal(signal){calls.at(-1).signal=signal;return this},then(resolve,reject){return impl(name,args).then(resolve,reject)}}}}}
function setup(overrides={}){const store=storage(),client=rpc(),config={ownerId:owner,storage:store,randomUUID:()=>key,client,current:()=>true,...overrides};return {store,client,config,controller:create(config)}}
test('confirmed receipt survives reload until explicit acknowledgement',async()=>{
 const s=setup(),p=payload();assert.deepEqual(s.controller.inspect(),{state:'empty'});assert.equal(s.controller.prepare(p),true);p.title='Changed';assert.equal(s.controller.inspect().payload.title,'Game');
 assert.equal(s.controller.prepare(payload()),false);assert.equal((await s.controller.send()).submissionId,id);assert.equal(s.client.calls.length,1);assert.deepEqual(s.client.calls[0].args,{p_expected_user:owner,p_request_id:key,p_studio:'Studio',p_title:'Game',p_url:'https://example.invalid/game',p_image:'https://example.invalid/img',p_english:'English',p_language:'vi',p_local:'Tiếng Việt',p_category:null,p_proposal:'Word games'});
 const restored=create(s.config);assert.equal(restored.inspect().state,'confirmed');assert.equal((await restored.send()).state,'confirmed');assert.equal(s.client.calls.length,1);assert.equal(restored.acknowledge(other),false);assert.equal(restored.acknowledge(id),true);assert.equal(restored.inspect().state,'empty');
});
test('lost response can retry only the original request and payload after reload',async()=>{
 let first=true;const server=new Map(),client=rpc(async(_name,args)=>{const identity=args.p_expected_user+':'+args.p_request_id;if(!server.has(identity))server.set(identity,{args,id});if(first){first=false;throw Error('lost')}return {data:server.get(identity).id,error:null}}),s=setup({client});
 assert.equal(s.controller.prepare(payload()),true);assert.deepEqual(await s.controller.send(),{state:'uncertain'});assert.equal(s.controller.acknowledge(id),false);
 const retry=create(s.config);assert.equal(retry.prepare({...payload(),title:'Other'}),false);assert.equal(retry.inspect().state,'pending');assert.equal((await retry.send()).submissionId,id);assert.deepEqual(client.calls[0].args,client.calls[1].args);assert.equal(server.size,1);
});
test('invalid requests and inaccessible storage fail before any RPC',async()=>{
 for(const alter of [p=>p.language='unknown',p=>{p.language='en';p.local='twice'},p=>p.english=' ',p=>p.local=null,p=>p.proposal='',p=>p.category='puzzle',p=>p.extra='x',p=>Object.defineProperty(p,'title',{enumerable:true,get(){return 'Game'}})]){const s=setup(),p=payload();alter(p);assert.equal(s.controller.prepare(p),false);assert.equal(s.client.calls.length,0)}
 const broken={getItem(){throw Error('private')},setItem(){throw Error('private')},removeItem(){throw Error('private')}},s=setup({storage:broken});assert.equal(s.controller.prepare(payload()),false);assert.deepEqual(await s.controller.send(),{state:'unavailable'});assert.equal(s.client.calls.length,0);
 const discarded={getItem:()=>null,setItem(){},removeItem(){}},t=setup({storage:discarded});assert.equal(t.controller.prepare(payload()),false);assert.equal(t.client.calls.length,0);
});
test('malformed receipts and different accounts cannot be reused',async()=>{
 const s=setup();assert.equal(s.controller.prepare(payload()),true);const otherController=create({...s.config,ownerId:other});assert.equal(otherController.inspect().state,'empty');assert.deepEqual(await otherController.send(),{state:'unavailable'});assert.equal(s.client.calls.length,0);
 const storageKey=[...s.store.map.keys()][0];s.store.map.set(storageKey,'{bad');assert.equal(s.controller.inspect().state,'unavailable');assert.equal(s.controller.prepare(payload()),false);assert.deepEqual(await s.controller.send(),{state:'unavailable'});assert.equal(s.client.calls.length,0);
});
test('simultaneous sends, session changes and cancellation preserve the pending receipt',async()=>{
 let resolve;const client=rpc(()=>new Promise(r=>{resolve=r}));let current=true;const signal=new AbortController(),s=setup({client,current:()=>current,signal:signal.signal});assert.equal(s.controller.prepare(payload()),true);const first=s.controller.send();assert.deepEqual(await s.controller.send(),{state:'unavailable'});assert.equal(s.controller.acknowledge(id),false);current=false;resolve({data:id,error:null});assert.deepEqual(await first,{state:'uncertain'});current=true;assert.equal(s.controller.inspect().state,'pending');signal.abort();assert.deepEqual(await s.controller.send(),{state:'unavailable'});assert.equal(client.calls.length,1);
});
test('stalled RPCs time out or cancel without clearing the pending retry',async()=>{
 let abortSignal;const client={rpc(){return {abortSignal(s){abortSignal=s;return new Promise(()=>{})}}}},s=setup({client,timeoutMs:50});assert.equal(s.controller.prepare(payload()),true);assert.deepEqual(await s.controller.send(),{state:'uncertain'});assert.equal(abortSignal.aborted,true);assert.equal(s.controller.inspect().state,'pending');
 const controller=new AbortController(),s2=setup({client,signal:controller.signal,timeoutMs:5000});assert.equal(s2.controller.prepare(payload()),true);const pending=s2.controller.send();controller.abort();assert.deepEqual(await pending,{state:'uncertain'});assert.equal(abortSignal.aborted,true);const recovered=create({...s2.config,signal:undefined});assert.equal(recovered.inspect().state,'pending');
});
test('malformed server responses and storage races cannot be mistaken for confirmation',async()=>{
 for(const result of [{data:id,error:{message:'denied'}},{data:'bad',error:null},{data:id},null]){const s=setup({client:rpc(async()=>result)});assert.equal(s.controller.prepare(payload()),true);assert.deepEqual(await s.controller.send(),{state:'uncertain'});assert.equal(s.controller.inspect().state,'pending')}
 const store=storage();let resolve;const client=rpc(()=>new Promise(r=>{resolve=r})),s=setup({storage:store,client});assert.equal(s.controller.prepare(payload()),true);const pending=s.controller.send(),storageKey=[...store.map.keys()][0];store.map.set(storageKey,'tampered');await new Promise(r=>setImmediate(r));resolve({data:id,error:null});assert.deepEqual(await pending,{state:'uncertain'});assert.equal(s.controller.inspect().state,'unavailable');
});
