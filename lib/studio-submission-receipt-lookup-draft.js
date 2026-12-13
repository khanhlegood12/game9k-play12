'use strict';
// UNWIRED EXPERIMENT. Listing is only a time-bounded observation; an empty or
// truncated list never proves a prior request failed. No automatic retry,
// clearing or authorization is performed. Use an authenticated user client.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function exact(value,keys){return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))}
function createStudioReceiptLookupDraft({client,current,signal,timeoutMs=20000}={}){
 if(!client||typeof client.rpc!=='function'||typeof current!=='function'||(signal!==undefined&&!(signal instanceof AbortSignal))||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000)throw Error('Receipt lookup unavailable');
 return async function lookup(ownerId){
  const controller=new AbortController();let timer,abortListener;
  try{
   if(!uuid.test(ownerId||'')||current()!==true||signal?.aborted)return {state:'unavailable'};
   let request=client.rpc('game9k_recent_submission_receipts_draft',{p_expected_user:ownerId});if(!request||typeof request.abortSignal!=='function')throw Error('Unavailable');request=request.abortSignal(controller.signal);
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Timed out'))},timeoutMs)});
   const cancelled=signal&&new Promise((_,reject)=>{abortListener=()=>{controller.abort();reject(Error('Cancelled'))};signal.addEventListener('abort',abortListener,{once:true});if(signal.aborted)abortListener()});
   const result=await Promise.race(cancelled?[request,deadline,cancelled]:[request,deadline]);if(current()!==true||signal?.aborted||!result||result.error!==null||!exact(result.data,['items','has_more'])||typeof result.data.has_more!=='boolean'||!Array.isArray(result.data.items)||result.data.items.length>20)throw Error('Unavailable');
   const seen=new Set(),items=[];
   for(const r of result.data.items){
    if(!exact(r,['request_id','submission_id','created_at','state','title'])||!uuid.test(r.request_id||'')||seen.has(r.request_id)||typeof r.created_at!=='string'||r.created_at.length>50||!Number.isFinite(Date.parse(r.created_at)))throw Error('Unavailable');seen.add(r.request_id);
    if(r.state==='recorded'){if(!uuid.test(r.submission_id||'')||typeof r.title!=='string'||!r.title.trim()||r.title.length>120)throw Error('Unavailable')}
    else if(r.state==='deleted'){if(r.submission_id!==null||r.title!==null)throw Error('Unavailable')}
    else throw Error('Unavailable');
    items.push({requestId:r.request_id,submissionId:r.submission_id,createdAt:r.created_at,state:r.state,title:r.title});
   }
   return {state:'observed',items,hasMore:result.data.has_more};
  }catch{return {state:'unavailable'}}finally{clearTimeout(timer);if(abortListener)signal.removeEventListener('abort',abortListener)}
 };
}
module.exports={createStudioReceiptLookupDraft};
