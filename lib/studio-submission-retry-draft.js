'use strict';
// UNWIRED EXPERIMENT. A tab-scoped request receipt, not an authorization or a
// cross-tab lock. sessionStorage contains private draft text: do not enable
// without a privacy/retention policy, XSS review, session handling, an isolated
// backend and explicit user-facing recovery UX. Never use a service-role client.
const {LANGUAGES}=require('./studio-submission-content');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fields=['studio','title','url','image','english','language','local','category','proposal'];
const keyPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function exact(x,keys){return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))}
function copyPayload(input){
 if(!exact(input,fields))throw Error('Invalid submission');
 const p={};for(const k of fields){const prop=Object.getOwnPropertyDescriptor(input,k);if(!prop||!Object.hasOwn(prop,'value')||!(typeof prop.value==='string'||prop.value===null))throw Error('Invalid submission');p[k]=prop.value}
 for(const [k,max] of [['studio',100],['title',120],['url',2048],['image',2048],['english',3000]])if(typeof p[k]!=='string'||!p[k].trim()||p[k].length>max||p[k].includes('\0'))throw Error('Invalid submission');
 if(!LANGUAGES.includes(p.language)||(p.language==='en'?p.local!==null:typeof p.local!=='string'||!p.local.trim()||p.local.length>3000||p.local.includes('\0')))throw Error('Invalid submission');
 if(p.category===null){if(typeof p.proposal!=='string'||!p.proposal.trim()||[...p.proposal].length>100||/[\u0000-\u001f\u007f]/u.test(p.proposal))throw Error('Invalid submission')}
 else if(typeof p.category!=='string'||!keyPattern.test(p.category)||p.category.length>60||p.proposal!==null)throw Error('Invalid submission');
 return p;
}
function createStudioSubmissionRetryDraft({ownerId,storage,randomUUID,client,current,signal,timeoutMs=20000}={}){
 if(!uuid.test(ownerId||'')||!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function'||typeof randomUUID!=='function'||!client||typeof client.rpc!=='function'||typeof current!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000||(signal!==undefined&&!(signal instanceof AbortSignal)))throw Error('Submission recovery unavailable');
 const storageKey=`studio-submission-draft-v1:${ownerId}`;let locked=false;
 function read(){
  const raw=storage.getItem(storageKey);if(raw===null)return null;if(typeof raw!=='string'||raw.length>50000)throw Error('Submission recovery unavailable');
  let x;try{x=JSON.parse(raw)}catch{throw Error('Submission recovery unavailable')}
  if(!exact(x,['version','owner','request','payload','result'])||x.version!==1||x.owner!==ownerId||!uuid.test(x.request||'')||!(x.result===null||uuid.test(x.result||'')))throw Error('Submission recovery unavailable');
  x.payload=copyPayload(x.payload);return x;
 }
 function save(x){const raw=JSON.stringify(x);storage.setItem(storageKey,raw);if(storage.getItem(storageKey)!==raw)throw Error('Submission recovery unavailable')}
 function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
 function ready(){return current()===true&&!signal?.aborted}
 return {
  inspect(){try{if(!ready())return {state:'unavailable'};const record=read();return record?{state:record.result?'confirmed':'pending',requestId:record.request,payload:{...record.payload},...(record.result?{submissionId:record.result}:{})}:{state:'empty'}}catch{return {state:'unavailable'}}},
  prepare(payload){try{if(locked||!ready()||read()!==null)return false;const p=copyPayload(payload),request=randomUUID();if(!uuid.test(request||'')||!ready())return false;save({version:1,owner:ownerId,request,payload:p,result:null});return ready()}catch{return false}},
  async send(){
   if(locked||!ready())return {state:'unavailable'};locked=true;let dispatched=false,timer,abortListener;const controller=new AbortController();
   try{
    const record=read();if(!record)return {state:'unavailable'};if(record.result)return {state:'confirmed',submissionId:record.result};
    const p=record.payload;if(!ready())return {state:'unavailable'};
    const args={p_expected_user:ownerId,p_request_id:record.request,p_studio:p.studio,p_title:p.title,p_url:p.url,p_image:p.image,p_english:p.english,p_language:p.language,p_local:p.local,p_category:p.category,p_proposal:p.proposal};
    // Dispatch is ambiguous even when the RPC throws or the response is lost.
    dispatched=true;let request=client.rpc('game9k_submit_game_details_once_draft',args);if(!request||typeof request.abortSignal!=='function')throw Error('Unavailable');request=request.abortSignal(controller.signal);
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Timed out'))},timeoutMs)});
    const cancelled=signal&&new Promise((_,reject)=>{abortListener=()=>{controller.abort();reject(Error('Cancelled'))};signal.addEventListener('abort',abortListener,{once:true});if(signal.aborted)abortListener()});
    const result=await Promise.race(cancelled?[request,deadline,cancelled]:[request,deadline]);if(!ready()||!result||result.error!==null||!uuid.test(result.data||''))return {state:'uncertain'};
    if(!same(read(),record))return {state:'uncertain'};
    save({...record,result:result.data});if(!ready())return {state:'uncertain'};
    return {state:'confirmed',submissionId:result.data};
   }catch{return {state:dispatched?'uncertain':'unavailable'}}finally{clearTimeout(timer);if(abortListener)signal.removeEventListener('abort',abortListener);locked=false}
  },
  // Explicit acknowledgement only after showing the confirmed submission.
  // Never erase a pending/uncertain record, even on sign-out or failure.
  acknowledge(submissionId){try{if(locked||!ready()||!uuid.test(submissionId||''))return false;const record=read();if(!record||record.result!==submissionId)return false;storage.removeItem(storageKey);return storage.getItem(storageKey)===null&&ready()}catch{return false}}
 };
}
module.exports={createStudioSubmissionRetryDraft};
