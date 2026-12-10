'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {resolveSubmissionPR}=require('../lib/submission-pr-verifier');
const {readApiRequestJson}=require('../lib/api-request-json'),{makeReconcileProof}=require('../lib/reconcile-pr-proof');
const id='11111111-1111-4111-8111-111111111111',url='https://github.com/khanhlegood2/giochi-playcombo/pull/123';
test('reconcile route never returns raw PR URL, including to legacy requests',async()=>{
 let savedQuery;const client={rpc:async()=>({data:true}),auth:{getUser:async()=>({data:{user:{id}}})},from:()=>({select:columns=>{savedQuery=columns;return {eq:()=>({maybeSingle:async()=>({data:{id,status:'pr_open',pr_url:url}})})}}})};
 const source=fs.readFileSync('app/api/submission/reconcile/route.js','utf8').replace(/^import .*;\n/gm,'').replace(/export const /g,'const ').replace('export async function POST','async function POST')+'\nthis.handler=POST;';
 const sandbox={readApiRequestJson,makeReconcileProof,resolveSubmissionPR,findSubmissionPR:async()=>url,createClient:()=>client,configFromEnv:()=>({}),manageSubmissionPR:async()=>({status:'pr_merged',url}),Response,console,process:{env:{NEXT_PUBLIC_SUPABASE_URL:'fake',NEXT_PUBLIC_SUPABASE_ANON_KEY:'fake'}}};vm.runInNewContext(source,sandbox);
 const call=body=>sandbox.handler(new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer fake','content-type':'application/json'},body:JSON.stringify(body)}));
 let r=await call({id,protocol:2});assert.equal(r.status,200);let data=await r.json();assert.equal(savedQuery,'id,status');assert.equal(data.status,'pr_merged');assert.equal(data.previousStatus,'pr_open');assert.equal(Object.hasOwn(data,'url'),false);assert.match(data.nonce,/^[a-f0-9]{64}$/);assert.match(data.digest,/^[a-f0-9]{64}$/);
 r=await call({id});data=await r.json();assert.equal(Object.hasOwn(data,'url'),false);assert.match(data.digest,/^[a-f0-9]{64}$/);
});
