'use strict';
// Unwired prototype. No persistence or production UI.
const {previewInvitation,acceptInvitation}=require('./family-accept-actions');
const {waitForAbortable}=require('./progress-abort-wait');
const {invitationRpc}=require('./family-invitation-rpc');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE=/^[a-f0-9]{64}$/;
const isUuid=x=>typeof x==='string'&&UUID.test(x);
const hidden=Object.freeze({status:'hidden'});
function snapshot(context){
 try{const c=context.getContext();if(!c)return null;const {enabled,userId,epoch,revision}=c;if(enabled!==true||!isUuid(userId)||!isUuid(epoch)||!Number.isSafeInteger(revision)||revision<0)return null;return {userId,epoch,revision}}catch{return null}
}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision;
/** Host must synchronously invalidate on all session, consent, invitation and
 * lifecycle changes, including page hide and resume. Render only getSnapshot;
 * don't retain a copy or log/persist the bearer code. Server checks are still
 * required: timers, context and notifications cannot prove current authorization.
 * A confirmation consumes the private preview. The host must first display
 * the exact snapshot, explain sharing, and obtain an explicit user confirmation.
 * An uncertain response is never retried; server state may already have changed.
 */
function createFamilyInvitationPreviewView({client,context,leaseMs=10000,now=()=>performance.now(),wallNow=()=>Date.now(),canUse=()=>true,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 if(!client||typeof client.from!=='function'||typeof client.rpc!=='function'||!context||typeof context.getContext!=='function'||typeof context.subscribe!=='function'||!Number.isSafeInteger(leaseMs)||leaseMs<1000||leaseMs>30000||typeof now!=='function'||typeof wallNow!=='function'||typeof canUse!=='function'||typeof setTimer!=='function'||typeof clearTimer!=='function')throw Error('Invitation view unavailable');
 let disposed=false,generation=0,visible=null,timer=null,controller=null,stop=null,notifying=false,confirming=false;
 const listeners=new Set(),unknown=new Set();
 function allowed(){try{return canUse()===true}catch{return false}}
 const key=c=>`${c.userId.toLowerCase()}:${c.epoch.toLowerCase()}`;
 function hasUnknown(){const c=snapshot(context);return !!c&&unknown.has(key(c))}
 function notify(){if(notifying)return;notifying=true;try{for(const fn of [...listeners])try{fn()}catch{}}finally{notifying=false}}
 function invalidate(){
  if(disposed)return;
  const id=++generation;visible=null;
  if(timer!==null){try{clearTimer(timer)}catch{}timer=null}
  if(controller){controller.abort();controller=null}
  notify();return id;
 }
 function valid(entry=visible){
  if(disposed||!allowed()||!entry||!same(entry.context,snapshot(context)))return false;
  try{const t=now(),wall=wallNow();return Number.isFinite(t)&&t>=entry.started&&t<entry.deadline&&Number.isFinite(wall)&&wall>=entry.observedWall&&wall<entry.expiry}catch{return false}
 }
 function getSnapshot(){if(valid())return visible.result;if(visible)invalidate();return hidden}
 function subscribe(fn){if(disposed||typeof fn!=='function')throw Error('Invitation view unavailable');listeners.add(fn);return ()=>listeners.delete(fn)}
 async function preview(code){
  if(disposed||confirming||!allowed())return false;
  const observed=invalidate();
  if(disposed||generation!==observed||typeof code!=='string'||!CODE.test(code))return false;
  const captured=snapshot(context);let started;
  try{started=now()}catch{return false}
  if(!captured||unknown.has(key(captured))||!Number.isFinite(started)||started<0)return false;
  const request=new AbortController();controller=request;
  const current=()=>!disposed&&allowed()&&!request.signal.aborted&&generation===observed&&same(captured,snapshot(context));
  try{
   const profile=await waitForAbortable(request.signal,()=>{
    if(!current())throw Error('Context changed');
    const query=client.from('game9k_progress_profiles').select('user_id,progress_epoch,invitation_version').eq('user_id',captured.userId).maybeSingle();
    if(!query||typeof query.abortSignal!=='function')throw Error('Unsupported client');
    return query.abortSignal(request.signal);
   });
   if(!current()||profile?.error||profile?.data?.user_id!==captured.userId||profile.data.progress_epoch!==captured.epoch||!isUuid(profile.data.invitation_version))return false;
   const result=await previewInvitation(client,{userId:captured.userId,epoch:captured.epoch,version:profile.data.invitation_version,code},request.signal);
   const finished=now(),wall=wallNow(),expiry=Date.parse(result.expiresAt);
   if(!current()||!Number.isFinite(finished)||finished<started||finished>=started+leaseMs||!Number.isFinite(wall)||!Number.isFinite(expiry)||wall>=expiry)return false;
   // Expiry is an additional conservative display bound, never authorization.
   const deadline=Math.min(started+leaseMs,finished+(expiry-wall));
   visible={context:captured,started,deadline,observedWall:wall,expiry,privateView:result,result:Object.freeze({status:'ready',role:result.role,nickname:result.nickname,expiresAt:result.expiresAt})};
   const handle=setTimer(()=>{if(!disposed&&generation===observed)invalidate()},Math.max(0,deadline-finished));
   if(handle===null||handle===undefined||!current()||!valid()){if(handle!==null&&handle!==undefined)try{clearTimer(handle)}catch{};if(generation===observed)invalidate();return false}
   timer=handle;notify();return current()&&valid();
  }catch{if(generation===observed)invalidate();return false}
  finally{if(controller===request)controller=null}
 }
 // Only an explicit user confirmation of the displayed preview may invoke this.
 // Single component guard only; not a cross-tab or server idempotency guarantee.
 async function confirm(confirmed){
  if(disposed||confirming||confirmed!==true||!valid())return {status:'unavailable'};
  const selected=visible,captured=selected.context,privateView=selected.privateView;
  confirming=true;
  let request,observed;
  try{
   observed=invalidate(); // consume preview before any asynchronous mutation
   if(disposed||generation!==observed||!valid(selected))return {status:'unavailable'};
   request=new AbortController();controller=request;
   const current=()=>!disposed&&allowed()&&!request.signal.aborted&&generation===observed&&same(captured,snapshot(context));
   if(!current())return {status:'unavailable'};
   // Once dispatched, failure or invalidation cannot establish rollback.
   const result=await acceptInvitation(client,privateView,true,request.signal);
   if(!current()||result.status!=='accepted'){unknown.add(key(captured));notify();return {status:'unknown'}}
   return {status:'accepted'};
  }catch{unknown.add(key(captured));notify();return {status:'unknown'}}
  finally{if(controller===request)controller=null;confirming=false}
 }
 // Explicitly fence old acceptance attempts before allowing another preview.
 // Rotates the user's invitation version; it may supersede other pending actions.
 // The fence is not a read-only check and does not identify or prove a link.
 async function fence(confirmed,requireUnknown){
  const captured=snapshot(context);
  if(disposed||confirming||!allowed()||confirmed!==true||!captured||(requireUnknown&&!unknown.has(key(captured))))return {status:'unavailable'};
  confirming=true;let request,observed;
  try{
   observed=invalidate();
   if(disposed||!allowed()||generation!==observed||!same(captured,snapshot(context)))return {status:'unavailable'};
   request=new AbortController();controller=request;
   const current=()=>!disposed&&allowed()&&!request.signal.aborted&&generation===observed&&same(captured,snapshot(context));
   if(!current())return {status:'unavailable'};
   // A manual fence can also have an uncertain outcome. Block further previews
   // until a later fence is confirmed, even if this request is interrupted.
   unknown.add(key(captured));notify();
   if(!current())return {status:'unknown'};
   const count=await invitationRpc(client,'game9k_fence_family_invites',{p_expected_user_id:captured.userId,p_progress_epoch:captured.epoch},request.signal);
   if(!current()||!Number.isInteger(count)||count<0||count>5)return {status:'unknown'};
   unknown.delete(key(captured));notify();return {status:'fenced'};
  }catch{return {status:'unknown'}}
  finally{if(controller===request)controller=null;confirming=false}
 }
 function reconcile(confirmed){return fence(confirmed,true)}
 // Manual recovery after reload: no local unknown marker is required. It is a
 // mutation, not a status read, and cannot establish whether a link exists.
 function fencePrior(confirmed){return fence(confirmed,false)}
 function dispose(){if(disposed)return;invalidate();disposed=true;if(stop)try{stop()}catch{}stop=null;listeners.clear()}
 try{stop=context.subscribe(()=>invalidate());if(typeof stop!=='function')throw Error('Missing unsubscribe')}catch{disposed=true;throw Error('Invitation view unavailable')}
 return {preview,confirm,reconcile,fencePrior,hasUnknown,getSnapshot,subscribe,invalidate,dispose,notifyObservers:()=>{if(!disposed)notify()}};
}
module.exports={createFamilyInvitationPreviewView};
