'use strict';
// Fictional local integration, no GitHub or Supabase connection.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const {prepareClaimedPublicationDraft,verifyClaimedPublicationDraft}=require('../lib/studio-publication-bridge-draft');
const {verifyGitHubPublicationDraft}=require('../lib/studio-github-publication-verifier-draft');
const {readGitHubPublicationEvidenceDraft}=require('../lib/studio-github-evidence-reader-draft');
const {createGitHubReadTransportDraft}=require('../lib/studio-github-read-transport-draft');
const {createGitHubWriteTransportDraft}=require('../lib/studio-github-write-transport-draft');
const {mock}=require('./helpers/fictional-github-transport');
const {simulation}=require('./helpers/fictional-github-writer');
const {fictionalRouteFiles}=require('./helpers/fictional-route-files');
const {createOrRecoverStudioPRDraft}=require('../lib/studio-github-create-pr-draft');
const {createStudioPublicationCheckpointDraft}=require('../lib/studio-publication-checkpoint-draft');
const {createStudioSubmissionRetryDraft}=require('../lib/studio-submission-retry-draft');
const {createStudioReceiptLookupDraft}=require('../lib/studio-submission-receipt-lookup-draft');
const crypto=require('node:crypto');
const {translatedGameDescription}=require('../lib/game-description'),{extractGames}=require('../scripts/catalog-maintenance');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
const html='<script>const listaGiochi = [{"id":"old","titolo":"Old","url":"https://example.invalid/old","img":"https://example.invalid/old.png","desc":"Old","categoria":"puzzle"}];</script>';
const snapshot={html,categories:require('../data/categories.json'),translations:require('../data/translations.json'),descriptions:{en:{},vi:{},multilingual:{}},reservedSlugs:['account','admin','api','studio','studios','about','family','funding','whitepaper']};
test('fictional SQL review flows to deterministic tagged catalog changes and detects branch tampering',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));for(const file of ['studio_submission_details.sql','studio_submission_details_once.sql','studio_category_review_once.sql','studio_category_claim_compat.sql','studio_publication_checkpoint.sql','studio_submission_receipt_lookup.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+file,'utf8'));
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await db.exec('set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  // Simulate response loss after the database commits, then restore the exact
  // request from tab storage and retry against the same real SQL prototype.
  const stored=new Map(),storage={getItem:k=>stored.has(k)?stored.get(k):null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)};let lose=true,dispatches=0;
  const submissionClient={rpc(name,args){assert.equal(name,'game9k_submit_game_details_once_draft');dispatches++;return {abortSignal(){return this},then(resolve,reject){db.query('select public.game9k_submit_game_details_once_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',[args.p_expected_user,args.p_request_id,args.p_studio,args.p_title,args.p_url,args.p_image,args.p_english,args.p_language,args.p_local,args.p_category,args.p_proposal]).then(result=>{if(lose){lose=false;reject(Error('lost response'))}else resolve({data:result.rows[0].id,error:null})},reject)}}}};
  const retryConfig={ownerId:owner,storage,randomUUID:()=> 'cccccccc-cccc-4ccc-8ccc-000000000001',client:submissionClient,current:()=>true};
  let retry=createStudioSubmissionRetryDraft(retryConfig);assert.equal(retry.prepare({studio:'Studio',title:'Game',url:'https://example.invalid/game',image:'https://example.invalid/image',english:'English text',language:'vi',local:'Mô tả',category:null,proposal:'Word games'}),true);
  assert.deepEqual(await retry.send(),{state:'uncertain'});
  // Another device can observe a recorded receipt without seeing descriptions
  // or automatically issuing any submission retry.
  const lookupClient={rpc(name,args){assert.equal(name,'game9k_recent_submission_receipts_draft');return {abortSignal(){return db.query('select public.game9k_recent_submission_receipts_draft($1) result',[args.p_expected_user]).then(r=>({data:r.rows[0].result,error:null}))}}}};
  const observed=await createStudioReceiptLookupDraft({client:lookupClient,current:()=>true})(owner);assert.equal(observed.state,'observed');assert.equal(observed.items.length,1);assert.equal(observed.items[0].title,'Game');assert.equal(observed.items[0].requestId,'cccccccc-cccc-4ccc-8ccc-000000000001');assert.equal(dispatches,1);assert.doesNotMatch(JSON.stringify(observed),/English text|Mô tả|example\.invalid/);
  retry=createStudioSubmissionRetryDraft(retryConfig);const receipt=await retry.send();assert.equal(receipt.state,'confirmed');const id=receipt.submissionId;assert.equal(observed.items[0].submissionId,id);assert.equal(dispatches,2);assert.equal((await db.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,1);assert.equal(retry.acknowledge(id),true);
  await as(admin);let details=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0];let submission=(await db.query('select * from public.game9k_admin_submissions() where id=$1',[id])).rows[0];
  assert.throws(()=>prepareClaimedPublicationDraft({...snapshot,submission,details}),/Unreviewed/);
  const reviewRequest='aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
  const reviewed=(await db.query('select public.game9k_review_category_once_draft($1,$2,$3,$4,$5,$6) revision',[admin,reviewRequest,id,details.review_revision,'word-games','Word games'])).rows[0].revision;
  submission=(await db.query('select * from public.game9k_claim_reviewed_submission_compat_draft($1,$2,$3)',[admin,id,reviewed])).rows[0];details=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0];
  const files=prepareClaimedPublicationDraft({...snapshot,submission,details});const game=extractGames(files['index.html']).at(-1),vi=JSON.parse(files['data/descriptions-vi.json']),en=JSON.parse(files['data/descriptions-en.json']);assert.equal(game.categoria,'word-games');assert.equal(translatedGameDescription(game,'en',vi,{},en),'English text');assert.equal(translatedGameDescription(game,'vi',vi,{},en),'Mô tả');
  // Continue the fictional DB claim through immutable PR evidence. All GitHub
  // objects are local fixtures; their blobs are derived from exact file bytes.
  const parent='a'.repeat(40),head='b'.repeat(40),baseTreeSha='c'.repeat(40),headTreeSha='d'.repeat(40),repo='khanhlegood2/giochi-playcombo';
  const baseFiles={'index.html':snapshot.html,'data/categories.json':JSON.stringify(snapshot.categories),'data/translations.json':JSON.stringify(snapshot.translations),'data/descriptions-en.json':'{}','data/descriptions-vi.json':'{}','data/descriptions-multilingual.json':'{}','unrelated.txt':'Unchanged',...fictionalRouteFiles()};
  const branchFiles={...baseFiles,...files};const blob=v=>{const b=Buffer.from(v);return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')};
  const tree=v=>Object.entries(v).map(([path,content])=>({path,mode:'100644',type:'blob',sha:blob(content)}));
  const evidence={submission,details,expectedReviewRevision:reviewed,reservedSlugs:snapshot.reservedSlugs,baseFiles,headFiles:branchFiles,baseTree:{sha:baseTreeSha,truncated:false,tree:tree(baseFiles)},headTree:{sha:headTreeSha,truncated:false,tree:tree(branchFiles)},baseCommit:{sha:parent,tree:{sha:baseTreeSha}},headCommit:{sha:head,parents:[{sha:parent}],tree:{sha:headTreeSha}},mainRef:{ref:'refs/heads/main',object:{sha:parent,type:'commit'}},mainComparison:{requestedBaseSha:parent,requestedHeadSha:parent,status:'identical',total_commits:0,base_commit:{sha:parent},merge_base_commit:{sha:parent}},branchComparison:{requestedBaseSha:parent,requestedHeadSha:head,status:'ahead',total_commits:1,base_commit:{sha:parent},merge_base_commit:{sha:parent},commits:[{sha:head}],files:Object.keys(files).map(filename=>({filename,status:'modified',sha:blob(files[filename])}))},pull:{html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/123',state:'open',merged_at:null,base:{repo:{full_name:repo},ref:'main',sha:parent},head:{repo:{full_name:repo},ref:`studio/submission-${id}`,sha:head}}};
  assert.equal(verifyGitHubPublicationDraft(evidence).reviewRevision,details.review_revision);
  const transport=mock(evidence),get=createGitHubReadTransportDraft({token:'fictional-token',fetchImpl:async(url,options)=>{
   assert.equal(options.method,'GET');const parsed=new URL(url);assert.equal(parsed.origin,'https://api.github.com');const value=await transport.get(parsed.pathname+parsed.search),bytes=Buffer.from(JSON.stringify(value));
   return {status:200,redirected:false,url,headers:new Headers({'content-type':'application/json'}),body:new ReadableStream({start(c){c.enqueue(bytes);c.close()}})};
  }});assert.equal((await readGitHubPublicationEvidenceDraft({...transport.params,get})).reviewRevision,reviewed);assert.ok(transport.calls.length>0);
  assert.throws(()=>verifyGitHubPublicationDraft({...evidence,details:{...details,reviewed_category_name:'Tampered'}}));
  await assert.rejects(db.query('select public.game9k_review_category_once_draft($1,$2,$3,$4,$5,$6)',[admin,'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',id,reviewed,'arcade',null]),/Submission unavailable/);
  const changes=Object.entries(files).map(([path,content])=>({path,content}));assert.equal(verifyClaimedPublicationDraft(files,changes),true);assert.throws(()=>verifyClaimedPublicationDraft(files,[...changes,{path:'unexpected.js',content:'evil'}]),/Unexpected/);assert.throws(()=>verifyClaimedPublicationDraft(files,changes.map((f,i)=>i?f:{...f,content:f.content+'tamper'})),/changed/);
  assert.throws(()=>prepareClaimedPublicationDraft({...snapshot,submission,details:{...details,submission_id:owner}}),/mismatched/);assert.throws(()=>prepareClaimedPublicationDraft({...snapshot,submission,details:{...details,category_reviewed:false}}),/Unreviewed/);assert.throws(()=>prepareClaimedPublicationDraft({...snapshot,submission,details:{...details,proposed_category:null}}),/Invalid new category/);

  // Complete the local-only chain: SQL claim → fake GitHub creation → pinned
  // evidence → explicit DB finish. Nothing reaches an actual GitHub endpoint.
  const writer=simulation({inputOverride:evidence,adminId:admin}),branch=`studio/submission-${id}`,ghBase='/repos/khanhlegood2/giochi-playcombo';
  const fakeFetch=async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer fictional-token');const parsed=new URL(url),path=parsed.pathname+parsed.search;assert.equal(parsed.origin,'https://api.github.com');let status=200,value;
   if(options.method==='POST'){value=await inMemoryPost(path,JSON.parse(options.body));status=201}
   else if(path.startsWith(`${ghBase}/pulls?`)){value=(await inMemoryList({branch,base:'main'})).pulls}
   else if(path===`${ghBase}/git/ref/heads/${branch}`&&!writer.state.branchExists){status=404;value={}}
   else value=await writer.api.get(path);
   const bytes=Buffer.from(JSON.stringify(value));return {status,redirected:false,url,headers:new Headers({'content-type':'application/json'}),body:new ReadableStream({start(c){c.enqueue(bytes);c.close()}})};
  };
  const strictGet=createGitHubReadTransportDraft({token:'fictional-token',fetchImpl:fakeFetch}),strictPost=createGitHubWriteTransportDraft({token:'fictional-token',fetchImpl:fakeFetch});
  const inMemoryPost=writer.params.post,inMemoryList=writer.params.listPulls;
  // The fake network calls the in-memory implementations, not the wrappers.
  writer.params.get=strictGet;writer.params.probeBranch=strictGet.probeBranch;writer.params.listPulls=strictGet.listPulls;writer.params.post=strictPost;
  const fakeClient={rpc(name,args){assert.equal(name,'game9k_publication_checkpoint_draft');return {abortSignal(){return this},then(resolve,reject){db.query('select public.game9k_publication_checkpoint_draft($1,$2,$3,$4::jsonb,$5::jsonb) ok',[args.p_expected_admin,args.p_submission,args.p_expected_revision,JSON.stringify(args.p_submission_snapshot),JSON.stringify(args.p_details_snapshot)]).then(result=>resolve({data:result.rows[0].ok,error:null}),()=>resolve({data:null,error:{message:'denied'}})).catch(reject)}}}};
  writer.params.checkpoint=createStudioPublicationCheckpointDraft({client:fakeClient,current:writer.params.current});

  const submissionKeys=['id','studio_user_id','studio_profile_id','status','studio_name','titolo','url','img','desc','categoria'];
  const detailsKeys=['submission_id','review_revision','category_reviewed','reviewed_category_name','proposed_category','language','local_description'];
  const subset=(row,keys)=>Object.fromEntries(keys.map(key=>[key,row[key]])),ss=subset(submission,submissionKeys),ds=subset(details,detailsKeys);
  const checkpoint=(actor=admin,s=ss,d=ds,revision=reviewed)=>db.query('select public.game9k_publication_checkpoint_draft($1,$2,$3,$4::jsonb,$5::jsonb) ok',[actor,id,revision,JSON.stringify(s),JSON.stringify(d)]);
  assert.equal((await checkpoint()).rows[0].ok,true);
  for(const key of submissionKeys){const value={...ss,[key]:ss[key]===null?'changed':null};await assert.rejects(checkpoint(admin,value,ds),/unavailable/,key)}
  for(const key of detailsKeys){const value={...ds,[key]:ds[key]===null?'changed':null};await assert.rejects(checkpoint(admin,ss,value),/unavailable/,key)}
  await assert.rejects(checkpoint(admin,{...ss,extra:'x'},ds),/unavailable/);const missing={...ds};delete missing.local_description;await assert.rejects(checkpoint(admin,ss,missing),/unavailable/);
  await assert.rejects(checkpoint(admin,ss,ds,owner),/unavailable/);await assert.rejects(checkpoint(owner),/unavailable/);await as(owner);await assert.rejects(checkpoint(),/unavailable/);await as(admin);
  await db.exec('begin isolation level repeatable read');await assert.rejects(checkpoint(),/Unsupported transaction isolation/);await db.exec('rollback');
  await db.exec('reset role');await db.query('delete from public.game9k_admins where user_id=$1',[admin]);await db.exec('set role authenticated');await as(admin);await assert.rejects(checkpoint(),/unavailable/);
  await db.exec('reset role');await db.query('insert into public.game9k_admins values($1)',[admin]);await db.exec('set role authenticated');await as(admin);
  // Even another authorized admin cannot inherit this in-flight claim.
  await db.exec('reset role');await db.query('insert into public.game9k_admins values($1)',[owner]);await db.exec('set role authenticated');await as(owner);await assert.rejects(checkpoint(owner),/unavailable/);await db.exec('reset role');await db.query('delete from public.game9k_admins where user_id=$1',[owner]);await db.exec('set role authenticated');await as(admin);
  const created=await createOrRecoverStudioPRDraft(writer.params);assert.equal(created.outcome,'verified');assert.equal(created.reviewRevision,reviewed);assert.equal(writer.state.refsCreated,1);assert.equal(writer.state.pullsCreated,1);
  assert.equal((await db.query('select status from public.game9k_submissions where id=$1',[id])).rows[0].status,'pr_creating');
  assert.equal((await createOrRecoverStudioPRDraft(writer.params)).pullUrl,created.pullUrl);assert.equal(writer.state.refsCreated,1);assert.equal(writer.state.pullsCreated,1);
  await db.query('select public.game9k_finish_submission_pr($1,$2)',[id,created.pullUrl]);
  await assert.rejects(checkpoint(),/unavailable/);
  const open=(await db.query('select * from public.game9k_admin_submissions() where id=$1',[id])).rows[0];assert.equal(open.status,'pr_open');assert.equal(open.pr_url,created.pullUrl);
  assert.equal((await readGitHubPublicationEvidenceDraft({...writer.params,submission:open,pullUrl:created.pullUrl})).headSha,head);

 }finally{await db.close()}
});
