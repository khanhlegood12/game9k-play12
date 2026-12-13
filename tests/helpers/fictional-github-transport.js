'use strict';
// Entirely synthetic GitHub transport for tests, does not access the network.
function mock(input){
 const base='/repos/khanhlegood2/giochi-playcombo',branch=`studio/submission-${input.submission.id}`,head=input.headCommit.sha,parent=input.baseCommit.sha,number=input.pull.html_url.split('/').at(-1);
 const branchPath=`${base}/git/ref/heads/${branch}`,mainPath=`${base}/git/ref/heads/main`,pullPath=`${base}/pulls/${number}`,paths=new Map(),calls=[];
 paths.set(pullPath,input.pull);paths.set(branchPath,{ref:`refs/heads/${branch}`,object:{sha:head,type:'commit'}});paths.set(mainPath,input.mainRef);
 paths.set(`${base}/git/commits/${head}`,input.headCommit);paths.set(`${base}/git/commits/${parent}`,input.baseCommit);
 paths.set(`${base}/compare/${parent}...${parent}`,input.mainComparison);paths.set(`${base}/compare/${parent}...${head}`,input.branchComparison);
 paths.set(`${base}/git/trees/${input.baseTree.sha}?recursive=1`,input.baseTree);paths.set(`${base}/git/trees/${input.headTree.sha}?recursive=1`,input.headTree);
 for(const [tree,files] of [[input.baseTree,input.baseFiles],[input.headTree,input.headFiles]])for(const e of tree.tree){if(e.type!=='blob'||!Object.hasOwn(files,e.path))continue;const data=Buffer.from(files[e.path],'utf8');paths.set(`${base}/git/blobs/${e.sha}`,{sha:e.sha,encoding:'base64',size:data.length,content:data.toString('base64').replace(/(.{76})/g,'$1\n')})}
 const get=async path=>{calls.push(path);if(!paths.has(path))throw Error('unexpected request');return structuredClone(paths.get(path))};
 const params={get,submission:input.submission,details:input.details,pullUrl:input.pull.html_url,expectedReviewRevision:input.expectedReviewRevision,reservedSlugs:input.reservedSlugs};
 return {paths,calls,get,params};
}
module.exports={mock};
