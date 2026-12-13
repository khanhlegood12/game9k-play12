'use strict';
// Constructed GitHub responses and local catalog files; no network or writes.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifyGitHubPublicationDraft}=require('../lib/studio-github-publication-verifier-draft');
const {fixture,blob,id,revision,parent,head,main,baseTreeSha,headTreeSha,repo}=require('./helpers/fictional-github-evidence');
test('offline verifier accepts only exact reviewed changes at one parent and head',()=>{
 for(const newCategory of [true,false])for(const language of ['en','vi','fr']){
  const input=fixture({newCategory,language});assert.deepEqual(verifyGitHubPublicationDraft(input),{headSha:head,baseSha:parent,mainSha:parent,pullUrl:input.pull.html_url,reviewRevision:revision});
  input.submission.status='pr_open';input.submission.pr_url=input.pull.html_url;assert.equal(verifyGitHubPublicationDraft(input).pullUrl,input.pull.html_url);
 }
});
test('a later main forces revalidation rather than approving a stale category snapshot',()=>{
 const input=fixture();assert.equal(verifyGitHubPublicationDraft(input).mainSha,parent);
 input.mainRef.object.sha=main;Object.assign(input.mainComparison,{status:'ahead',total_commits:1,requestedHeadSha:main});assert.throws(()=>verifyGitHubPublicationDraft(input),/manual review/);
});
test('branch ancestry, PR identity and pinned snapshot fail closed',()=>{
 const mutations=[
  x=>{x.headCommit.parents.push({sha:main})},x=>{x.headCommit.parents[0].sha=main},x=>{x.mainRef.object.sha='NOT-A-SHA'},x=>{x.mainRef.object.type='tree'},x=>{x.mainComparison.total_commits=1},x=>{x.mainRef.object.sha=main;x.mainComparison.requestedHeadSha=main;x.mainComparison.status='ahead';x.mainComparison.total_commits=1},x=>{x.mainComparison.status='diverged'},x=>{x.mainComparison.merge_base_commit.sha=main},x=>{x.mainComparison.requestedHeadSha=main},x=>{x.branchComparison.requestedHeadSha=main},x=>{x.branchComparison.total_commits=2},x=>{x.branchComparison.commits[0].sha=main},
  x=>{x.pull.head.sha=main},x=>{x.pull.head.repo.full_name='other/repo'},x=>{x.pull.head.ref+='-other'},x=>{x.pull.base.ref='other'},x=>{x.pull.base.sha=main},x=>{x.pull.state='closed'},x=>{x.pull.merged_at='2026-01-01T00:00:00Z'},x=>{x.submission.status='pr_open';x.submission.pr_url='https://github.com/khanhlegood2/giochi-playcombo/pull/456'},x=>{x.details.category_reviewed=false},x=>{x.details.review_revision='bad'},x=>{x.expectedReviewRevision='33333333-3333-4333-8333-333333333333'},
 ];
 for(const mutate of mutations){const input=fixture();mutate(input);assert.throws(()=>verifyGitHubPublicationDraft(input),undefined,mutate.toString())}
});
test('offline verifier rejects extra changes, wrong modes, mismatched blobs and truncated trees',()=>{
 const mutations=[
  x=>{x.branchComparison.files.push({filename:'other.txt',status:'modified',sha:blob('Evil')})},x=>{x.branchComparison.files[0].status='renamed'},x=>{x.branchComparison.files[0].previous_filename='old'},x=>{x.branchComparison.files[0].sha=parent},x=>{x.branchComparison.files.push({...x.branchComparison.files[0]})},
  x=>{x.headTree.truncated=true},x=>{x.baseTree.truncated=true},x=>{x.baseTree.sha=headTreeSha},x=>{x.headTree.tree.push({...x.headTree.tree[0]})},x=>{x.headTree.tree.push({path:'secret',sha:head,type:'blob',mode:'100644'})},x=>{x.headTree.tree.find(f=>f.path==='other.txt').sha=head},x=>{x.headTree.tree.find(f=>f.path==='index.html').mode='100755'},x=>{x.headTree.tree.find(f=>f.path==='index.html').type='symlink'},x=>{x.baseTree.tree.find(f=>f.path==='data/categories.json').sha=head},x=>{x.baseFiles['index.html']+='tampered'},x=>{x.headFiles['index.html']+='tampered'},x=>{x.headFiles['index.html']='\ud800'},x=>{delete x.headFiles['index.html']},
 ];
 for(const mutate of mutations){const input=fixture();mutate(input);assert.throws(()=>verifyGitHubPublicationDraft(input),undefined,mutate.toString())}
});
test('matching malformed leaves or impossible ancestry in both trees cannot masquerade as unchanged content',()=>{
 const edits=[
  tree=>{delete tree.tree.find(e=>e.path==='other.txt').sha},
  tree=>{tree.tree.find(e=>e.path==='other.txt').sha='not-a-sha'},
  tree=>{tree.tree.find(e=>e.path==='other.txt').type='unknown'},
  tree=>{tree.tree.find(e=>e.path==='other.txt').mode='100666'},
  tree=>{tree.tree.find(e=>e.path==='data').mode='100644'},
  tree=>{tree.tree=tree.tree.filter(e=>e.path!=='data')},
  tree=>{tree.tree.push({path:'other.txt/child',type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree.push({path:'not-there/file',type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree.push({path:'./bad',type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree.push({path:'bad\\path',type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree.push({path:'bad\0path',type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree.push({path:'a'.repeat(4097),type:'blob',mode:'100644',sha:head})},
  tree=>{tree.tree=Array(100001).fill({path:'placeholder',type:'blob',mode:'100644',sha:head})},
 ];
 for(const edit of edits){const input=fixture();edit(input.baseTree);edit(input.headTree);assert.throws(()=>verifyGitHubPublicationDraft(input),/manual review/,edit.toString())}
});
