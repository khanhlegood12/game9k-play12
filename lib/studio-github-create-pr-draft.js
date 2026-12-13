'use strict';
// UNWIRED EXPERIMENT. Nothing here should be connected to GitHub until the
// complete authorization, durable request identity, route-inventory, database
// claim/revision and deployment design has been reviewed. `get`, `post`,
// `probeBranch` and `listPulls` are trusted server adapters, not browser input.
// Only tests with fictional, in-memory adapters should call this function.
const {prepareClaimedPublicationDraft}=require('./studio-publication-bridge-draft');
const {loadBaseSnapshotDraft,readGitHubBranchEvidenceDraft,readGitHubPublicationEvidenceDraft}=require('./studio-github-evidence-reader-draft');
const base='/repos/khanhlegood2/giochi-playcombo',repo='khanhlegood2/giochi-playcombo';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,sha=/^[0-9a-f]{40}$/;
const urlPattern=/^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/[1-9]\d{0,14}$/;
const unavailable=()=>{throw Error('PR operation requires manual review')};
function bodyFor(submission,details,admin){
 if(!uuid.test(submission?.id||'')||!uuid.test(details?.review_revision||'')||!uuid.test(admin||''))unavailable();
 // The body is public. It contains only the submitted game details and the
 // authenticated admin ID, never internal tokens or untrusted Markdown syntax.
 const data={submission_id:submission.id,review_revision:details.review_revision,admin_id:admin,studio_name:submission.studio_name,title:submission.titolo,url:submission.url,image:submission.img,english:submission.desc,language:details.language,local_description:details.local_description,category_key:submission.categoria,reviewed_category_name:details.reviewed_category_name};
 for(const key of ['studio_name','title','url','image','english','language','category_key'])if(typeof data[key]!=='string'||!data[key])unavailable();
 if(data.studio_name.length>200||data.title.length>240||data.url.length>2048||data.image.length>2048||data.english.length>3000||data.language.length>8||data.category_key.length>60||!(data.local_description===null||typeof data.local_description==='string'&&data.local_description.length<=3000)||!(data.reviewed_category_name===null||typeof data.reviewed_category_name==='string'&&data.reviewed_category_name.length<=200))unavailable();
 const text=JSON.stringify(data,null,2),longest=Math.max(0,...Array.from(text.matchAll(/`+/g),match=>match[0].length)),fence='`'.repeat(Math.max(3,longest+1));
 return `## Studio submission\n\n${fence}json\n${text}\n${fence}\n\nReview the full catalog changes before merging. Only publication makes the game and category public.`;
}
function validPull(p,{branch,head,parent,body}){
 return !!p&&urlPattern.test(p.html_url||'')&&p.user?.login==='game9k-pr[bot]'&&p.state==='open'&&p.merged_at===null&&p.body===body&&p.base?.repo?.full_name===repo&&p.base?.ref==='main'&&p.base?.sha===parent&&p.head?.repo?.full_name===repo&&p.head?.ref===branch&&p.head?.sha===head;
}
function refSha(ref,name){if(ref?.ref!==`refs/heads/${name}`||ref.object?.type!=='commit'||!sha.test(ref.object.sha||''))unavailable();return ref.object.sha}
// Returns only an observed, verified GitHub PR; it never finalizes DB state or
// merges. Any POST failure, timeout, malformed response or session change is an
// ambiguous outcome: retry must inspect the deterministic branch and PR first.
// `checkpoint` must revalidate the admin and full immutable DB snapshot;
// `current` must synchronously fence the same session. Neither can by itself
// make database and GitHub writes atomic. `listPulls` must be an authenticated,
// complete query for this exact repo/head/base, including closed PRs; ambiguous
// pagination, malformed results or more than one result must fail closed.
async function createOrRecoverStudioPRDraft({get,post,probeBranch,listPulls,checkpoint,current,submission,details,expectedReviewRevision,adminId,reservedSlugs}={}){
 let attemptedWrite=false;
 try{
  if(typeof get!=='function'||typeof post!=='function'||typeof probeBranch!=='function'||typeof listPulls!=='function'||typeof checkpoint!=='function'||typeof current!=='function'||!uuid.test(submission?.id||'')||!uuid.test(submission?.studio_user_id||'')||!uuid.test(submission?.studio_profile_id||'')||submission.status!=='pr_creating'||!uuid.test(adminId||'')||!uuid.test(expectedReviewRevision||'')||details?.submission_id!==submission.id||details?.review_revision!==expectedReviewRevision||details?.category_reviewed!==true||!Array.isArray(reservedSlugs))unavailable();
  // Pin primitive fields before any await. The trusted checkpoint must compare
  // them to an authoritative DB snapshot rather than only matching revision.
  submission=Object.freeze({id:submission.id,studio_user_id:submission.studio_user_id,studio_profile_id:submission.studio_profile_id,status:submission.status,studio_name:submission.studio_name,titolo:submission.titolo,url:submission.url,img:submission.img,desc:submission.desc,categoria:submission.categoria});
  details=Object.freeze({submission_id:details.submission_id,review_revision:details.review_revision,category_reviewed:details.category_reviewed,reviewed_category_name:details.reviewed_category_name,proposed_category:details.proposed_category,language:details.language,local_description:details.local_description});
  reservedSlugs=Object.freeze([...reservedSlugs]);
  const id=submission.id,branch=`studio/submission-${id}`,body=bodyFor(submission,details,adminId),mainPath=`${base}/git/ref/heads/main`;
  const safeGet=async path=>{if(current()!==true)unavailable();const result=await get(path);if(current()!==true)unavailable();return result};
  const check=async()=>{if(current()!==true||await checkpoint({adminId,submission,details,expectedReviewRevision})!==true||current()!==true)unavailable()};
  const pullList=async()=>{const result=await listPulls({branch,base:'main'});if(current()!==true||!result||result.complete!==true||!Array.isArray(result.pulls)||result.pulls.length>1)unavailable();return result.pulls};
  await check();let pulls=await pullList();const probe=await probeBranch(branch);if(current()!==true||!probe||!['found','missing'].includes(probe.kind))unavailable();
  let head;
  if(probe.kind==='missing'){
   if(pulls.length)unavailable();
   const main=refSha(await safeGet(mainPath),'main'),commit=await safeGet(`${base}/git/commits/${main}`);
   if(current()!==true||commit?.sha!==main||!sha.test(commit?.tree?.sha||''))unavailable();
   const {snapshot,derivedReservedSlugs}=await loadBaseSnapshotDraft(safeGet,commit);
   const files=prepareClaimedPublicationDraft({...snapshot,submission,details,reservedSlugs:[...new Set([...derivedReservedSlugs,...reservedSlugs])]});
   if(current()!==true||refSha(await safeGet(mainPath),'main')!==main)unavailable();
   await check();attemptedWrite=true;
   const tree=await post(`${base}/git/trees`,{base_tree:commit.tree.sha,tree:Object.entries(files).map(([path,content])=>({path,mode:'100644',type:'blob',content}))});
   if(current()!==true||!sha.test(tree?.sha||''))unavailable();
   await check();const created=await post(`${base}/git/commits`,{message:`Add studio game ${id} at review ${expectedReviewRevision}`,tree:tree.sha,parents:[main]});
   if(current()!==true||!sha.test(created?.sha||''))unavailable();
   await check();await post(`${base}/git/refs`,{ref:`refs/heads/${branch}`,sha:created.sha});
   if(current()!==true)unavailable();head=created.sha;
  }else head=refSha(probe.ref,branch);
  await check();const branchEvidence=await readGitHubBranchEvidenceDraft({get:safeGet,submission,details,expectedReviewRevision,reservedSlugs});
  if(current()!==true||(head&&head!==branchEvidence.headSha))unavailable();
  head=branchEvidence.headSha;pulls=await pullList();
  if(!pulls.length){
   await check();attemptedWrite=true;
   const created=await post(`${base}/pulls`,{title:`Game submission ${id}`,head:branch,base:'main',body});
   if(current()!==true||!validPull(created,{branch,head,parent:branchEvidence.baseSha,body}))unavailable();
   pulls=[created];
  }
  if(!validPull(pulls[0],{branch,head,parent:branchEvidence.baseSha,body}))unavailable();
  await check();const pullUrl=pulls[0].html_url;
  const evidence=await readGitHubPublicationEvidenceDraft({get:safeGet,submission,details,expectedReviewRevision,reservedSlugs,pullUrl});
  if(current()!==true||evidence.headSha!==head||evidence.baseSha!==branchEvidence.baseSha)unavailable();
  // Pull body/author can change while evidence is collected. Check again, but
  // this is still only an observation and cannot replace a fenced DB finish.
  const number=urlPattern.exec(pullUrl)[0].split('/').at(-1),last=await safeGet(`${base}/pulls/${number}`);
  if(current()!==true||!validPull(last,{branch,head,parent:evidence.baseSha,body}))unavailable();
  await check();return {outcome:'verified',...evidence};
 }catch{return {outcome:attemptedWrite?'uncertain':'unavailable'}}
}
module.exports={createOrRecoverStudioPRDraft,bodyFor};
