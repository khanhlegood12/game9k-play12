'use strict';
const {createStudioLoadScope}=require('./studio-load-scope');
// Experimental adapter for the undeployed draft only. The caller must bind the
// client to the original authenticated session and discard results when it
// changes; this helper is not an authorization or stale-session boundary.
// 'unknown' includes timeouts, aborts and errors: the server may have committed.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createNotificationMarkRead(client,{timeoutMs=20000}={}){
 if(!client || typeof client.rpc!=='function' || !Number.isSafeInteger(timeoutMs) || timeoutMs<1 || timeoutMs>120000)throw Error('Invalid notification client');
 return async function markRead({id,userId,signal}={}){
  if(typeof id!=='string' || !UUID.test(id) || typeof userId!=='string' || !UUID.test(userId) || !signal || typeof signal.aborted!=='boolean' || typeof signal.addEventListener!=='function' || typeof signal.removeEventListener!=='function')throw Error('Invalid notification request');
  if(signal.aborted)return 'unknown';
  const scope=createStudioLoadScope(timeoutMs),cancel=()=>scope.cancel();
  try{
   signal.addEventListener('abort',cancel,{once:true});
   if(signal.aborted)return 'unknown';
   const result=await scope.wait(()=>{
    const query=client.rpc('game9k_mark_notification_read',{p_id:id,p_expected_user_id:userId});
    if(!query || typeof query.abortSignal!=='function')throw Error('Invalid query');
    return query.abortSignal(scope.signal);
   });
   if(signal.aborted || !result || result.error || typeof result.data!=='boolean')return 'unknown';
   return result.data?'marked':'not-found-or-not-owned';
  }catch{return 'unknown'}
  finally{signal.removeEventListener('abort',cancel);scope.finish()}
 };
}
module.exports={createNotificationMarkRead};
