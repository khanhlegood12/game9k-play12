'use strict';
// Local PGlite prototype only. Never connects to a Supabase project.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';
const submit='select public.game9k_submit_game_details_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id';
const args=[owner,'Studio','Game','https://example.invalid/game','https://example.invalid/img','English','vi','Tiếng Việt',null,'Word games'];
test('fictional SQL prototype stores descriptions atomically and fences category review and PR claims',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await db.exec(fs.readFileSync('supabase/drafts/studio_submission_details.sql','utf8'));
  // This finite corpus checks the exact trim -> NFKC -> neutral-ICU-lower
  // pipeline against JavaScript. It does not prove all Unicode or versions.
  const catalog=require('../data/translations.json'),groups=require('../data/categories.json');
  const samples=['МОСКВА','москва','İ','ΟΣ','STRAẞE','CAFÉ','ＡＢＣ','\u00a0Ｗｏｒｄｓ\ufeff',...Object.values(catalog).flatMap(v=>groups.map(g=>v[13][g.index].toUpperCase()))];
  const normalized=(await db.query(`select value, pg_catalog.lower(pg_catalog.normalize(public.game9k_trim_description_draft(value),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C" result from unnest($1::text[]) value`,[samples])).rows;
  for(const row of normalized)assert.equal(row.result,row.value.trim().normalize('NFKC').toLowerCase(),row.value);

  await db.query('insert into auth.users values($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins(user_id) values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await db.exec('set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  const invalid=[...args];invalid[7]='';await assert.rejects(db.query(submit,invalid),/Invalid descriptions/);
  const both=[...args];both[8]='puzzle';await assert.rejects(db.query(submit,both),/Choose category/);
  const wrong=[...args];wrong[0]=other;await assert.rejects(db.query(submit,wrong),/Not authorized/);
  const mismatch=[...args];mismatch[1]='Other studio';await assert.rejects(db.query(submit,mismatch),/Studio profile unavailable/);
  const missing=[...args];missing[5]=' \n\t';await assert.rejects(db.query(submit,missing),/Invalid descriptions/);
  const missingLocal=[...args];missingLocal[7]='\n\t';await assert.rejects(db.query(submit,missingLocal),/Invalid descriptions/);
  const spoof=[...args];spoof[8]='unpublished';spoof[9]=null;await assert.rejects(db.query(submit,spoof),/Category unavailable/);
  const invalidImage=[...args];invalidImage[4]='http://example.invalid/image';await assert.rejects(db.query(submit,invalidImage));
  const whitespace='\u0009\u000a\u000b\u000c\u000d \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
  for(const field of [5,7]){const empty=[...args];empty[field]=whitespace;await assert.rejects(db.query(submit,empty),/Invalid descriptions/)}
  const emptyProposal=[...args];emptyProposal[9]=whitespace;await assert.rejects(db.query(submit,emptyProposal),/Invalid proposal/);
  const controls=[...args];controls[9]='Word\nGames';await assert.rejects(db.query(submit,controls),/Invalid proposal/);
  for(const field of [5,7]){const tooLong=[...args];tooLong[field]='😀'.repeat(1500)+'a';await assert.rejects(db.query(submit,tooLong),/Invalid descriptions/)}
  assert.equal((await db.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from public.game9k_submission_details_draft')).rows[0].n,0);

  // Every supported interface language stores mandatory English plus at most
  // one matching local description; English must not be entered twice.
  for(const language of ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it']){
   const input=[...args];input[6]=language;input[7]=language==='en'?null:`Local ${language}`;input[8]='arcade';input[9]=null;
   const submitted=(await db.query(submit,input)).rows[0].id,content=(await db.query('select language,local_description from public.game9k_submission_details_draft where submission_id=$1',[submitted])).rows[0];
   assert.equal(content.language,language);assert.equal(content.local_description,language==='en'?null:`Local ${language}`);
  }
  const twice=[...args];twice[6]='en';twice[7]='Duplicate English';await assert.rejects(db.query(submit,twice),/Invalid descriptions/);
  const unsupported=[...args];unsupported[6]='xx';await assert.rejects(db.query(submit,unsupported),/Invalid descriptions/);


  const boundary=[...args];boundary[5]='😀'.repeat(1500);boundary[7]='😀'.repeat(1500);const boundaryId=(await db.query(submit,boundary)).rows[0].id;assert.equal((await db.query('select local_description from public.game9k_submission_details_draft where submission_id=$1',[boundaryId])).rows[0].local_description.length,3000);
  const padded=[...args];padded[5]=whitespace+'English'+whitespace;padded[7]=whitespace+'Local'+whitespace;const paddedId=(await db.query(submit,padded)).rows[0].id;assert.equal((await db.query('select \"desc\" from public.game9k_submissions where id=$1',[paddedId])).rows[0].desc,'English');assert.equal((await db.query('select local_description from public.game9k_submission_details_draft where submission_id=$1',[paddedId])).rows[0].local_description,'Local');
  const spacedProposal=[...args];spacedProposal[9]='\u00a0Word games\ufeff';const spacedId=(await db.query(submit,spacedProposal)).rows[0].id;assert.equal((await db.query('select proposed_category from public.game9k_submission_details_draft where submission_id=$1',[spacedId])).rows[0].proposed_category,'Word games');
  const row=(await db.query(submit,args)).rows[0];const id=row.id;
  const detail=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0];assert.equal(detail.language,'vi');assert.equal(detail.local_description,'Tiếng Việt');assert.equal(detail.proposed_category,'Word games');assert.equal(detail.category_reviewed,false);
  assert.equal((await db.query('select "desc" from public.game9k_submissions where id=$1',[id])).rows[0].desc,'English');
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,detail.review_revision,'word-games','Word games',admin]),/Not authorized/);
  await as(other);assert.equal((await db.query('select * from public.game9k_submission_details_draft')).rows.length,0);await assert.rejects(db.query("update public.game9k_submission_details_draft set category_reviewed=true where submission_id=$1",[id]),/permission denied/);
  await as(admin);await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,detail.review_revision,'arcade',null,other]),/Not authorized/);
  await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[id]),/Category review required/);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,'44444444-4444-4444-8444-444444444444','word-games','Words',admin]),/stale/);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,detail.review_revision,'puzzle','Words',admin]),/Invalid proposed category/);
  await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,detail.review_revision,'word-games','\u00a0Words\ufeff',admin]);
  assert.equal((await db.query('select reviewed_category_name from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].reviewed_category_name,'Words');
  // Admin may correct the decision while still pending; stale revisions cannot
  // overwrite it, and failed corrections do not release the existing claim.
  let current=(await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision;
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,current,'puzzle','Invalid duplicate',admin]),/Invalid proposed category/);
  const changed=(await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5) rev',[id,current,'word-games','Words revised',admin])).rows[0].rev;
  assert.notEqual(changed,current);current=changed;
  const history=(await db.query('select * from public.game9k_category_review_history_draft where submission_id=$1',[id])).rows;assert.equal(history.length,2);assert.equal(history[0].reviewer_id,admin);assert.equal(history[0].category_key,'word-games');assert.equal(history[0].category_name,'Words');assert.equal(history[1].category_name,'Words revised');await assert.rejects(db.query('delete from public.game9k_category_review_history_draft where submission_id=$1',[id]),/permission denied/);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,detail.review_revision,'arcade',null,admin]),/stale/);
  const claim=(await db.query('select (public.game9k_claim_submission_pr($1)).*',[id])).rows[0];assert.equal(claim.categoria,'word-games');assert.equal(claim.status,'pr_creating');
  const pull='https://github.com/khanhlegood2/giochi-playcombo/pull/999';await db.query('select public.game9k_finish_submission_pr($1,$2)',[id,pull]);await db.query("select public.game9k_sync_submission_pr($1,$2,'pr_closed',null)",[id,pull]);
  await as(owner);const closedRival=(await db.query(submit,args)).rows[0].id;const rivalDetails=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[closedRival])).rows[0];await as(admin);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[closedRival,rivalDetails.review_revision,'word-games','Words revised',admin]),/Category reservation conflict/);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[closedRival,rivalDetails.review_revision,'another-key','\u00a0Ｗｏｒｄｓ　ｒｅｖｉｓｅｄ\ufeff',admin]),/Category reservation conflict/);
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[closedRival,rivalDetails.review_revision,'another-key',whitespace,admin]),/Invalid proposed category/);
  await db.query("select public.game9k_sync_submission_pr($1,$2,'pr_open',null)",[id,pull]);

  await as(owner);const en=[...args];en[6]='en';en[7]=null;en[8]='arcade';en[9]=null;const enid=(await db.query(submit,en)).rows[0].id;const english=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[enid])).rows[0];assert.equal(english.local_description,null);
  await as(admin);await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[enid,english.review_revision,'brand-new','Attempted rename',admin]),/Invalid proposed category/);await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[enid,english.review_revision,'racing',null,admin]);const reassigned=(await db.query('select (public.game9k_claim_submission_pr($1)).*',[enid])).rows[0];assert.equal(reassigned.categoria,'racing');
  // The reviewer can switch from a new proposal to an existing category;
  // this releases its unused reservation while preserving decision history.
  await as(owner);const editable=(await db.query(submit,args)).rows[0].id;let editableDetail=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[editable])).rows[0];await as(admin);
  await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[editable,editableDetail.review_revision,'temporary-games','Temporary games',admin]);
  editableDetail=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[editable])).rows[0];await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[editable,editableDetail.review_revision,'arcade',null,admin]);
  const events=(await db.query('select category_key,category_name from public.game9k_category_review_history_draft where submission_id=$1 order by id',[editable])).rows;assert.deepEqual(events.map(x=>x.category_key),['temporary-games','arcade']);assert.equal(events[1].category_name,null);
  await as(owner);const reuse=(await db.query(submit,args)).rows[0].id;const reuseDetail=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[reuse])).rows[0];await as(admin);await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[reuse,reuseDetail.review_revision,'temporary-games','Temporary games',admin]);
  // Rejection while pending safely releases the reservation; closure/merge
  // must not be treated as publication or release without external evidence.
  await as(owner);const spare=(await db.query(submit,args)).rows[0].id;const spareDetail=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[spare])).rows[0];
  await as(admin);await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[spare,spareDetail.review_revision,'logic-games','Logic games',admin]);
  await db.query("select public.game9k_reject_submission($1,'Rejected')",[spare]);
  await as(owner);const replacement=(await db.query(submit,args)).rows[0].id;const replacementDetails=(await db.query('select * from public.game9k_submission_details_draft where submission_id=$1',[replacement])).rows[0];await as(admin);await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[replacement,replacementDetails.review_revision,'logic-games','Logic games',admin]);
  await as(owner);assert.equal((await db.query('select category_key from public.game9k_category_review_history_draft where submission_id=$1',[spare])).rows[0].category_key,'logic-games');await as(other);assert.equal((await db.query('select * from public.game9k_category_review_history_draft')).rows.length,0);
 }finally{await db.close()}
});
