'use strict';
// Staging-only coordinator: a real user-scoped client, never a service key.
const {waitForAbortable}=require('./progress-abort-wait');
const {changeProgressConsent}=require('./progress-consent-actions');
const {normalizeProgressNickname}=require('./progress-nickname');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createStagingConsent(client,notify,{timeoutMs=10000}={}){
 if(!client?.auth?.getUser||!client?.auth?.onAuthStateChange||!client?.rpc||typeof notify!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000)throw Error('Unavailable');
 let disposed=false,revision=0,busy=false,view=null,controller=null,sub,phase='idle';
 function invalidate(){const interrupted=phase==='saving';revision++;view=null;controller?.abort();controller=null;busy=false;phase='idle';if(!disposed)notify({status:interrupted?'unknown':'idle'});}
 function begin(){if(disposed||busy)return null;busy=true;const id=++revision,ctrl=new AbortController();controller=ctrl;const timer=setTimeout(()=>ctrl.abort(),timeoutMs);return {id,ctrl,timer};}
 function finish(op){clearTimeout(op.timer);if(controller===op.ctrl)controller=null;if(!disposed&&op.id===revision){busy=false;phase='idle';}}
 function current(op){return !disposed&&op.id===revision&&!op.ctrl.signal.aborted}
 async function verified(signal){
  const result=await waitForAbortable(signal,()=>client.auth.getUser());
  const u=result?.data?.user;
  if(result?.error||typeof u?.id!=='string'||!UUID.test(u.id)||typeof u.email!=='string'||!u.email.trim()||u.email.length>320)throw Error('Unavailable');
  return {id:u.id,email:u.email};
 }
 async function prepare(){
  const op=begin();if(!op)return {status:'unavailable'};view=null;phase='loading';notify({status:'loading'});
  try{
   const user=await verified(op.ctrl.signal);if(!current(op))throw Error('Unavailable');
   // Fence old consent decisions before displaying a new explicit confirmation.
   const request=client.rpc('game9k_fence_progress_consent',{p_expected_user_id:user.id});
   if(!request||typeof request.abortSignal!=='function')throw Error('Unavailable');
   const result=await waitForAbortable(op.ctrl.signal,()=>request.abortSignal(op.ctrl.signal));
   const row=result?.data?.[0];
   if(!current(op)||result?.error||!Array.isArray(result?.data)||result.data.length!==1||!UUID.test(row?.consent_version||'')||!(row.progress_epoch===null||UUID.test(row.progress_epoch||'')))throw Error('Unavailable');
   view=Object.freeze({userId:user.id,version:row.consent_version,epoch:row.progress_epoch});
   const state={status:'ready',enabled:view.epoch!==null,email:user.email};notify(state);return state;
  }catch{if(!disposed&&op.id===revision)notify({status:'unavailable'});return {status:'unavailable'}}finally{finish(op)}
 }
 async function confirm({confirmed,ageConfirmed,nickname}={}){
  if(!view||confirmed!==true||(view.epoch===null&&(ageConfirmed!==true||normalizeProgressNickname(nickname)===null)))return {status:'invalid'};
  const op=begin();if(!op)return {status:'unavailable'};const captured=view;view=null;phase='saving';notify({status:'saving'});
  try{
   const user=await verified(op.ctrl.signal);
   if(!current(op)||user.id!==captured.userId)throw Error('Unavailable');
   // No tracking client is attached to this staging screen. Real production
   // tracking must supply its own context and pause it during consent changes.
   const result=await changeProgressConsent({client,context:{beginConsentChange:()=>()=>{}},view:captured,action:captured.epoch===null?'enable':'disable',confirmed:true,ageConfirmed,nickname,signal:op.ctrl.signal});
   if(!current(op)){if(!disposed&&op.id===revision)notify({status:'unknown'});return {status:'unknown'};}
   const state=result.status==='applied'?{status:'applied',enabled:result.enabled}:{status:'unknown'};notify(state);return state;
  }catch{if(!disposed&&op.id===revision)notify({status:'unknown'});return {status:'unknown'}}finally{finish(op)}
 }
 try{sub=client.auth.onAuthStateChange(invalidate)?.data?.subscription;if(typeof sub?.unsubscribe!=='function')throw Error('Unavailable')}
 catch{try{sub?.unsubscribe()}catch{}throw Error('Unavailable')}
 return {prepare,confirm,dispose(){if(disposed)return;disposed=true;invalidate();try{sub.unsubscribe()}catch{}}};
}
module.exports={createStagingConsent};
