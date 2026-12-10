'use strict';
// Offset-based batches can repeat records while data changes. Detecting a
// duplicate does not prove that no records were skipped between requests.
function validate(result,key,validKey,validRow=()=>true){
 if(result?.error)return result;
 if(!Array.isArray(result?.data))return {data:null,error:{message:'Unavailable'}};
 const seen=new Set();
 for(const row of result.data){
  const value=row?.[key];
  if(!validKey(value)||seen.has(String(value))||!validRow(row))return {data:null,error:{message:'Unavailable'}};
  seen.add(String(value));
 }
 return result;
}
const textId=value=>typeof value==='string'&&value.length>0;
const historyId=value=>textId(value)||(Number.isSafeInteger(value)&&value>0);
// Older clients and fixtures may omit fields; reject non-renderable values when
// present without assuming that an omitted optional field proves its value.
function validSubmissionDisplay(row){
 const requiredText=['studio_name','titolo','url','img','desc','categoria','status'];
 const nullableText=['rejection_reason','pr_url','studio_profile_id'];
 return requiredText.every(key=>row[key]===undefined || typeof row[key]==='string') && nullableText.every(key=>row[key]===undefined || row[key]===null || typeof row[key]==='string');
}
function validateSubmissions(result){return validate(result,'id',textId,validSubmissionDisplay)}
// Admin queue routing and retry acknowledgements rely on knowing whether a
// PR exists. Missing/empty is not proof that the stored value is SQL NULL.
function validateAdminSubmissions(result){
 return validate(result,'id',textId,row=>validSubmissionDisplay(row)&&textId(row.status)&&(row.pr_url===null||(typeof row.pr_url==='string'&&row.pr_url.length>0)));
}
function validateSubmissionHistory(result){return validate(result,'id',historyId)}
function validateSubmissionEvents(result){return validate(result,'id',historyId,row=>textId(row.submission_id)&&textId(row.event_type)&&textId(row.status)&&typeof row.created_at==='string'&&(row.note===null||typeof row.note==='string'))}
function validatePublicationObservations(result){return validate(result,'submission_id',textId,row=>typeof row.verified==='boolean'&&typeof row.checked_at==='string'&&!Number.isNaN(Date.parse(row.checked_at)))}
module.exports={validateSubmissions,validateAdminSubmissions,validateSubmissionHistory,validateSubmissionEvents,validatePublicationObservations};
