'use strict';
// Unwired, in-memory experiment. Not authorization, durable recovery, a
// cross-tab lock, catalog collision protection, or permission to publish.
// All writes require explicit calls and use a previously observed revision.
const {LANGUAGES}=require('./studio-submission-content');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const key=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fields=['submission_id','title','english','category','language','local_description','proposed_category','review_revision','reviewed_kind','reviewed_category_key','reviewed_category_name'];
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!!s.trim()&&!s.includes('\0')&&!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(s);
const category=s=>typeof s==='string'&&s.length<=60&&key.test(s);
const name=s=>text(s,200)&&[...s].length<=100&&!/[\u0000-\u001f\u007f]/u.test(s);
function snapshot(input,id){
 if(!exact(input,fields))throw Error('Unavailable');const row={};
 for(const field of fields){const d=Object.getOwnPropertyDescriptor(input,field);if(!d||!Object.hasOwn(d,'value')||!(typeof d.value==='string'||d.value===null))throw Error('Unavailable');row[field]=d.value}
 if(row.submission_id!==id||!uuid.test(row.review_revision||'')||!text(row.title,120)||!text(row.english,3000)||!LANGUAGES.includes(row.language)||(row.language==='en'?row.local_description!==null:!text(row.local_description,3000))||!(row.proposed_category===null||name(row.proposed_category)))throw Error('Unavailable');
 if(row.reviewed_kind===null){if(row.reviewed_category_key!==null||row.reviewed_category_name!==null||(row.proposed_category===null?!category(row.category):row.category!==null))throw Error('Unavailable')}
 else if(row.reviewed_kind==='existing'){if(!category(row.category)||row.reviewed_category_key!==row.category||row.reviewed_category_name!==null)throw Error('Unavailable')}
 else if(row.reviewed_kind==='new'){if(!name(row.proposed_category)||row.category!==null||!category(row.reviewed_category_key)||!name(row.reviewed_category_name))throw Error('Unavailable')}
 else throw Error('Unavailable');
 return Object.freeze(row);
}
function createMultilingualReviewCoordinatorDraft({adminId,submissionId,client,randomUUID,current,getSessionRevision,signal,timeoutMs=20000}={}){
 if(!uuid.test(adminId||'')||!uuid.test(submissionId||'')||!client||typeof client.rpc!=='function'||typeof randomUUID!=='function'||typeof current!=='function'||typeof getSessionRevision!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000||(signal!==undefined&&!(signal instanceof AbortSignal)))throw Error('Review coordinator unavailable');
 let revision;try{revision=getSessionRevision()}catch{throw Error('Review coordinator unavailable')}
 if(!Number.isSafeInteger(revision)||revision<0)throw Error('Review coordinator unavailable');
 let invalidated=false,busy=false,row=null,pending=null;const used=new Set();
 const ready=()=>{try{if(invalidated)return false;const active=current()===true&&!signal?.aborted,now=getSessionRevision();if(!Number.isSafeInteger(now)||now!==revision){invalidated=true;return false}return active}catch{invalidated=true;return false}};
 async function call(method,args){
  const controller=new AbortController();let timer,abortListener;
  try{const request=client.rpc(method,args);if(!request||typeof request.abortSignal!=='function')throw Error('Unavailable');const promise=request.abortSignal(controller.signal);
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Timed out'))},timeoutMs)});
   const cancelled=signal&&new Promise((_,reject)=>{abortListener=()=>{controller.abort();reject(Error('Cancelled'))};signal.addEventListener('abort',abortListener,{once:true});if(signal.aborted)abortListener()});
   return await Promise.race(cancelled?[promise,deadline,cancelled]:[promise,deadline]);
  }finally{clearTimeout(timer);if(abortListener)signal.removeEventListener('abort',abortListener)}
 }
 return {
  inspect(){if(!ready())return {state:'unavailable'};if(busy)return {state:'busy'};if(pending)return {state:pending.state,requestId:pending.args.p_request_id,...(pending.result?{revision:pending.result}:{})};return row?{state:'ready',snapshot:{...row}}:{state:'empty'}},
  async load(){
   if(!ready()||busy||(pending&&pending.state!=='confirmed'))return {state:'unavailable'};busy=true;row=null;
   try{const result=await call('game9k_prepare_multilingual_review_snapshot',{p_expected_admin:adminId,p_submission:submissionId});if(!ready()||!result||result.error!==null)throw Error('Unavailable');const next=snapshot(result.data,submissionId);row=next;pending=null;return {state:'ready',snapshot:{...row}}}catch{return {state:'unavailable'}}finally{busy=false}
  },
  prepare(decision){try{
   if(!ready()||busy||pending||!row||!exact(decision,['kind','key','name']))return false;
   const d={};for(const field of ['kind','key','name']){const prop=Object.getOwnPropertyDescriptor(decision,field);if(!prop||!Object.hasOwn(prop,'value'))return false;d[field]=prop.value}
   if(!category(d.key)||(d.kind==='existing'?d.name!==null:d.kind==='new'?(!name(row.proposed_category)||!name(d.name)):true))return false;
   const request=randomUUID();if(!uuid.test(request||'')||used.has(request)||!ready())return false;used.add(request);
   pending={state:'prepared',result:null,args:Object.freeze({p_expected_admin:adminId,p_request_id:request,p_submission:submissionId,p_expected_revision:row.review_revision,p_kind:d.kind,p_key:d.key,p_name:d.name})};return true;
  }catch{return false}},
  // Observation cannot authenticate the locally retained payload. It never
  // confirms, unlocks or retries the write and may already be stale.
  async observe(){
   if(!ready()||busy||!pending||pending.state!=='uncertain')return {state:'unavailable'};busy=true;const request=pending;
   try{
    const result=await call('game9k_prepare_multilingual_review_receipt',{p_expected_admin:adminId,p_submission:submissionId,p_request_id:request.args.p_request_id});
    if(!ready()||pending!==request||!result||result.error!==null)throw Error('Unavailable');
    if(result.data===null)return {state:'inconclusive'};const r=result.data;
    if(!exact(r,['request_id','created_at','state','submission_id','revision'])||r.request_id!==request.args.p_request_id||typeof r.created_at!=='string'||r.created_at.length>50||!Number.isFinite(Date.parse(r.created_at)))throw Error('Unavailable');
    if(r.state==='recorded'&&r.submission_id===submissionId&&uuid.test(r.revision||'')&&r.revision!==request.args.p_expected_revision)return {state:'observed',revision:r.revision};
    if((r.state==='deleted'||r.state==='unavailable')&&r.submission_id===null&&r.revision===null)return {state:r.state};
    throw Error('Unavailable');
   }catch{return {state:'unavailable'}}finally{busy=false}
  },
  discardPrepared(){if(!ready()||busy||!pending||pending.state!=='prepared')return false;pending=null;return true},
  async send(){
   if(!ready()||busy||!pending)return {state:'unavailable'};if(pending.state==='confirmed')return {state:'confirmed',revision:pending.result};busy=true;pending.state='uncertain';
   try{const result=await call('game9k_prepare_multilingual_category_review',pending.args);if(!ready()||!result||result.error!==null||!uuid.test(result.data||'')||result.data===pending.args.p_expected_revision)return {state:'uncertain'};pending.state='confirmed';pending.result=result.data;row=null;return {state:'confirmed',revision:pending.result}}
   catch{return {state:'uncertain'}}finally{busy=false}
  }
 };
}
module.exports={createMultilingualReviewCoordinatorDraft};
