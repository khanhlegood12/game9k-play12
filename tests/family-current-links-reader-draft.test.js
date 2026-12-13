'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{readFamilyCurrentLinksDraft:read}=require('../lib/family-current-links-reader-draft');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333';
function setup(){
 let state={enabled:true,userId:user,epoch,revision:1},stops=0;const listeners=new Set(),calls=[];let response=()=>Promise.resolve({data:{links:[{role:'parent',nickname:'Sample'}],truncated:false}});
 const context={getContext:()=>state,subscribe:fn=>{listeners.add(fn);return ()=>{listeners.delete(fn);stops++}}};
 const client={rpc:(name,args)=>({abortSignal:signal=>{calls.push({name,args,signal});return response()}})};
 return {context,client,calls,signal:new AbortController(),change:x=>{state=x;for(const f of [...listeners])f()},setResponse:fn=>response=fn,stops:()=>stops};
}
test('snapshot reader sends only account and epoch, and accepts a minimal frozen response',async()=>{
 const h=setup(),r=await read({client:h.client,context:h.context,signal:h.signal.signal});assert.deepEqual(r,{status:'ok',userId:user,epoch,revision:1,links:[{role:'parent',nickname:'Sample'}],truncated:false});assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.links)&&Object.isFrozen(r.links[0]));assert.equal(h.stops(),1);assert.equal(h.calls.length,1);assert.equal(h.calls[0].name,'game9k_current_family_links_snapshot_draft');assert.deepEqual(h.calls[0].args,{p_expected_user_id:user,p_progress_epoch:epoch});
});
test('malformed or over-disclosing responses fail closed',async()=>{
 const bad=[null,{},[],{links:[],truncated:'false'},{links:[],truncated:true},{links:Array(21).fill({role:'player',nickname:'A'}),truncated:true},{links:[{role:'admin',nickname:'A'}],truncated:false},{links:[{role:'parent',nickname:'\u00a0'}],truncated:false},{links:[{role:'parent',nickname:'A',id:user}],truncated:false},{links:[],truncated:false,link_id:user}];
 for(const data of bad){const h=setup();h.setResponse(()=>Promise.resolve({data}));assert.deepEqual(await read({client:h.client,context:h.context,signal:h.signal.signal}),{status:'unavailable'});assert.equal(h.stops(),1)}
});
test('auth invalidation and caller abort suppress late results even when transport ignores abort',async()=>{
 for(const mode of ['change','abort']){const h=setup();let resolve;h.setResponse(()=>new Promise(r=>resolve=r));const pending=read({client:h.client,context:h.context,signal:h.signal.signal});await new Promise(r=>setImmediate(r));assert.equal(h.calls.length,1);if(mode==='change')h.change({enabled:true,userId:other,epoch,revision:2});else h.signal.abort();assert.equal(h.calls[0].signal.aborted,true);assert.deepEqual(await pending,{status:'cancelled'});resolve({data:{links:[{role:'parent',nickname:'Private'}],truncated:false}});assert.equal(h.stops(),1)}
});
test('missing or changed context, missing subscription and aborted signal cannot dispatch',async()=>{
 const h=setup();h.change(null);assert.deepEqual(await read({client:h.client,context:h.context,signal:h.signal.signal}),{status:'unavailable'});assert.equal(h.calls.length,0);
 const x=setup();x.signal.abort();assert.deepEqual(await read({client:x.client,context:x.context,signal:x.signal.signal}),{status:'unavailable'});assert.equal(x.calls.length,0);
 const y=setup();y.context.subscribe=fn=>{fn();return ()=>{}};assert.deepEqual(await read({client:y.client,context:y.context,signal:y.signal.signal}),{status:'cancelled'});assert.equal(y.calls.length,0);
 const z=setup();z.context.subscribe=()=>null;assert.deepEqual(await read({client:z.client,context:z.context,signal:z.signal.signal}),{status:'unavailable'});assert.equal(z.calls.length,0);
});
test('real Supabase builder uses only an RPC body and no query string secrets',async()=>{
 const {createClient}=require('@supabase/supabase-js');const h=setup(),seen=[];const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'fake-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),method:opts.method,body:JSON.parse(opts.body)});return Response.json({links:[],truncated:false})}}});
 const r=await read({client,context:h.context,signal:h.signal.signal});assert.equal(r.status,'ok');assert.equal(seen.length,1);assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_current_family_links_snapshot_draft');assert.equal(seen[0].method,'POST');assert.deepEqual(seen[0].body,{p_expected_user_id:user,p_progress_epoch:epoch});
});
