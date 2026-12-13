'use strict';
// Fake browser storage and a local PGlite RPC bridge; no production/network.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const {createStudioSubmissionRetryDraft}=require('../lib/studio-submission-retry-draft');
const {createStudioReceiptLookupDraft}=require('../lib/studio-submission-receipt-lookup-draft');
const owner='11111111-1111-4111-8111-111111111111',request='aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
test('lost response recovers from a second device without automatic resubmission',async()=>{
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;");
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const f of ['studio_submission_details.sql','studio_submission_details_once.sql','studio_submission_receipt_lookup.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  await db.query('insert into auth.users values($1)',[owner]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  const storageMap=new Map(),storage={getItem:k=>storageMap.has(k)?storageMap.get(k):null,setItem:(k,v)=>storageMap.set(k,v),removeItem:k=>storageMap.delete(k)};let writes=0,lose=true;
  const client={rpc(name,args){return {abortSignal(){return (async()=>{
   if(name==='game9k_submit_game_details_once_draft'){writes++;const x=(await db.query('select public.game9k_submit_game_details_once_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',[args.p_expected_user,args.p_request_id,args.p_studio,args.p_title,args.p_url,args.p_image,args.p_english,args.p_language,args.p_local,args.p_category,args.p_proposal])).rows[0].id;if(lose){lose=false;throw Error('response lost')}return {data:x,error:null}}
   if(name==='game9k_recent_submission_receipts_draft')return {data:(await db.query('select public.game9k_recent_submission_receipts_draft($1) result',[args.p_expected_user])).rows[0].result,error:null};throw Error('unexpected RPC');
  })()}}}};
  const config={ownerId:owner,storage,randomUUID:()=>request,client,current:()=>true},first=createStudioSubmissionRetryDraft(config);
  assert.equal(first.prepare({studio:'Studio',title:'Game',url:'https://example.invalid/game',image:'https://example.invalid/image',english:'English',language:'vi',local:'Mô tả',category:null,proposal:'Words'}),true);
  assert.deepEqual(await first.send(),{state:'uncertain'});assert.equal(writes,1);
  const lookup=createStudioReceiptLookupDraft({client,current:()=>true}),observed=await lookup(owner);assert.equal(observed.state,'observed');assert.equal(observed.items.length,1);assert.equal(observed.items[0].title,'Game');assert.equal(observed.items[0].requestId,request);assert.equal(writes,1);
  assert.doesNotMatch(JSON.stringify(observed),/example\.invalid|Mô tả|English|Words/);
  const retry=createStudioSubmissionRetryDraft(config),confirmed=await retry.send();assert.equal(confirmed.state,'confirmed');assert.equal(confirmed.submissionId,observed.items[0].submissionId);assert.equal(writes,2);assert.equal((await db.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,1);assert.equal(retry.acknowledge(confirmed.submissionId),true);
 }finally{await db.close()}
});
