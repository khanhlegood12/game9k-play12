'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {isCanonicalPRUrl}=require('../lib/studio-pr-response');
const {readApiRequestJson}=require('../lib/api-request-json');
const url=n=>`https://github.com/khanhlegood2/giochi-playcombo/pull/${n}`,id='11111111-1111-4111-8111-111111111111',sha='a'.repeat(40);
// Execute the real route with injected fictional dependencies; never contact GitHub or Supabase.
function routeFor(stored){
 let preflights=0,mutations=0,selected,managed;
 const client={auth:{getUser:async()=>({data:{user:{id}},error:null})},rpc:name=>{if(name==='game9k_is_admin')return Promise.resolve({data:true});if(name==='game9k_admin_submissions')return {select:fields=>{selected=fields;return {eq:()=>({maybeSingle:async()=>({data:{id,status:'pr_open',pr_url:stored,categoria:'puzzle'},error:null})})}}};preflights++;return Promise.resolve({error:null})}};
 const createClient=()=>client,configFromEnv=()=>({}),manageSubmissionPR=async submission=>{mutations++;managed=submission;return {url:submission.pr_url,status:'pr_open',sha,commentFailed:false}};
 let source=fs.readFileSync('app/api/admin/manage-pr/route.js','utf8').replace(/^import .*;\n/gm,'').replace(/export const /g,'const ').replace('export async function POST','async function POST');source+='\nthis.handler=POST;';
 const sandbox={createClient,configFromEnv,manageSubmissionPR,isCanonicalPRUrl,readApiRequestJson,Response,console,process:{env:{NEXT_PUBLIC_SUPABASE_URL:'fake',NEXT_PUBLIC_SUPABASE_ANON_KEY:'fake'}}};vm.runInNewContext(source,sandbox);
 return {post:body=>sandbox.handler(new Request('https://example.invalid/api',{method:'POST',headers:{authorization:'Bearer fictional','content-type':'application/json'},body:JSON.stringify(body)})),counts:()=>({preflights,mutations}),captured:()=>({selected,managed})};
}
for(const action of ['sync','close','merge'])test(`${action} rejects missing, malformed and changed PR identity before mutation`,async()=>{
 for(const expectedUrl of [undefined,'https://evil.invalid/pull/42',url(42)]){
  const route=routeFor(url(43));const res=await route.post({id,action,sha,reason:'reason',expectedUrl});assert.equal(res.status,expectedUrl===url(42)?409:400);assert.deepEqual(route.counts(),{preflights:0,mutations:0});
 }
 const route=routeFor(url(42)),res=await route.post({id,action,sha,reason:'reason',expectedUrl:url(42)});assert.equal(res.status,200);assert.deepEqual(route.counts(),{preflights:2,mutations:1});
});

test('merge supplies the server-read category to the GitHub check',async()=>{const route=routeFor(url(42)),res=await route.post({id,action:'merge',sha,expectedUrl:url(42)});assert.equal(res.status,200);assert.equal(route.captured().selected,'id,status,pr_url,categoria,titolo,url,img,desc');assert.equal(route.captured().managed.categoria,'puzzle')});
