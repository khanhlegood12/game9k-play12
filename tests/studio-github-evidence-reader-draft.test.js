'use strict';
// All GitHub responses are synthetic. No network access and no credentials.
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {readGitHubPublicationEvidenceDraft:read}=require('../lib/studio-github-evidence-reader-draft');
const {fixture,id,revision,parent,head,main,baseTreeSha,headTreeSha}=require('./helpers/fictional-github-evidence');
const base='/repos/khanhlegood2/giochi-playcombo';
const branch=`studio/submission-${id}`,branchPath=`${base}/git/ref/heads/${branch}`,mainPath=`${base}/git/ref/heads/main`,pullPath=`${base}/pulls/123`;
const {mock}=require('./helpers/fictional-github-transport');
test('synthetic transport reads pinned evidence for each category and language',async()=>{
 for(const newCategory of [true,false])for(const language of ['en','vi','fr']){
  const input=fixture({newCategory,language}),m=mock(input),result=await read(m.params);
  assert.deepEqual(result,{headSha:head,baseSha:parent,mainSha:parent,pullUrl:input.pull.html_url,reviewRevision:revision});
  assert.equal(m.calls.filter(p=>p===pullPath).length,2);assert.equal(m.calls.filter(p=>p===branchPath).length,2);assert.equal(m.calls.filter(p=>p===mainPath).length,2);
  assert.ok(m.calls.every(p=>p.startsWith(base+'/')&&!p.includes('://')));
 }
});
test('invalid identities and externally supplied paths are rejected before any request',async()=>{
 const cases=[x=>{x.submission.id='../escape'},x=>{x.submission.status='pending'},x=>{x.details.submission_id='22222222-2222-4222-8222-222222222222'},x=>{x.expectedReviewRevision='bad'},x=>{x.details.category_reviewed=false},x=>{x.reservedSlugs=null},x=>{x.pullUrl='https://evil.invalid/pull/123'},x=>{x.pullUrl+='?x=1'},x=>{x.pullUrl='https://github.com/khanhlegood2/giochi-playcombo/pull/999999999999999999999999'},x=>{x.submission.status='pr_open';x.submission.pr_url='https://github.com/khanhlegood2/giochi-playcombo/pull/124'}];
 for(const mutate of cases){const m=mock(fixture());mutate(m.params);await assert.rejects(read(m.params),/manual review/);assert.equal(m.calls.length,0,mutate.toString())}
});
test('failed, malformed, incomplete and tampered responses never become publication evidence',async()=>{
 const changes=[
  (m)=>{m.paths.delete(pullPath)},(m)=>{m.paths.get(pullPath).head.ref='elsewhere'},(m)=>{m.paths.get(pullPath).base.sha=main},(m)=>{m.paths.get(branchPath).object.sha=main},(m)=>{m.paths.get(mainPath).object.sha=main},(m)=>{m.paths.get(`${base}/git/commits/${head}`).parents.push({sha:main})},
  (m)=>{m.paths.get(`${base}/compare/${parent}...${head}`).files[0].filename='injected.js'},(m)=>{m.paths.get(`${base}/git/trees/${baseTreeSha}?recursive=1`).truncated=true},(m)=>{m.paths.get(`${base}/git/trees/${headTreeSha}?recursive=1`).tree[0].mode='100755'},
  (m,input)=>{m.paths.get(`${base}/git/blobs/${input.baseTree.tree[0].sha}`).content='!!!!'},(m,input)=>{m.paths.get(`${base}/git/blobs/${input.baseTree.tree[0].sha}`).size++},(m,input)=>{m.paths.get(`${base}/git/blobs/${input.baseTree.tree[0].sha}`).sha=main},(m,input)=>{m.paths.get(`${base}/git/blobs/${input.baseTree.tree[0].sha}`).truncated=true},(m,input)=>{m.paths.get(`${base}/git/blobs/${input.baseTree.tree[0].sha}`).size=30*1024*1024},
 ];
 for(const change of changes){const input=fixture(),m=mock(input);change(m,input);await assert.rejects(read(m.params),/manual review/,change.toString())}
});
test('branch, base or pull movements during reads are detected without claiming atomicity',async()=>{
 for(const changedPath of [branchPath,mainPath,pullPath]){
  const m=mock(fixture());let seen=0;const prior=m.params.get;
  m.params.get=async p=>{const result=await prior(p);if(p===changedPath&&++seen===2){if(p===pullPath)result.state='closed';else result.object.sha=main}return result};
  await assert.rejects(read(m.params),/manual review/,changedPath);
 }
});
test('blob validation rejects invalid UTF-8 even when its Git hash is consistent',async()=>{
 const input=fixture(),bytes=Buffer.from([0xff]),bad=crypto.createHash('sha1').update('blob 1\0').update(bytes).digest('hex'),entry=input.baseTree.tree.find(x=>x.path==='index.html');entry.sha=bad;
 const m=mock(input);m.paths.set(`${base}/git/blobs/${bad}`,{sha:bad,size:1,encoding:'base64',content:'/w=='});
 await assert.rejects(read(m.params),/manual review/);
});
test('reader rejects malformed unrelated entries in either tree before accepting evidence',async()=>{
 for(const treeSha of [baseTreeSha,headTreeSha])for(const edit of [
  tree=>{delete tree.tree.find(e=>e.path==='other.txt').sha},
  tree=>{tree.tree.find(e=>e.path==='other.txt').type='invalid'},
  tree=>{tree.tree.push({path:'other.txt/nested',type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree=tree.tree.filter(e=>e.path!=='data')},
 ]){const m=mock(fixture());edit(m.paths.get(`${base}/git/trees/${treeSha}?recursive=1`));await assert.rejects(read(m.params),/manual review/)}
});
