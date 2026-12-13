'use strict';
// Synthetic Fetch only: no actual credentials, HTTP calls or GitHub writes.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createGitHubReadTransportDraft:create}=require('../lib/studio-github-read-transport-draft');
const {readGitHubPublicationEvidenceDraft:read}=require('../lib/studio-github-evidence-reader-draft');
const {fixture}=require('./helpers/fictional-github-evidence');
const {mock}=require('./helpers/fictional-github-transport');
const token='fictional-token',path='/repos/khanhlegood2/giochi-playcombo/pulls/123',url='https://api.github.com'+path;
function response(body,{status=200,redirected=false,responseUrl=url,contentType='application/json; charset=utf-8',length}={}){
 const bytes=body instanceof Uint8Array?body:Buffer.from(body),headers=new Headers({'content-type':contentType});if(length!==undefined)headers.set('content-length',String(length));
 return {status,redirected,url:responseUrl,headers,body:new ReadableStream({start(controller){controller.enqueue(bytes);controller.close()}})};
}
test('strict read-only transport supplies a fixed host and bounded GET options',async()=>{
 let calls=0;const get=create({token,fetchImpl:async(u,o)=>{calls++;assert.equal(u,url);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.headers.Accept,'application/vnd.github+json');assert.ok(o.signal instanceof AbortSignal);return response('{"ok":true}')}});
 assert.deepEqual(await get(path),{ok:true});assert.equal(calls,1);
});
test('only explicitly supported repository GET paths are allowed before fetch',async()=>{
 let calls=0;const get=create({token,fetchImpl:async()=>{calls++;throw Error('should not fetch')}});
 for(const invalid of ['https://evil.invalid/','//evil.invalid/x',path+'?x=1',path+'/../other','/repos/evil/repo/pulls/123','/repos/khanhlegood2/giochi-playcombo/pulls/0','/repos/khanhlegood2/giochi-playcombo/git/refs','/repos/khanhlegood2/giochi-playcombo/git/trees/'+'a'.repeat(40)+'?recursive=0','/repos/khanhlegood2/giochi-playcombo/git/blobs/../../x'])await assert.rejects(get(invalid),/unavailable/);
 assert.equal(calls,0);
 for(const config of [{token:''},{token:'a\nb'},{token:'a\0b'},{token:'a',maxBytes:0},{token:'a',timeoutMs:5},{token:'a',timeoutMs:50000}])assert.throws(()=>create(config),/unavailable/);
});
test('rejects redirects, error responses, invalid JSON, malformed bytes and oversized responses',async()=>{
 const cases=[()=>response('{}',{status:302}),()=>response('{}',{redirected:true}),()=>response('{}',{responseUrl:'https://evil.invalid/'}),()=>response('{}',{contentType:'text/html'}),()=>response('{}',{length:500}),()=>response('x'.repeat(31)),()=>response('{bad'),()=>response(Buffer.from([0xff])),()=>{throw Error('token should never be exposed')}];
 for(const make of cases){const get=create({token,maxBytes:30,fetchImpl:async()=>make()});await assert.rejects(get(path),err=>err.message==='GitHub evidence unavailable')}
});
test('branch probe requires readable main and distinguishes only an explicit branch 404',async()=>{
 const id='11111111-1111-4111-8111-111111111111',branch=`studio/submission-${id}`,mainPath='/repos/khanhlegood2/giochi-playcombo/git/ref/heads/main',branchPath=`/repos/khanhlegood2/giochi-playcombo/git/ref/heads/${branch}`,main={ref:'refs/heads/main',object:{type:'commit',sha:'a'.repeat(40)}},ref={ref:`refs/heads/${branch}`,object:{type:'commit',sha:'b'.repeat(40)}};let status=404,paths=[];
 const get=create({token,fetchImpl:async(u)=>{const parsed=new URL(u);paths.push(parsed.pathname);if(parsed.pathname===mainPath)return response(JSON.stringify(main),{responseUrl:u});assert.equal(parsed.pathname,branchPath);return response(JSON.stringify(ref),{responseUrl:u,status})}});
 assert.deepEqual(await get.probeBranch(branch),{kind:'missing'});assert.deepEqual(paths,[mainPath,branchPath]);status=200;assert.deepEqual(await get.probeBranch(branch),{kind:'found',ref});
 for(const code of [401,403,500]){status=code;await assert.rejects(get.probeBranch(branch),/unavailable/)}
 const inaccessible=create({token,fetchImpl:async(u)=>response('{}',{responseUrl:u,status:404})});await assert.rejects(inaccessible.probeBranch(branch),/unavailable/);
 const before=paths.length;await assert.rejects(get.probeBranch('studio/submission-../../main'),/unavailable/);assert.equal(paths.length,before);
});
test('PR listing rejects ambiguity and pagination without following remote links',async()=>{
 const branch='studio/submission-11111111-1111-4111-8111-111111111111',queries=[];let items=[],link=null;
 const get=create({token,fetchImpl:async(u)=>{queries.push(u);const res=response(JSON.stringify(items),{responseUrl:u});if(link)res.headers.set('link',link);return res}});
 assert.deepEqual(await get.listPulls({branch,base:'main'}),{complete:true,pulls:[]});items=[{number:1}];assert.deepEqual(await get.listPulls({branch,base:'main'}),{complete:true,pulls:[{number:1}]});
 items=[{number:1},{number:2}];assert.deepEqual(await get.listPulls({branch,base:'main'}),{complete:false,pulls:[]});items=[];link='<https://evil.invalid/>; rel=\"next\"';assert.deepEqual(await get.listPulls({branch,base:'main'}),{complete:false,pulls:[]});assert.equal(queries.length,4);
 assert.ok(queries.every(u=>u.startsWith('https://api.github.com/repos/khanhlegood2/giochi-playcombo/pulls?state=all&head=khanhlegood2:studio%2Fsubmission-')&&u.endsWith('&base=main&per_page=100&page=1')));
 await assert.rejects(get.listPulls({branch,base:'other'}),/unavailable/);await assert.rejects(get.listPulls({branch:branch+'%26other',base:'main'}),/unavailable/);
});
test('request timeouts fail closed without exposing transport errors',async()=>{
 const get=create({token,timeoutMs:50,fetchImpl:async(_u,{signal})=>new Promise((resolve,reject)=>{if(signal.aborted)reject(Error('fictional secret'));else signal.addEventListener('abort',()=>reject(Error('fictional secret')),{once:true})})});
 await assert.rejects(get(path),err=>err.message==='GitHub evidence unavailable');
});
test('deadline covers stalled headers and a stalled response stream',async()=>{
 let cancelled=false;const get=create({token,timeoutMs:50,fetchImpl:async()=>({status:200,redirected:false,url,headers:new Headers({'content-type':'application/json'}),body:new ReadableStream({pull(){return new Promise(()=>{})},cancel(){cancelled=true}})})});
 await assert.rejects(get(path),/unavailable/);assert.equal(cancelled,true);
 const stuck=create({token,timeoutMs:50,fetchImpl:async()=>new Promise(()=>{})});await assert.rejects(stuck(path),/unavailable/);
});
test('caller cancellation interrupts a stalled request and prevents later requests',async()=>{
 const controller=new AbortController();let calls=0,cancelled=false;
 const get=create({token,signal:controller.signal,timeoutMs:5000,fetchImpl:async()=>{calls++;return {status:200,redirected:false,url,headers:new Headers({'content-type':'application/json'}),body:new ReadableStream({pull(){return new Promise(()=>{})},cancel(){cancelled=true}})}}});
 const pending=get(path);await new Promise(resolve=>setImmediate(resolve));controller.abort();await assert.rejects(pending,/unavailable/);assert.equal(cancelled,true);await assert.rejects(get(path),/unavailable/);assert.equal(calls,1);
 assert.throws(()=>create({token,signal:{aborted:false}}),/unavailable/);
});
test('cancelled review cannot continue reading the remaining mocked GitHub objects',async()=>{
 const controller=new AbortController(),input=fixture(),api=mock(input);let calls=0;
 const fetchImpl=async(u)=>{calls++;const parsed=new URL(u),value=await api.get(parsed.pathname+parsed.search);if(calls===3)controller.abort();return response(JSON.stringify(value),{responseUrl:u})};
 const get=create({token,signal:controller.signal,fetchImpl});await assert.rejects(read({...api.params,get}),/manual review/);assert.equal(calls,3);
});
test('synthetic Fetch transport and reader verify an entire pinned PR without network access',async()=>{
 const input=fixture(),api=mock(input);let n=0;
 const fetchImpl=async (u,o)=>{n++;assert.equal(o.method,'GET');assert.equal(o.headers.Authorization,'Bearer '+token);const parsed=new URL(u);assert.equal(parsed.origin,'https://api.github.com');const value=await api.get(parsed.pathname+parsed.search);return response(JSON.stringify(value),{responseUrl:u})};
 const get=create({token,fetchImpl}),result=await read({...api.params,get});assert.equal(result.reviewRevision,input.expectedReviewRevision);assert.equal(result.pullUrl,input.pull.html_url);assert.ok(n>10);
});

test('draft transport requires an explicitly injected fake, not the global network fetch',()=>{
 assert.throws(()=>create({token}),/unavailable/);assert.throws(()=>create({token,fetchImpl:globalThis.fetch}),/unavailable/);
});
