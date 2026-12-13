'use strict';
// Pure in-memory GitHub simulation. No HTTP, credentials, branch or PR writes.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createOrRecoverStudioPRDraft:run,bodyFor}=require('../lib/studio-github-create-pr-draft');
const {fixture,blob,id,revision,parent,head,headTreeSha}=require('./helpers/fictional-github-evidence');
const base='/repos/khanhlegood2/giochi-playcombo',admin='33333333-3333-4333-8333-333333333333';
const {simulation}=require('./helpers/fictional-github-writer');
test('creates a reviewed multi-file branch and verifies the resulting fictional PR',async()=>{
 const s=simulation(),result=await run(s.params);assert.equal(result.outcome,'verified');assert.equal(result.headSha,head);assert.equal(result.baseSha,parent);assert.equal(result.reviewRevision,revision);assert.equal(result.pullUrl,s.input.pull.html_url);
 assert.deepEqual(s.calls.map(x=>x.path),[`${base}/git/trees`,`${base}/git/commits`,`${base}/git/refs`,`${base}/pulls`]);
 const again=await run(s.params);assert.equal(again.outcome,'verified');assert.equal(s.calls.length,4);
});
test('new and existing categories preserve the selected language in generated files',async()=>{
 for(const newCategory of [true,false])for(const language of ['en','vi','fr']){
  const s=simulation({fixtureOptions:{newCategory,language}});assert.equal((await run(s.params)).outcome,'verified');const paths=s.calls[0].payload.tree.map(x=>x.path);
  assert.equal(paths.includes('data/categories.json'),newCategory);assert.equal(paths.includes('data/descriptions-en.json'),true);assert.equal(paths.includes('data/descriptions-vi.json'),language==='vi');assert.equal(paths.includes('data/descriptions-multilingual.json'),language==='fr');
 }
});
test('public PR body keeps untrusted markdown and identifiers inside a safe JSON fence',()=>{
 const input=fixture();input.submission.studio_name='Studio ```\n<script>alert(1)</script>';input.submission.desc='English ```` text';const body=bodyFor(input.submission,input.details,admin);
 assert.match(body,/\n`````json\n/);assert.ok(body.includes('Studio ```\\n<script>alert(1)</script>'));assert.ok(body.endsWith('Only publication makes the game and category public.'));
});
test('caller mutation cannot change the pinned snapshot, and a changed DB checkpoint stops writes',async()=>{
 let s=simulation(),prior=s.params.get;s.params.get=async path=>{const result=await prior(path);s.params.submission.titolo='Mutated after dispatch';s.params.details.local_description='Changed';return result};
 s.params.checkpoint=async({submission,details})=>{assert.equal(Object.isFrozen(submission),true);assert.equal(Object.isFrozen(details),true);assert.equal(submission.titolo,'Game');assert.equal(details.local_description,'Local');return true};assert.equal((await run(s.params)).outcome,'verified');
 s=simulation();prior=s.params.get;let changed=false;s.params.get=async path=>{const result=await prior(path);changed=true;return result};s.params.checkpoint=async()=>!changed;
 assert.deepEqual(await run(s.params),{outcome:'unavailable'});assert.equal(s.calls.length,0);
});
test('lost responses after branch or PR creation recover without duplicate refs or pulls',async()=>{
 for(const lost of [`${base}/git/refs`,`${base}/pulls`]){
  const s=simulation({lost});assert.deepEqual(await run(s.params),{outcome:'uncertain'});assert.equal(s.state.branchExists,true);const before=s.calls.length;
  assert.equal((await run(s.params)).outcome,'verified');const retry=s.calls.slice(before).map(x=>x.path);
  assert.equal(retry.includes(`${base}/git/refs`),false);assert.equal(retry.filter(x=>x===`${base}/pulls`).length,lost.endsWith('/pulls')?0:1);
 }
});
test('lost object writes retry without claiming a completed branch or PR',async()=>{
 for(const lost of [`${base}/git/trees`,`${base}/git/commits`]){const s=simulation({lost});assert.deepEqual(await run(s.params),{outcome:'uncertain'});assert.equal(s.state.branchExists,false);assert.equal(s.state.pullExists,false);assert.equal((await run(s.params)).outcome,'verified')}
});
test('concurrent retries converge on at most one branch and PR',async()=>{
 const s=simulation(),outcomes=await Promise.all([run(s.params),run(s.params)]);assert.ok(outcomes.some(x=>x.outcome==='verified'));assert.ok(outcomes.every(x=>['verified','uncertain'].includes(x.outcome)));
 assert.equal(s.state.refsCreated,1);assert.equal(s.state.pullsCreated,1);assert.equal((await run(s.params)).outcome,'verified');assert.equal(s.state.refsCreated,1);assert.equal(s.state.pullsCreated,1);
});
test('conflicting state, unauthenticated session or ambiguous PRs fail closed',async()=>{
 const changes=[
  s=>{s.state.current=false},s=>{s.state.failCheckpoint=true},s=>{s.params.expectedReviewRevision='bad'},s=>{s.params.submission.status='pending'},s=>{s.params.submission.studio_user_id='bad'},s=>{s.params.submission.studio_profile_id=null},s=>{s.params.adminId='bad'},s=>{s.params.listPulls=async()=>({complete:false,pulls:[]})},s=>{s.params.listPulls=async()=>({complete:true,pulls:[s.input.pull,s.input.pull]})},
  s=>{s.state.branchExists=true;s.state.pullExists=true;s.input.pull.user.login='attacker'},s=>{s.state.branchExists=true;s.state.pullExists=true;s.input.pull.body+='tamper'},s=>{s.state.branchExists=true;s.state.pullExists=true;s.input.pull.state='closed'},s=>{s.state.branchExists=true;s.state.pullExists=true;s.input.pull.head.sha=parent},
  s=>{s.state.branchExists=true;s.api.paths.get(`${base}/git/trees/${headTreeSha}?recursive=1`).tree[0].mode='100755'},
 ];
 for(const change of changes){const s=simulation();change(s);assert.deepEqual(await run(s.params),{outcome:'unavailable'},change.toString());assert.equal(s.calls.length,0,change.toString())}
});
test('route collisions or changed configuration fail before any remote write',async()=>{
 let s=simulation();s.params.reservedSlugs=[];s.params.submission.categoria='new-secret';s.input.baseTree.tree.push({path:'app/new-secret/page.js',mode:'100644',type:'blob',sha:'f'.repeat(40)});assert.deepEqual(await run(s.params),{outcome:'unavailable'});assert.equal(s.calls.length,0);
 s=simulation();const text=s.input.baseFiles['next.config.mjs']+'\n// changed',hash=blob(text),entry=s.input.baseTree.tree.find(x=>x.path==='next.config.mjs');entry.sha=hash;s.api.paths.set(`${base}/git/blobs/${hash}`,{sha:hash,encoding:'base64',size:Buffer.byteLength(text),content:Buffer.from(text).toString('base64')});
 assert.deepEqual(await run(s.params),{outcome:'unavailable'});assert.equal(s.calls.length,0);
});
test('changed review content cannot reuse a surviving branch',async()=>{
 const s=simulation({branchExists:true});s.params.submission.desc='Changed after branch creation';assert.deepEqual(await run(s.params),{outcome:'unavailable'});assert.equal(s.calls.length,0);
});
test('main or branch movement after remote writes remains uncertain and never finalizes',async()=>{
 let s=simulation();const before=s.params.post;s.params.post=async(path,payload)=>{const value=await before(path,payload);if(path.endsWith('/git/refs'))s.api.paths.get(`${base}/git/ref/heads/main`).object.sha='f'.repeat(40);return value};
 assert.deepEqual(await run(s.params),{outcome:'uncertain'});assert.equal(s.state.branchExists,true);assert.equal(s.state.pullExists,false);
 s=simulation();const original=s.params.post;s.params.post=async(path,payload)=>{const value=await original(path,payload);if(path.endsWith('/pulls'))s.api.paths.get(`${base}/git/ref/heads/studio/submission-${id}`).object.sha='f'.repeat(40);return value};
 assert.deepEqual(await run(s.params),{outcome:'uncertain'});assert.equal(s.state.pullExists,true);
});
test('session loss and main movement prevent unsafe follow-up writes',async()=>{
 let s=simulation();const original=s.params.post;s.params.post=async(path,payload)=>{const result=await original(path,payload);if(path.endsWith('/git/trees'))s.state.current=false;return result};
 assert.deepEqual(await run(s.params),{outcome:'uncertain'});assert.equal(s.calls.length,1);assert.equal(s.state.branchExists,false);
 s=simulation();const prev=s.params.get;let mainReads=0;s.params.get=async path=>{const result=await prev(path);if(path.endsWith('/git/ref/heads/main')&&++mainReads===2)result.object.sha='f'.repeat(40);return result};
 assert.deepEqual(await run(s.params),{outcome:'unavailable'});assert.equal(s.calls.length,0);
});
test('malformed base tree is rejected before an experimental remote write',async()=>{
 for(const edit of [tree=>{delete tree.tree.find(e=>e.path==='other.txt').sha},tree=>{tree.tree.find(e=>e.path==='other.txt').mode='100666'},tree=>{tree.tree.push({path:'other.txt/nested',type:'blob',mode:'100644',sha:head})},tree=>{tree.tree=tree.tree.filter(e=>e.path!=='data')}]){
  const s=simulation();edit(s.input.baseTree);assert.deepEqual(await run(s.params),{outcome:'unavailable'});assert.equal(s.calls.length,0);
 }
});
