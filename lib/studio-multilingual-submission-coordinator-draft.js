'use strict';
// UNWIRED experiment: in-memory only, not an authorization, cross-tab lock,
// durable outbox, retry policy or production recovery UX. Never use a service
// role client. An observation cannot prove an absent write failed or that a
// recorded request used this payload. Only an exact submission retry can do so.
const {LANGUAGES}=require('./studio-submission-content');
const {isStudioInputUrl}=require('./submission-url');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const category=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fields=['studio','title','url','image','english','language','local','category','proposal'];
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const wellFormed=s=>!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(s);
function copy(input){
 if(!exact(input,fields))throw Error('Invalid submission');const p={};
 for(const key of fields){const prop=Object.getOwnPropertyDescriptor(input,key);if(!prop||!Object.hasOwn(prop,'value')||!(typeof prop.value==='string'||prop.value===null))throw Error('Invalid submission');if(typeof prop.value==='string'&&(!wellFormed(prop.value)||prop.value.includes('\0')))throw Error('Invalid submission');p[key]=prop.value}
 for(const [key,max] of [['studio',100],['title',120],['english',3000]])if(typeof p[key]!=='string'||!p[key].trim()||p[key].length>max)throw Error('Invalid submission');
 for(const key of ['url','image'])if(!isStudioInputUrl(p[key])||p[key].includes('\\'))throw Error('Invalid submission');
 if(!LANGUAGES.includes(p.language)||(p.language==='en'?p.local!==null:typeof p.local!=='string'||!p.local.trim()||p.local.length>3000))throw Error('Invalid submission');
 if(p.category===null){if(typeof p.proposal!=='string'||!p.proposal.trim()||[...p.proposal].length>100||/[\u0000-\u001f\u007f]/u.test(p.proposal))throw Error('Invalid submission')}
 else if(typeof p.category!=='string'||p.category.length>60||!category.test(p.category)||p.proposal!==null)throw Error('Invalid submission');
 return Object.freeze(p);
}
function createMultilingualSubmissionCoordinatorDraft({ownerId,client,randomUUID,current,getSessionRevision,signal,timeoutMs=20000}={}){
 if(!uuid.test(ownerId||'')||!client||typeof client.rpc!=='function'||typeof randomUUID!=='function'||typeof current!=='function'||typeof getSessionRevision!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000||(signal!==undefined&&!(signal instanceof AbortSignal)))throw Error('Submission coordinator unavailable');
 let revision;try{revision=getSessionRevision()}catch{throw Error('Submission coordinator unavailable')}
 if(!Number.isSafeInteger(revision)||revision<0)throw Error('Submission coordinator unavailable');
 let record=null,sending=false,invalidated=false;const usedRequests=new Set();
 // Session changes permanently invalidate this instance, even if the same
 // user signs in again before an RPC resolves. The caller must increment a
 // monotonic revision synchronously for every auth event.
 const ready=()=>{try{if(invalidated)return false;const active=current()===true&&!signal?.aborted;const observed=getSessionRevision();if(!Number.isSafeInteger(observed)||observed!==revision){invalidated=true;return false}return active}catch{invalidated=true;return false}};
 async function call(name,args){
  const controller=new AbortController();let timer,abortListener;
  try{
   const request=client.rpc(name,args);if(!request||typeof request.abortSignal!=='function')throw Error('Unavailable');const pending=request.abortSignal(controller.signal);
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Timed out'))},timeoutMs)});
   const cancelled=signal&&new Promise((_,reject)=>{abortListener=()=>{controller.abort();reject(Error('Cancelled'))};signal.addEventListener('abort',abortListener,{once:true});if(signal.aborted)abortListener()});
   return await Promise.race(cancelled?[pending,deadline,cancelled]:[pending,deadline]);
  }finally{clearTimeout(timer);if(abortListener)signal.removeEventListener('abort',abortListener)}
 }
 return {
  inspect(){if(!ready())return {state:'unavailable'};if(!record)return {state:'empty'};return {state:sending?'sending':record.state,requestId:record.request,...(record.state==='confirmed'?{submissionId:record.id}:{})}},
  prepare(payload){try{if(!ready()||record||sending)return false;const p=copy(payload),request=randomUUID();if(!uuid.test(request||'')||usedRequests.has(request)||!ready())return false;usedRequests.add(request);record={request,p,state:'prepared',id:null};return true}catch{return false}},
  async send(){
   if(!ready()||!record||sending)return {state:'unavailable'};if(record.state==='confirmed')return {state:'confirmed',submissionId:record.id};
   const p=record.p,args={p_expected_user:ownerId,p_request_id:record.request,p_studio:p.studio,p_title:p.title,p_url:p.url,p_image:p.image,p_english:p.english,p_language:p.language,p_local:p.local,p_category:p.category,p_proposal:p.proposal};
   sending=true;record.state='uncertain';
   try{const result=await call('game9k_prepare_multilingual_submission',args);if(!ready()||!result||result.error!==null||!uuid.test(result.data||''))return {state:'uncertain'};record.state='confirmed';record.id=result.data;return {state:'confirmed',submissionId:record.id}}
   catch{return {state:'uncertain'}}finally{sending=false}
  },
  async observe(){
   if(!ready()||!record)return {state:'unavailable'};const snapshot=record,requestId=record.request;
   try{
    const result=await call('game9k_prepare_multilingual_receipt_by_request',{p_expected_user:ownerId,p_request_id:requestId});
    if(!ready()||record!==snapshot||!result||result.error!==null)throw Error('Unavailable');
    if(result.data===null)return {state:'inconclusive'};
    const r=result.data;
    if(!exact(r,['request_id','submission_id','created_at','state','title'])||r.request_id!==requestId||typeof r.created_at!=='string'||r.created_at.length>50||!Number.isFinite(Date.parse(r.created_at)))throw Error('Unavailable');
    if(r.state==='recorded'){
     if(!uuid.test(r.submission_id||'')||typeof r.title!=='string'||!r.title.trim()||r.title.length>120)throw Error('Unavailable');
     return {state:'observed',submissionId:r.submission_id,title:r.title};
    }
    if((r.state==='deleted'||r.state==='unavailable')&&r.submission_id===null&&r.title===null)return {state:r.state};
    throw Error('Unavailable');
   }catch{return {state:'unavailable'}}
  },
  // Only a never-dispatched request can be discarded without ambiguity.
  discardPrepared(){if(!ready()||sending||!record||record.state!=='prepared')return false;record=null;return true},
  acknowledge(id){if(!ready()||sending||!record||record.state!=='confirmed'||id!==record.id)return false;record=null;return true}
 };
}
module.exports={createMultilingualSubmissionCoordinatorDraft};
