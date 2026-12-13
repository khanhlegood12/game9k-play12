'use strict';
// All Fetch calls are synthetic; no real GitHub write or credentials.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createGitHubWriteTransportDraft:create}=require('../lib/studio-github-write-transport-draft');
const {createGitHubReadTransportDraft:createRead}=require('../lib/studio-github-read-transport-draft');
const {createOrRecoverStudioPRDraft:run,bodyFor}=require('../lib/studio-github-create-pr-draft');
const {fixture,id,revision,parent,head}=require('./helpers/fictional-github-evidence');
const {simulation}=require('./helpers/fictional-github-writer');
const token='fictional-token',admin='33333333-3333-4333-8333-333333333333',base='/repos/khanhlegood2/giochi-playcombo';
function response(body,url,{status=201,redirected=false,contentType='application/json'}={}){const b=Buffer.from(body);return {status,redirected,url,headers:new Headers({'content-type':contentType}),body:new ReadableStream({start(c){c.enqueue(b);c.close()}})}}
function payloads(){const input=fixture();return [
 [`${base}/git/trees`,{base_tree:parent,tree:[{path:'index.html',mode:'100644',type:'blob',content:'html'},{path:'data/descriptions-en.json',mode:'100644',type:'blob',content:'{}'}]}],
 [`${base}/git/commits`,{message:`Add studio game ${id} at review ${revision}`,tree:head,parents:[parent]}],
 [`${base}/git/refs`,{ref:`refs/heads/studio/submission-${id}`,sha:head}],
 [`${base}/pulls`,{title:`Game submission ${id}`,head:`studio/submission-${id}`,base:'main',body:bodyFor(input.submission,input.details,admin)}],
]}
test('write transport allows only exact reviewed objects and sends POST to fixed GitHub host',async()=>{
 let calls=0;const post=create({token,fetchImpl:async(u,o)=>{calls++;assert.ok(u.startsWith('https://api.github.com'+base+'/'));assert.equal(o.method,'POST');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.headers['Content-Type'],'application/json');assert.ok(o.signal instanceof AbortSignal);assert.ok(JSON.parse(o.body));return response('{"ok":true}',u)}});
 for(const [path,payload] of payloads())assert.deepEqual(await post(path,payload),{ok:true});assert.equal(calls,4);
});
test('unsafe paths, extra fields, malformed content, refs and PR bodies fail before Fetch',async()=>{
 let calls=0;const post=create({token,fetchImpl:async()=>{calls++;throw Error('unexpected')}}),[tree,commit,ref,pull]=payloads();
 const invalid=[['https://evil.invalid/',{}],[`${base}/pulls/123/merge`,{}],[tree[0],{...tree[1],tree:[...tree[1].tree,{path:'app/evil.js',mode:'100644',type:'blob',content:'evil'}]}],[tree[0],{...tree[1],tree:[...tree[1].tree,tree[1].tree[0]]}],[tree[0],{...tree[1],tree:tree[1].tree.map((x,i)=>i?x:{...x,mode:'100755'})}],[tree[0],{...tree[1],tree:tree[1].tree.map((x,i)=>i?x:{...x,content:'\ud800'})}],[tree[0],{...tree[1],tree:[...tree[1].tree,{path:'data/categories.json',mode:'100644',type:'blob',content:'[]'}]}],[commit[0],{...commit[1],parents:[parent,head]}],[commit[0],{...commit[1],author:{name:'attacker'}}],[ref[0],{ref:'refs/heads/main',sha:head}],[pull[0],{...pull[1],base:'other'}],[pull[0],{...pull[1],title:'Attacker title'}],[pull[0],{...pull[1],body:pull[1].body+'extra'}]];
 for(const [path,payload] of invalid)await assert.rejects(post(path,payload),/unavailable/);assert.equal(calls,0);
 for(const config of [{token:''},{token:'a\nb'},{token:'x',timeoutMs:5},{token:'x',signal:{aborted:false}}])assert.throws(()=>create(config),/unavailable/);
});
test('serialized payload is validated, preventing getters from changing it after inspection',async()=>{
 let calls=0;const post=create({token,fetchImpl:async()=>{calls++;return response('{}','')}}),[tree]=payloads();let n=0;
 const injected={...tree[1],get tree(){n++;return n===1?tree[1].tree:[{path:'app/evil.js',mode:'100644',type:'blob',content:'evil'}]}};
 // JSON serialization is the only read; this getter emits a valid payload. It
 // cannot change the already serialized request body on a later getter read.
 const sent=[];const safe=create({token,fetchImpl:async(u,o)=>{sent.push(JSON.parse(o.body));return response('{}',u)}});await safe(tree[0],injected);assert.equal(n,1);assert.equal(sent[0].tree[0].path,'index.html');assert.equal(calls,0);
});
test('write errors, timeouts and cancellations remain ambiguous and hide credentials',async()=>{
 const [ref]=payloads().slice(2,3);for(const build of [u=>response('{}',u,{status:422}),u=>response('bad',u),u=>response('{}',u,{redirected:true}),u=>response('{}','https://evil.invalid/')]){
  const post=create({token,fetchImpl:async(u)=>build(u)});await assert.rejects(post(...ref),e=>e.message==='GitHub write outcome unavailable');
 }
 const timeout=create({token,timeoutMs:50,fetchImpl:async()=>new Promise(()=>{})});await assert.rejects(timeout(...ref),/unavailable/);
 const controller=new AbortController();let calls=0;const cancelled=create({token,signal:controller.signal,fetchImpl:async()=>{calls++;return new Promise(()=>{})}});const pending=cancelled(...ref);controller.abort();await assert.rejects(pending,/unavailable/);await assert.rejects(cancelled(...ref),/unavailable/);assert.equal(calls,1);
});
test('write response size, content type and stalled body fail closed',async()=>{
 const [, , ref]=payloads();let cancelled=false;
 const stalled=create({token,timeoutMs:50,fetchImpl:async u=>({status:201,redirected:false,url:u,headers:new Headers({'content-type':'application/json'}),body:new ReadableStream({pull(){return new Promise(()=>{})},cancel(){cancelled=true}})})});await assert.rejects(stalled(...ref),/unavailable/);assert.equal(cancelled,true);
 const oversized=create({token,fetchImpl:async u=>({status:201,redirected:false,url:u,headers:new Headers({'content-type':'application/json','content-length':'1048577'}),body:new ReadableStream({start(c){c.close()}})})});await assert.rejects(oversized(...ref),/unavailable/);
 const wrongType=create({token,fetchImpl:async u=>response('{}',u,{contentType:'text/html'})});await assert.rejects(wrongType(...ref),/unavailable/);
});
test('ambiguous PR pages and expired read permissions never trigger a write',async()=>{
 const branch=`studio/submission-${id}`;
 for(const mode of ['pagination','expired']){
  const s=simulation();let reads=0;const fetchImpl=async(u,o)=>{assert.equal(o.method,'GET');reads++;const parsed=new URL(u),p=parsed.pathname+parsed.search;
   if(mode==='expired')return response('{}',u,{status:403});
   if(p.startsWith(`${base}/pulls?`)){const res=response('[]',u,{status:200});res.headers.set('link','<https://evil.invalid/>; rel=\"next\"');return res}
   throw Error('unexpected read');
  };
  const get=createRead({token,fetchImpl}),post=create({token,fetchImpl}),outcome=await run({...s.params,get,post,probeBranch:get.probeBranch,listPulls:get.listPulls});assert.deepEqual(outcome,{outcome:'unavailable'});assert.equal(s.calls.length,0);assert.equal(reads,1);
 }
});
test('typed read/write transports drive fictional creation and retry without network access',async()=>{
 for(const lost of [undefined,`${base}/git/refs`,`${base}/pulls`]){
  const s=simulation({lost}),branch=`studio/submission-${id}`,branchPath=`${base}/git/ref/heads/${branch}`,fetchImpl=async(u,o)=>{
   const parsed=new URL(u),p=parsed.pathname+parsed.search;assert.equal(parsed.origin,'https://api.github.com');
   if(o.method==='POST'){const result=await s.params.post(p,JSON.parse(o.body));return response(JSON.stringify(result),u)}
   assert.equal(o.method,'GET');if(p.startsWith(`${base}/pulls?`)){const result=await s.params.listPulls({branch,base:'main'});return response(JSON.stringify(result.pulls),u,{status:200})}
   if(p===branchPath&&!s.state.branchExists)return response('{}',u,{status:404});const result=await s.api.get(p);return response(JSON.stringify(result),u,{status:200});
  };
  const get=createRead({token,fetchImpl}),post=create({token,fetchImpl}),params={...s.params,get,post,probeBranch:get.probeBranch,listPulls:get.listPulls};
  const first=await run(params);if(lost){assert.equal(first.outcome,'uncertain');assert.equal((await run(params)).outcome,'verified')}else assert.equal(first.outcome,'verified');
  assert.equal(s.state.refsCreated,1);assert.equal(s.state.pullsCreated,1);
 }
});

test('draft transport requires an explicitly injected fake, not the global network fetch',()=>{
 assert.throws(()=>create({token}),/unavailable/);assert.throws(()=>create({token,fetchImpl:globalThis.fetch}),/unavailable/);
});
