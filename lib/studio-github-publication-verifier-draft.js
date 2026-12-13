'use strict';
// OFFLINE PROTOTYPE ONLY: no GitHub access, authorization, branch creation,
// or publication. Every object must come from authenticated, immutable GitHub
// reads; never accept this evidence or the reserved route list from a client.
// This cannot make several remote reads atomic or replace a SHA-fenced merge.
const crypto=require('node:crypto');
const {prepareClaimedPublicationDraft,verifyClaimedPublicationDraft}=require('./studio-publication-bridge-draft');
const {deriveReservedRoutesDraft}=require('./studio-reserved-routes-draft');
const sha=/^[0-9a-f]{40}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const repo='khanhlegood2/giochi-playcombo';
const requiredBase=['index.html','data/categories.json','data/translations.json','data/descriptions-en.json','data/descriptions-vi.json','data/descriptions-multilingual.json'];
function fail(){throw Error('Publication evidence requires manual review')}
function object(x){return x&&typeof x==='object'&&!Array.isArray(x)}
function gitBlob(content){
 if(typeof content!=='string')fail();
 const bytes=Buffer.from(content,'utf8');
 // GitHub files used here must be bounded, lossless UTF-8, not binary files.
 if(bytes.length>25*1024*1024||bytes.toString('utf8')!==content)fail();
 return crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}
function treeMap(tree,expectedSha){
 if(!object(tree)||tree.sha!==expectedSha||tree.truncated!==false||!Array.isArray(tree.tree))fail();
 const map=new Map();for(const e of tree.tree){
  if(!object(e)||typeof e.path!=='string'||!e.path||map.has(e.path))fail();
  map.set(e.path,e);
 }
 return map;
}
function readVerified(tree,files,path){
 if(!object(files)||!Object.hasOwn(files,path))fail();
 const entry=tree.get(path),content=files[path];
 if(!entry||entry.type!=='blob'||entry.mode!=='100644'||!sha.test(entry.sha||'')||gitBlob(content)!==entry.sha)fail();
 return content;
}
function parseFile(text){try{return JSON.parse(text)}catch{fail()}}

// Verify an existing open PR from a claimed DB row. Callers must pin and
// authenticate each GitHub response, use a complete trusted route inventory,
// verify the current admin and DB claim, and re-check the head when merging.
// The comparison objects need requestedBaseSha/requestedHeadSha supplied by
// the trusted fetching adapter, corresponding to the exact immutable URL used.
// expectedReviewRevision must come from the server-side action fence, not a
// caller-controlled copy of the details object.
// This function intentionally returns evidence only, not permission to merge.
function verifyGitHubBranchDraft({submission,details,headCommit,baseCommit,mainRef,mainComparison,branchComparison,baseTree,headTree,baseFiles,headFiles,reservedSlugs,expectedReviewRevision}={}){
 const id=submission?.id,head=headCommit?.sha,parent=baseCommit?.sha,main=mainRef?.object?.sha;
 if(!uuid.test(id||'')||!uuid.test(expectedReviewRevision||'')||details?.review_revision!==expectedReviewRevision||!sha.test(head||'')||!sha.test(parent||'')||!sha.test(main||'')||head===parent||!sha.test(headCommit?.tree?.sha||'')||!sha.test(baseCommit?.tree?.sha||''))fail();
 if(!Array.isArray(headCommit.parents)||headCommit.parents.length!==1||headCommit.parents[0]?.sha!==parent)fail();
 // A stale ancestor can miss newly published category keys/names and route
 // changes. Conservatively demand the exact current main snapshot, even when
 // a later main commit was unrelated. The caller must still handle main moving
 // after this check; a head-only GitHub merge fence does not fence the base.
 if(mainRef?.ref!=='refs/heads/main'||mainRef?.object?.type!=='commit'||main!==parent||mainComparison?.requestedBaseSha!==parent||mainComparison?.requestedHeadSha!==main||mainComparison?.status!=='identical'||mainComparison?.total_commits!==0||mainComparison?.base_commit?.sha!==parent||mainComparison?.merge_base_commit?.sha!==parent)fail();
 if(branchComparison?.requestedBaseSha!==parent||branchComparison?.requestedHeadSha!==head||branchComparison?.status!=='ahead'||branchComparison?.total_commits!==1||branchComparison?.base_commit?.sha!==parent||branchComparison?.merge_base_commit?.sha!==parent||!Array.isArray(branchComparison?.commits)||branchComparison.commits.length!==1||branchComparison.commits[0]?.sha!==head||!Array.isArray(branchComparison.files))fail();
 const base=treeMap(baseTree,baseCommit.tree.sha),branchTree=treeMap(headTree,headCommit.tree.sha);
 if(!Array.isArray(reservedSlugs))fail();reservedSlugs=[...new Set([...deriveReservedRoutesDraft({tree:baseTree,files:baseFiles}),...reservedSlugs])];
 const source={};for(const path of requiredBase)source[path]=readVerified(base,baseFiles,path);
 const expected=prepareClaimedPublicationDraft({submission,details,reservedSlugs,html:source['index.html'],categories:parseFile(source['data/categories.json']),translations:parseFile(source['data/translations.json']),descriptions:{en:parseFile(source['data/descriptions-en.json']),vi:parseFile(source['data/descriptions-vi.json']),multilingual:parseFile(source['data/descriptions-multilingual.json'])}});
 const paths=new Set(Object.keys(expected));
 if(branchComparison.files.length!==paths.size)fail();
 for(const file of branchComparison.files){
  if(!object(file)||!paths.delete(file.filename)||file.status!=='modified'||file.previous_filename||file.sha!==branchTree.get(file.filename)?.sha)fail();
 }
 if(paths.size)fail();
 // Compare the entire immutable recursive tree, not just GitHub's diff list:
 // this also rejects hidden mode changes, unexpected files, renames and deletes.
 if(base.size!==branchTree.size)fail();
 for(const [path,b] of base){const h=branchTree.get(path);if(!h||b.type!==h.type||b.mode!==h.mode)fail();if(!Object.hasOwn(expected,path)&&b.type!=='tree'&&b.sha!==h.sha)fail()}
 const actual=Object.keys(expected).map(path=>({path,content:readVerified(branchTree,headFiles,path)}));
 verifyClaimedPublicationDraft(expected,actual);
 return {headSha:head,baseSha:parent,mainSha:main,reviewRevision:details.review_revision};
}
// Branch verification alone is not evidence that a PR exists. A trusted
// caller must independently verify the PR identity and its exact head.
function verifyGitHubPublicationDraft(input={}){
 const evidence=verifyGitHubBranchDraft(input),pull=input.pull,submission=input.submission;
 const branch=`studio/submission-${submission.id}`,urlPattern=/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d*$/;
 if(!object(pull)||!urlPattern.test(pull.html_url||'')||pull.state!=='open'||pull.merged_at!==null||pull.base?.repo?.full_name!==repo||pull.base?.ref!=='main'||pull.base?.sha!==evidence.baseSha||pull.head?.repo?.full_name!==repo||pull.head?.ref!==branch||pull.head?.sha!==evidence.headSha)fail();
 if(submission.status==='pr_open'&&submission.pr_url!==pull.html_url)fail();
 return {...evidence,pullUrl:pull.html_url};
}
module.exports={verifyGitHubPublicationDraft,verifyGitHubBranchDraft};
