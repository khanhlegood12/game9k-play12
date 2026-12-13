'use strict';
// NOT WIRED. The caller supplies a request-scoped, end-user-authenticated
// Supabase client and a synchronous session fence. Never use a service-role
// client, a caller-controlled endpoint, or the returned boolean as permission
// to merge: the DB transaction ends before GitHub receives a request.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const subKeys=['id','studio_user_id','studio_profile_id','status','studio_name','titolo','url','img','desc','categoria'];
const detailKeys=['submission_id','review_revision','category_reviewed','reviewed_category_name','proposed_category','language','local_description'];
function exact(value,keys){return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))}
function createStudioPublicationCheckpointDraft({client,current,signal}={}){
 if(!client||typeof client.rpc!=='function'||typeof current!=='function'||(signal!==undefined&&!(signal instanceof AbortSignal)))throw Error('Checkpoint unavailable');
 return async function checkpoint({adminId,submission,details,expectedReviewRevision}={}){
  try{
   if(current()!==true||signal?.aborted||!uuid.test(adminId||'')||!exact(submission,subKeys)||!exact(details,detailKeys))return false;
   // Only primitive own data properties are accepted. This prevents mutable
   // nested values or accessor properties from changing the SQL payload later.
   const safeCopy=(value,keys)=>{const out={};for(const k of keys){const property=Object.getOwnPropertyDescriptor(value,k);if(!property||!Object.hasOwn(property,'value')||!(property.value===null||typeof property.value==='string'||typeof property.value==='boolean'))throw Error('Invalid snapshot');out[k]=property.value}return out};
   const s=safeCopy(submission,subKeys),d=safeCopy(details,detailKeys);
   if(!uuid.test(s.id||'')||!uuid.test(s.studio_user_id||'')||!uuid.test(s.studio_profile_id||'')||s.status!=='pr_creating'||!uuid.test(expectedReviewRevision||'')||d.submission_id!==s.id||d.review_revision!==expectedReviewRevision||d.category_reviewed!==true||current()!==true||signal?.aborted)return false;
   let request=client.rpc('game9k_publication_checkpoint_draft',{p_expected_admin:adminId,p_submission:s.id,p_expected_revision:expectedReviewRevision,p_submission_snapshot:s,p_details_snapshot:d});
   if(!request||typeof request.abortSignal!=='function')return false;
   if(signal)request=request.abortSignal(signal);
   const result=await request;
   return current()===true&&!signal?.aborted&&!!result&&result.error===null&&result.data===true;
  }catch{return false}
 };
}
module.exports={createStudioPublicationCheckpointDraft};
