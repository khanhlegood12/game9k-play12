'use strict';
// Unwired experiment for supabase/drafts/funding_round_idempotency.sql.
// No persistence, automatic retry, authentication or UI is provided here.
const {usableSignal,waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=value=>typeof value==='string'&&UUID.test(value);
function wellFormed(value){
 for(let i=0;i<value.length;i++){const unit=value.charCodeAt(i);if(unit>=0xd800&&unit<=0xdbff){const next=value.charCodeAt(++i);if(!(next>=0xdc00&&next<=0xdfff))return false}else if(unit>=0xdc00&&unit<=0xdfff)return false}
 return true;
}
const validText=(value,max)=>typeof value==='string'&&value.length<=max*2&&value.length>0&&wellFormed(value)&&Array.from(value).length<=max&&/\S/u.test(value);
const unavailable=()=>Error('Round request unavailable');
function captureRoundRequest(value){
 try{
  const {adminId,requestId,studioName,gameTitle,version,description,status}=value;
  if(!uuid(adminId)||!uuid(requestId)||!validText(studioName,120)||!validText(gameTitle,120)||!validText(version,120)||!validText(description,3000)||!['draft','open','closed'].includes(status))throw unavailable();
  return Object.freeze({adminId:adminId.toLowerCase(),requestId:requestId.toLowerCase(),studioName,gameTitle,version,description,status});
 }catch{throw unavailable()}
}
// The host must generate a cryptographically random key, retain the same exact
// capture before dispatch, authenticate/revalidate the same account and guard
// identity epochs. This function never retries. Local abort is not rollback.
// In-memory captures do not survive reload, protect against XSS, or coordinate
// other tabs/devices. Do not connect to production without the draft SQL and
// privacy, retention, migration, server-auth and UX reviews.
async function createRoundOnceDraft(client,value,signal,isCurrent){
 let capture;try{capture=captureRoundRequest(value)}catch{return {status:'unavailable'}}
 try{if(!client||typeof client.rpc!=='function'||!usableSignal(signal)||typeof isCurrent!=='function')return {status:'unavailable'}}catch{return {status:'unavailable'}}
 const current=()=>{try{return isCurrent()===true}catch{return false}};
 if(!current())return {status:'stale'};
 let dispatched=false;
 try{
  const result=await waitForAbortable(signal,()=>{
   if(!current())throw unavailable();
   dispatched=true;
   const request=client.rpc('game9k_create_funding_round_once',{p_expected_admin_id:capture.adminId,p_request_id:capture.requestId,p_studio_name:capture.studioName,p_game_title:capture.gameTitle,p_version:capture.version,p_description:capture.description,p_status:capture.status});
   if(!request||typeof request.abortSignal!=='function')throw unavailable();
   return request.abortSignal(signal);
  });
  if(!current())return {status:'stale'};
  if(!result||typeof result!=='object'||Array.isArray(result)||result.error!==null||!Number.isInteger(result.status)||result.status<200||result.status>=300||!uuid(result.data))return {status:'unknown'};
  return {status:'confirmed',id:result.data.toLowerCase()};
 }catch{
  if(!current())return {status:'stale'};
  return {status:dispatched?'unknown':'unavailable'};
 }
}
module.exports={captureRoundRequest,createRoundOnceDraft};
