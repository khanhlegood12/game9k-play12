'use strict';
// Offline integration only: fictional clients call disabled SQL in disposable
// PGlite via an in-process adapter. There is no HTTP, GitHub or publication.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PGlite}=require('@electric-sql/pglite');
const {createMultilingualSubmissionCoordinatorDraft:submissionCoordinator}=require('../lib/studio-multilingual-submission-coordinator-draft');
const {createMultilingualReviewCoordinatorDraft:reviewCoordinator}=require('../lib/studio-multilingual-review-coordinator-draft');
const {previewMultilingualPublicationDraft:preview}=require('../lib/studio-multilingual-publication-preview-draft');
const {LANGUAGES,validateCategoryProposal}=require('../lib/studio-submission-content'),{extractGames}=require('../scripts/catalog-maintenance'),{translatedGameDescription,sourceDescriptionLanguage}=require('../lib/game-description');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
const signatures=['public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text)','public.game9k_prepare_multilingual_receipt_by_request(uuid,uuid)','public.game9k_prepare_multilingual_category_review(uuid,uuid,uuid,uuid,text,text,text)','public.game9k_prepare_multilingual_review_snapshot(uuid,uuid)'];
const snapshot={html:'<script>const listaGiochi = [{"id":"old","titolo":"Old","url":"https://example.invalid/old","img":"https://example.invalid/old.png","desc":"Old","categoria":"puzzle"}];</script>',categories:require('../data/categories.json'),translations:require('../data/translations.json'),descriptions:{en:{},vi:{},multilingual:{}},reservedSlugs:['account','admin','api','studio','studios','about','family','funding','whitepaper']};
const local={vi:'Mô tả',zh:'中文说明',es:'Descripción',hi:'विवरण',ar:'وصف',fr:'Description française',pt:'Descrição',ru:'Описание',ja:'日本語の説明',ko:'한국어 설명',it:'Descrizione'};
const queries={
 game9k_prepare_multilingual_submission:['select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) result',['p_expected_user','p_request_id','p_studio','p_title','p_url','p_image','p_english','p_language','p_local','p_category','p_proposal']],
 game9k_prepare_multilingual_receipt_by_request:['select public.game9k_prepare_multilingual_receipt_by_request($1,$2) result',['p_expected_user','p_request_id']],
 game9k_prepare_multilingual_category_review:['select public.game9k_prepare_multilingual_category_review($1,$2,$3,$4,$5,$6,$7) result',['p_expected_admin','p_request_id','p_submission','p_expected_revision','p_kind','p_key','p_name']],
 game9k_prepare_multilingual_review_snapshot:['select public.game9k_prepare_multilingual_review_snapshot($1,$2) result',['p_expected_admin','p_submission']]
};
test('coordinated multilingual submission and review survive lost responses and preview all 12 languages without publication',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const signature of signatures)for(const role of ['public','anon','authenticated','service_role'])assert.equal((await db.query('select has_function_privilege($1,$2,$3) ok',[role,signature,'EXECUTE'])).rows[0].ok,false);
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  const before=JSON.stringify(snapshot),registry=(await db.query('select * from public.game9k_category_registry order by category_key')).rows;
  await db.exec(`grant execute on function ${signatures.join(',')} to authenticated;set role authenticated`);
  const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  let loseSubmission=false,loseReview=false;const calls=[];
  const client={rpc(name,args){calls.push({name,args:{...args}});return {abortSignal(){const q=queries[name];if(!q)throw Error('Unexpected RPC');return db.query(q[0],q[1].map(k=>args[k])).then(result=>{if(name==='game9k_prepare_multilingual_submission'&&loseSubmission){loseSubmission=false;throw Error('fictional lost submission response')}if(name==='game9k_prepare_multilingual_category_review'&&loseReview){loseReview=false;throw Error('fictional lost review response')}return {data:result.rows[0].result,error:null}})}}}};
  const config={client,randomUUID,current:()=>true,getSessionRevision:()=>0};
  for(const [index,language] of LANGUAGES.entries()){
   await as(owner);const proposal=index%2===0,request={studio:'Studio',title:`Game ${language}`,url:`https://example.invalid/game-${language}`,image:'https://example.invalid/image',english:`English ${language}`,language,local:language==='en'?null:local[language],category:proposal?null:'puzzle',proposal:proposal?`Genre ${language}`:null};
   const send=submissionCoordinator({...config,ownerId:owner});assert.equal(send.prepare(request),true);loseSubmission=index%3===0;
   if(loseSubmission){assert.deepEqual(await send.send(),{state:'uncertain'});const observed=await send.observe();assert.equal(observed.state,'observed');assert.equal(send.inspect().state,'uncertain');assert.equal(send.acknowledge(observed.submissionId),false)}
   const submitted=await send.send();assert.equal(submitted.state,'confirmed');const id=submitted.submissionId;assert.equal(send.acknowledge(id),true);
   const attempts=calls.filter(x=>x.name==='game9k_prepare_multilingual_submission'&&x.args.p_request_id===calls.filter(y=>y.name==='game9k_prepare_multilingual_submission').at(-1).args.p_request_id);if(index%3===0){assert.equal(attempts.length,2);assert.deepEqual(attempts[0].args,attempts[1].args)}else assert.equal(attempts.length,1);
   await as(admin);const review=reviewCoordinator({...config,adminId:admin,submissionId:id}),initial=await review.load();assert.equal(initial.state,'ready');assert.equal(initial.snapshot.english,request.english);assert.equal(initial.snapshot.local_description,request.local);assert.equal(initial.snapshot.category,proposal?null:'puzzle');
   // Admin may edit a new proposal or select another existing category. No
   // existing global name is supplied or modified.
   const decision=proposal?{kind:'new',key:`genre-${language}`,name:`Reviewed ${language}`}:{kind:'existing',key:'sports',name:null};assert.equal(review.prepare(decision),true);loseReview=index%3===1;
   if(loseReview){assert.deepEqual(await review.send(),{state:'uncertain'});assert.deepEqual(await review.load(),{state:'unavailable'})}
   const reviewed=await review.send();assert.equal(reviewed.state,'confirmed');const again=await review.load();assert.equal(again.state,'ready');assert.equal(again.snapshot.review_revision,reviewed.revision);
   const reviewAttempts=calls.filter(x=>x.name==='game9k_prepare_multilingual_category_review'&&x.args.p_submission===id);assert.equal(reviewAttempts.length,index%3===1?2:1);if(reviewAttempts.length===2)assert.deepEqual(reviewAttempts[0].args,reviewAttempts[1].args);
   await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[id]),/Multilingual publication unavailable/);
   await db.exec('reset role');const submission=(await db.query('select * from public.game9k_submissions where id=$1',[id])).rows[0],metadata=(await db.query('select * from public.game9k_submission_multilingual where submission_id=$1',[id])).rows[0];
   assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_category_history where submission_id=$1',[id])).rows[0].n,1);
   assert.throws(()=>preview({...snapshot,submission,metadata,expectedRevision:initial.snapshot.review_revision}),/Stale/);
   const files=preview({...snapshot,submission,metadata,expectedRevision:reviewed.revision}),game=extractGames(files['index.html']).at(-1),en=JSON.parse(files['data/descriptions-en.json']),vi=files['data/descriptions-vi.json']?JSON.parse(files['data/descriptions-vi.json']):{},multi=files['data/descriptions-multilingual.json']?JSON.parse(files['data/descriptions-multilingual.json']):{};
   assert.equal(game.categoria,decision.key);assert.equal(game.desc,request.english);assert.equal(sourceDescriptionLanguage(game,en),'en');
   for(const viewer of LANGUAGES)assert.equal(translatedGameDescription(game,viewer,vi,multi,en),viewer==='en'?request.english:viewer===language?request.local:null,`${language}:${viewer}`);
   if(proposal){const categories=JSON.parse(files['data/categories.json']),translations=JSON.parse(files['data/translations.json']);assert.deepEqual(categories.slice(0,-1),snapshot.categories);assert.equal(categories.at(-1).slug,decision.key);for(const lang of LANGUAGES){assert.deepEqual(translations[lang][13].slice(0,-1),snapshot.translations[lang][13]);assert.equal(translations[lang][13].at(-1),decision.name)}}else{assert.equal(files['data/categories.json'],undefined);assert.equal(files['data/translations.json'],undefined)}
   assert.equal(JSON.stringify(snapshot),before);await db.exec('set role authenticated');
   if(index===0){
    // A later admin decision invalidates the earlier receipt/preview. The
    // new decision changes this game only, not any published category name.
    assert.equal(review.prepare({kind:'existing',key:'arcade',name:null}),true);const changed=await review.send();assert.equal(changed.state,'confirmed');assert.notEqual(changed.revision,reviewed.revision);
    await db.exec('reset role');const updatedSubmission=(await db.query('select * from public.game9k_submissions where id=$1',[id])).rows[0],updatedMetadata=(await db.query('select * from public.game9k_submission_multilingual where submission_id=$1',[id])).rows[0];
    assert.throws(()=>preview({...snapshot,submission:updatedSubmission,metadata:updatedMetadata,expectedRevision:reviewed.revision}),/Stale/);const revised=preview({...snapshot,submission:updatedSubmission,metadata:updatedMetadata,expectedRevision:changed.revision});assert.equal(extractGames(revised['index.html']).at(-1).categoria,'arcade');assert.equal(revised['data/categories.json'],undefined);assert.equal(revised['data/translations.json'],undefined);assert.equal(updatedMetadata.proposed_category,request.proposal);
    assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_category_history where submission_id=$1',[id])).rows[0].n,2);await db.exec('set role authenticated');
   }
  }
  // Check the same invalid proposal inputs through the local preview rule and
  // actual disabled SQL; failed writes must not leave extra submissions.
  await as(owner);for(const name of [' ', 'name\t','\nname','😀'.repeat(101),' '.repeat(100)+'X']){
   assert.throws(()=>validateCategoryProposal(name),/Invalid category name/);
   await assert.rejects(db.query(queries.game9k_prepare_multilingual_submission[0],[owner,randomUUID(),'Studio','Bad game','https://example.invalid/bad','https://example.invalid/image','English','en',null,null,name]));
  }
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,LANGUAGES.length);assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_requests')).rows[0].n,LANGUAGES.length);assert.deepEqual((await db.query('select * from public.game9k_category_registry order by category_key')).rows,registry);
 }finally{await db.close()}
});
