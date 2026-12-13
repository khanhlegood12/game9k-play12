'use strict';
// Fictional inputs, local clients and a disposable PGlite database only.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PGlite}=require('@electric-sql/pglite');
const {isCategoryNameInput,validateCategoryProposal}=require('../lib/studio-submission-content');
const {createMultilingualSubmissionCoordinatorDraft:submission}=require('../lib/studio-multilingual-submission-coordinator-draft');
const {createMultilingualReviewCoordinatorDraft:review}=require('../lib/studio-multilingual-review-coordinator-draft');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
const submitSig='public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text)',reviewSig='public.game9k_prepare_multilingual_category_review(uuid,uuid,uuid,uuid,text,text,text)',snapshotSig='public.game9k_prepare_multilingual_review_snapshot(uuid,uuid)';
const payload=proposal=>({studio:'Studio',title:'Game',url:'https://example.invalid/game',image:'https://example.invalid/image',english:'English',language:'en',local:null,category:null,proposal});
const controls=Array.from({length:65},(_,i)=>String.fromCodePoint(i<32?i:i===32?127:128+i-33));
test('all C0/C1 controls and malformed Unicode are rejected before submission or preview, including at the edges',()=>{
 const client={rpc(){throw Error('must not dispatch')}},base={ownerId:owner,client,randomUUID,current:()=>true,getSessionRevision:()=>0};
 for(const ch of controls)for(const value of [`A${ch}B`,`${ch}Name`,`Name${ch}`]){
  assert.equal(isCategoryNameInput(value),false,JSON.stringify(value));assert.throws(()=>validateCategoryProposal(value),/Invalid category/);assert.equal(submission(base).prepare(payload(value)),false);
 }
 for(const value of ['\ud800','\udc00','A\ud800B','😀'.repeat(101),' '.repeat(100)+'A'])assert.equal(isCategoryNameInput(value),false,JSON.stringify(value));
 for(const value of ['Thể loại mới','分類','لعبة','🧩'.repeat(100),'  Word games  ','\u200b']){assert.equal(isCategoryNameInput(value),true,JSON.stringify(value));assert.equal(validateCategoryProposal(value),value.trim())}
});
test('PGlite submission and review reject C1 controls without leaving receipts or changing decisions',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const sig of [submitSig,reviewSig,snapshotSig])for(const role of ['public','anon','authenticated','service_role'])assert.equal((await db.query('select has_function_privilege($1,$2,$3) ok',[role,sig,'EXECUTE'])).rows[0].ok,false);
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await db.exec(`grant execute on function ${submitSig},${reviewSig},${snapshotSig} to authenticated;set role authenticated`);
  const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  const submit='select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id';
  const args=name=>[owner,randomUUID(),'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','en',null,null,name];
  for(let code=128;code<=159;code++){const name=`Genre${String.fromCodePoint(code)}Name`;assert.equal(isCategoryNameInput(name),false);await assert.rejects(db.query(submit,args(name)),/Invalid proposal/)}
  const id=(await db.query(submit,args('Original proposal'))).rows[0].id;await as(admin);
  const initial=(await db.query('select public.game9k_prepare_multilingual_review_snapshot($1,$2) result',[admin,id])).rows[0].result;
  let calls=0;const client={rpc(method){calls++;assert.equal(method,'game9k_prepare_multilingual_review_snapshot');return {abortSignal(){return Promise.resolve({data:initial,error:null})}}}};
  const coordinator=review({adminId:admin,submissionId:id,client,randomUUID,current:()=>true,getSessionRevision:()=>0});assert.equal((await coordinator.load()).state,'ready');
  const sql='select public.game9k_prepare_multilingual_category_review($1,$2,$3,$4,$5,$6,$7)';
  for(let code=128;code<=159;code++){
   const name=`New${String.fromCodePoint(code)}Name`;assert.equal(coordinator.prepare({kind:'new',key:'new-genre',name}),false);await assert.rejects(db.query(sql,[admin,randomUUID(),id,initial.review_revision,'new','new-genre',name]));
  }
  assert.equal(calls,1);assert.equal(coordinator.prepare({kind:'new',key:'new-genre',name:'Tên mới 🧩'}),true);
  const after=(await db.query('select public.game9k_prepare_multilingual_review_snapshot($1,$2) result',[admin,id])).rows[0].result;assert.deepEqual(after,initial);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,1);assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_requests')).rows[0].n,1);assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_category_history')).rows[0].n,0);
 }finally{await db.close()}
});
