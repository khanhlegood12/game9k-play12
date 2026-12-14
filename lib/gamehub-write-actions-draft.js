'use strict';
// Unwired experimental adapter for gamehub_profiles_reviews.sql and
// gamehub_review_fence.sql in a disposable test database. No auth verifier, production route, storage or automatic retry.
const {usableSignal,waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME=/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const NAME_BAD=/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u;
const id=x=>typeof x==='string'&&UUID.test(x);
const revision=x=>x===null||id(x);
function scalarText(value,limit){
 if(typeof value!=='string'||value.includes('\0'))return false;
 let n=0;
 for(let i=0;i<value.length;i++,n++){
  const x=value.charCodeAt(i);
  if(x>=0xd800&&x<=0xdbff){if(i+1>=value.length||value.charCodeAt(i+1)<0xdc00||value.charCodeAt(i+1)>0xdfff)return false;i++}
  else if(x>=0xdc00&&x<=0xdfff)return false;
  if(n>=limit)return false;
 }
 return true;
}
function capture(context){try{const c=context.getContext();if(!c||c.verified!==true||!id(c.userId)||!Number.isSafeInteger(c.revision)||c.revision<0)return null;return {userId:c.userId,revision:c.revision}}catch{return null}}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.revision===b.revision;
/**
 * Caller supplies a server-verified user context, synchronous invalidation
 * subscription, and deadline/abort signal. A dispatched write may commit even
 * when locally aborted. No retry, reconciliation, durable journal, auth
 * subscription, moderation or proof of rollback is provided here.
 */
async function mutate({client,context,signal}={},name,args,resultType){
 if(!client||typeof client.rpc!=='function'||!context||typeof context.getContext!=='function'||typeof context.subscribe!=='function'||!usableSignal(signal))return {status:'unavailable'};
 const initial=capture(context);if(!initial)return {status:'unavailable'};
 const controller=new AbortController();let unsubscribe,outer,dispatched=false;
 const current=()=>!controller.signal.aborted&&!signal.aborted&&same(initial,capture(context));
 try{
  outer=()=>controller.abort();signal.addEventListener('abort',outer,{once:true});
  unsubscribe=context.subscribe(()=>controller.abort());if(typeof unsubscribe!=='function')throw Error('Missing subscription');
  if(!current())return {status:'cancelled'};
  const response=await waitForAbortable(controller.signal,()=>{
   if(!current())throw Error('Context changed');
   // Treat failure from here onward as uncertain, even if builder setup throws.
   dispatched=true;
   const request=client.rpc(name,{p_expected_user:initial.userId,...args});
   if(!request||typeof request.abortSignal!=='function'||!current())throw Error('Unsupported client');
   return request.abortSignal(controller.signal);
  });
  if(!current()||response?.error)return {status:'unknown'};
  if(resultType==='revision'&&id(response?.data))return {status:'saved',revision:response.data};
  if(resultType==='intent'&&id(response?.data))return {status:'prepared',intent:response.data};
  if(resultType==='deleted'&&response?.data===true)return {status:'deleted'};
  if(resultType==='reported'&&response?.data===true)return {status:'reported'};
  return {status:'unknown'};
 }catch{return {status:dispatched?'unknown':current()?'unavailable':'cancelled'}}
 finally{if(outer)signal.removeEventListener('abort',outer);if(typeof unsubscribe==='function')try{unsubscribe()}catch{}}
}
function invalid(){return Promise.resolve({status:'invalid'})}
function saveProfileDraft(deps,input){
 try{
  const {expectedRevision,username,name,bio,role,isPublic,declared13,acceptPublicReviews}=input||{};
  if(!revision(expectedRevision)||typeof username!=='string'||!USERNAME.test(username)||username==='settings'||!scalarText(name,80)||!name.trim()||name!==name.trim()||NAME_BAD.test(name)||!scalarText(bio,500)||!['player','parent'].includes(role)||typeof isPublic!=='boolean'||declared13!==true||acceptPublicReviews!==true)return invalid();
  return mutate(deps,'game9k_hub_save_profile_draft',{p_expected_revision:expectedRevision,p_username:username,p_name:name,p_bio:bio,p_role:role,p_public:isPublic,p_declared_13:true,p_reviews_public:true},'revision');
 }catch{return invalid()}
}
function prepareReviewDraft(deps,input){
 try{const {gameId,confirmPreparation}=input||{};if(!id(gameId)||confirmPreparation!==true)return invalid();return mutate(deps,'game9k_hub_prepare_review_draft',{p_game:gameId},'intent')}catch{return invalid()}
}
function saveReviewDraft(deps,input){
 try{
  const {gameId,profileRevision,intent,expectedRevision,rating,content,confirmPublic}=input||{};
  if(!id(gameId)||!id(profileRevision)||!id(intent)||!revision(expectedRevision)||!Number.isInteger(rating)||rating<1||rating>5||!scalarText(content,2000)||confirmPublic!==true)return invalid();
  return mutate(deps,'game9k_hub_fenced_save_review_draft',{p_game:gameId,p_profile_revision:profileRevision,p_intent:intent,p_expected_revision:expectedRevision,p_rating:rating,p_content:content,p_confirm_public:true},'revision');
 }catch{return invalid()}
}
function deleteReviewDraft(deps,input){
 try{const {gameId,profileRevision,intent,expectedRevision}=input||{};if(!id(gameId)||!id(profileRevision)||!id(intent)||!id(expectedRevision))return invalid();return mutate(deps,'game9k_hub_fenced_delete_review_draft',{p_game:gameId,p_profile_revision:profileRevision,p_intent:intent,p_expected_revision:expectedRevision},'deleted')}catch{return invalid()}
}
function saveStatusDraft(deps,input){
 try{const {gameId,profileRevision,expectedRevision,status}=input||{};if(!id(gameId)||!id(profileRevision)||!revision(expectedRevision)||!['played','playing','planned','dropped'].includes(status))return invalid();return mutate(deps,'game9k_hub_save_status_draft',{p_game:gameId,p_profile_revision:profileRevision,p_expected_revision:expectedRevision,p_status:status},'revision')}catch{return invalid()}
}
function deleteStatusDraft(deps,input){
 try{const {gameId,expectedRevision}=input||{};if(!id(gameId)||!id(expectedRevision))return invalid();return mutate(deps,'game9k_hub_delete_status_draft',{p_game:gameId,p_expected_revision:expectedRevision},'deleted')}catch{return invalid()}
}
// Tokens cannot be obtained from current public reads. Confirmation is
// explicit; an uncertain dispatch is never retried or treated as success.
function reportReviewDraft(deps,input){
 try{const {pageKey,reviewRevision,reason,confirmReport}=input||{};if(!id(pageKey)||!id(reviewRevision)||!['harassment','sexual','violence','spam','other'].includes(reason)||confirmReport!==true)return invalid();return mutate(deps,'game9k_hub_report_review_draft',{p_page_key:pageKey,p_review_revision:reviewRevision,p_reason:reason},'reported')}catch{return invalid()}
}
module.exports={saveProfileDraft,prepareReviewDraft,saveReviewDraft,deleteReviewDraft,saveStatusDraft,deleteStatusDraft,reportReviewDraft};
