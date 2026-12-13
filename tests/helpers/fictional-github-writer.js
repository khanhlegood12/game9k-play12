'use strict';
// In-memory GitHub simulation; no HTTP, real branches or credentials.
const assert=require('node:assert/strict');
const {bodyFor}=require('../../lib/studio-github-create-pr-draft');
const {fixture}=require('./fictional-github-evidence');
const {mock}=require('./fictional-github-transport');
const base='/repos/khanhlegood2/giochi-playcombo',admin='33333333-3333-4333-8333-333333333333';
function simulation({branchExists=false,pullExists=false,lost,fixtureOptions,inputOverride,adminId=admin}={}){
 const input=inputOverride||fixture(fixtureOptions),api=mock(input),calls=[],state={branchExists,pullExists,current:true,failCheckpoint:false,lost,lossUsed:false,refsCreated:0,pullsCreated:0};
 const id=input.submission.id,revision=input.expectedReviewRevision,parent=input.baseCommit.sha,head=input.headCommit.sha,headTreeSha=input.headTree.sha;
 const body=bodyFor(input.submission,input.details,adminId);input.pull.body=body;input.pull.user={login:'game9k-pr[bot]'};
 async function post(path,payload){
  calls.push({path,payload});let result;
  if(path===`${base}/git/trees`){assert.equal(payload.base_tree,input.baseCommit.tree.sha);assert.ok(payload.tree.length>=2);assert.ok(payload.tree.every(x=>x.mode==='100644'&&x.type==='blob'&&x.content===input.headFiles[x.path]));result={sha:headTreeSha}}
  else if(path===`${base}/git/commits`){assert.deepEqual(payload.parents,[parent]);assert.equal(payload.tree,headTreeSha);result={sha:head}}
  else if(path===`${base}/git/refs`){assert.equal(payload.ref,`refs/heads/studio/submission-${id}`);assert.equal(payload.sha,head);if(state.branchExists)throw Error('ref exists');state.branchExists=true;state.refsCreated++;result={}}
  else if(path===`${base}/pulls`){assert.equal(payload.head,`studio/submission-${id}`);assert.equal(payload.base,'main');assert.equal(payload.body,body);if(state.pullExists)throw Error('pull exists');state.pullExists=true;state.pullsCreated++;result=structuredClone(input.pull)}
  else throw Error('unexpected write');
  if(path===state.lost&&!state.lossUsed){state.lossUsed=true;throw Error('response lost after remote write')}
  return result;
 }
 const probeBranch=async branch=>{assert.equal(branch,`studio/submission-${id}`);return state.branchExists?{kind:'found',ref:{ref:`refs/heads/${branch}`,object:{type:'commit',sha:head}}}:{kind:'missing'}};
 const listPulls=async query=>{assert.deepEqual(query,{branch:`studio/submission-${id}`,base:'main'});return {complete:true,pulls:state.pullExists?[structuredClone(input.pull)]:[]}};
 const params={get:api.get,post,probeBranch,listPulls,checkpoint:async()=>!state.failCheckpoint,current:()=>state.current,submission:input.submission,details:input.details,expectedReviewRevision:revision,adminId,reservedSlugs:input.reservedSlugs};
 return {input,api,calls,state,params};
}
module.exports={simulation};
