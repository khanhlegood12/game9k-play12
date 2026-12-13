'use strict';
// UNWIRED EXPERIMENT. The supplied get function MUST perform authenticated
// GETs against api.github.com only, with bounded responses, redirects disabled,
// a deadline, and no user-controlled origin. Never expose it to a browser.
// All claims, permissions, request/session fences and route inventory remain
// the responsibility of a trusted server. This reader cannot authorize merge.
const crypto=require('node:crypto');
const {TextDecoder}=require('node:util');
const {prepareClaimedPublicationDraft}=require('./studio-publication-bridge-draft');
const {verifyGitHubBranchDraft}=require('./studio-github-publication-verifier-draft');
const {deriveReservedRoutesDraft}=require('./studio-reserved-routes-draft');
const base='/repos/khanhlegood2/giochi-playcombo',repo='khanhlegood2/giochi-playcombo';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sha=/^[0-9a-f]{40}$/;
const prUrl=/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/([1-9]\d{0,14})$/;
const required=['index.html','data/categories.json','data/translations.json','data/descriptions-en.json','data/descriptions-vi.json','data/descriptions-multilingual.json'];
const configFiles=['next.config.mjs','vercel.json','package.json','package-lock.json','scripts/prepare-next.js','scripts/catalog-maintenance.js'];
const limit=25*1024*1024;
const fail=()=>{throw Error('Publication evidence unavailable; manual review required')};
function matchPull(pr,url,branch,head,parent){return !!pr&&pr.html_url===url&&pr.state==='open'&&pr.merged_at===null&&pr.base?.repo?.full_name===repo&&pr.base?.ref==='main'&&(!parent||pr.base?.sha===parent)&&pr.head?.repo?.full_name===repo&&pr.head?.ref===branch&&pr.head?.sha===head}
function refSha(ref,name){if(ref?.ref!==`refs/heads/${name}`||ref.object?.type!=='commit'||!sha.test(ref.object.sha||''))fail();return ref.object.sha}
function indexTree(tree,treeSha){
 if(!tree||tree.sha!==treeSha||tree.truncated!==false||!Array.isArray(tree.tree)||tree.tree.length>100000)fail();
 const map=new Map();for(const item of tree.tree){if(!item||typeof item.path!=='string'||!item.path||map.has(item.path))fail();map.set(item.path,item)}return map;
}
async function readBlob(get,tree,path){
 const entry=tree.get(path);if(!entry||entry.type!=='blob'||entry.mode!=='100644'||!sha.test(entry.sha||''))fail();
 const blob=await get(`${base}/git/blobs/${entry.sha}`);
 if(!blob||blob.sha!==entry.sha||blob.encoding!=='base64'||blob.truncated===true||!Number.isSafeInteger(blob.size)||blob.size<0||blob.size>limit||typeof blob.content!=='string'||blob.content.length>Math.ceil(limit*4/3)+1000000)fail();
 const encoded=blob.content.replace(/[\r\n]/g,'');
 if(encoded.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))fail();
 const data=Buffer.from(encoded,'base64');if(data.length!==blob.size||data.toString('base64')!==encoded)fail();
 if(crypto.createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex')!==entry.sha)fail();
 let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data)}catch{fail()}
 // Git blobs are text files; SQL/JSON cannot represent zero bytes safely.
 if(text.includes('\0'))fail();return text;
}
function parse(text){try{return JSON.parse(text)}catch{fail()}}

// All response objects are fetched at SHAs read here, not caller-supplied SHAs.
// The following helper loads the entire snapshot used to derive a change.
// It makes no claim about live authorization or the safety of reserved slugs.
async function loadBaseSnapshotDraft(get,baseCommit){
 if(typeof get!=='function'||!sha.test(baseCommit?.sha||'')||!sha.test(baseCommit?.tree?.sha||''))fail();
 const baseTree=await get(`${base}/git/trees/${baseCommit.tree.sha}?recursive=1`),tree=indexTree(baseTree,baseCommit.tree.sha),baseFiles={};
 for(const path of [...required,...configFiles])baseFiles[path]=await readBlob(get,tree,path);
 const derivedReservedSlugs=deriveReservedRoutesDraft({tree:baseTree,files:baseFiles});
 return {baseTree,baseFiles,derivedReservedSlugs,snapshot:{html:baseFiles['index.html'],categories:parse(baseFiles['data/categories.json']),translations:parse(baseFiles['data/translations.json']),descriptions:{en:parse(baseFiles['data/descriptions-en.json']),vi:parse(baseFiles['data/descriptions-vi.json']),multilingual:parse(baseFiles['data/descriptions-multilingual.json'])}}};
}
function validateInput(get,submission,details,expectedReviewRevision,reservedSlugs){
 if(typeof get!=='function'||!uuid.test(submission?.id||'')||!['pr_creating','pr_open'].includes(submission.status)||!uuid.test(expectedReviewRevision||'')||details?.submission_id!==submission.id||details?.category_reviewed!==true||details?.review_revision!==expectedReviewRevision||!Array.isArray(reservedSlugs))fail();
}
// This checks a branch only; it does not imply that a PR exists or that any
// GitHub operation is authorized. Callers must independently verify the PR.
async function readGitHubBranchEvidenceDraft({get,submission,details,expectedReviewRevision,reservedSlugs}={}){
 try{
  validateInput(get,submission,details,expectedReviewRevision,reservedSlugs);
  const branch=`studio/submission-${submission.id}`,branchPath=`${base}/git/ref/heads/${branch}`,mainPath=`${base}/git/ref/heads/main`;
  const head=refSha(await get(branchPath),branch),headCommit=await get(`${base}/git/commits/${head}`);
  if(headCommit?.sha!==head||!sha.test(headCommit.tree?.sha||'')||!Array.isArray(headCommit.parents)||headCommit.parents.length!==1||!sha.test(headCommit.parents[0]?.sha||''))fail();
  const parent=headCommit.parents[0].sha;if(parent===head)fail();const mainRef=await get(mainPath);if(refSha(mainRef,'main')!==parent)fail();
  const baseCommit=await get(`${base}/git/commits/${parent}`);if(baseCommit?.sha!==parent||!sha.test(baseCommit.tree?.sha||''))fail();
  const mainComparison={...await get(`${base}/compare/${parent}...${parent}`),requestedBaseSha:parent,requestedHeadSha:parent};
  const branchComparison={...await get(`${base}/compare/${parent}...${head}`),requestedBaseSha:parent,requestedHeadSha:head};
  const {baseTree,baseFiles,snapshot,derivedReservedSlugs}=await loadBaseSnapshotDraft(get,baseCommit),headTree=await get(`${base}/git/trees/${headCommit.tree.sha}?recursive=1`),b=indexTree(headTree,headCommit.tree.sha);
  reservedSlugs=[...new Set([...derivedReservedSlugs,...reservedSlugs])];
  const expected=prepareClaimedPublicationDraft({...snapshot,submission,details,reservedSlugs});
  const headFiles={};for(const path of Object.keys(expected))headFiles[path]=await readBlob(get,b,path);
  const evidence=verifyGitHubBranchDraft({submission,details,expectedReviewRevision,reservedSlugs,headCommit,baseCommit,mainRef,mainComparison,branchComparison,baseTree,headTree,baseFiles,headFiles});
  if(refSha(await get(branchPath),branch)!==head||refSha(await get(mainPath),'main')!==parent)fail();
  return evidence;
 }catch{fail()}
}
// Re-read PR and branch evidence. Data, revision, URL and route inventory must
// come from trusted server state; these reads cannot close a later TOCTOU race.
async function readGitHubPublicationEvidenceDraft({get,submission,details,pullUrl,expectedReviewRevision,reservedSlugs}={}){
 try{
  validateInput(get,submission,details,expectedReviewRevision,reservedSlugs);
  const match=prUrl.exec(pullUrl||'');if(!match||(submission.status==='pr_open'&&submission.pr_url!==pullUrl))fail();
  const branch=`studio/submission-${submission.id}`,pullPath=`${base}/pulls/${match[1]}`;
  const pull=await get(pullPath),head=pull?.head?.sha;if(!sha.test(head||'')||!matchPull(pull,pullUrl,branch,head))fail();
  const evidence=await readGitHubBranchEvidenceDraft({get,submission,details,expectedReviewRevision,reservedSlugs});
  if(evidence.headSha!==head||!matchPull(pull,pullUrl,branch,head,evidence.baseSha)||!matchPull(await get(pullPath),pullUrl,branch,head,evidence.baseSha))fail();
  return {...evidence,pullUrl};
 }catch{fail()}
}
module.exports={readGitHubPublicationEvidenceDraft,readGitHubBranchEvidenceDraft,loadBaseSnapshotDraft};
