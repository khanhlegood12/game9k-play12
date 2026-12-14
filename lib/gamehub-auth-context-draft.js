'use strict';
// Unwired experiment; NOT an authorization boundary or a server verifier.
// Requires a genuine user-scoped auth client. Never use a service-role client.
const {waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createGamehubAuthContext(auth,{timeoutMs=10000}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Auth context unavailable');
 let revision=0,current=null,active=false,disposed=false,subscription=null,scheduled=null;
 const listeners=new Set(),pending=new Set();
 function notify(){for(const fn of [...listeners]){try{fn()}catch{}}}
 function clearScheduled(){if(scheduled!==null)clearTimeout(scheduled);scheduled=null}
 function invalidate(){
  if(disposed)return null;
  clearScheduled();
  // Never reuse a generation when the safe integer range is exhausted.
  if(revision===Number.MAX_SAFE_INTEGER){dispose();return null}
  const next=++revision;for(const c of pending)c.abort();pending.clear();current=null;notify();return next;
 }
 function getContext(){return current?{...current}:null}
 function subscribe(listener){if(disposed||typeof listener!=='function')throw Error('Auth context unavailable');listeners.add(listener);return ()=>listeners.delete(listener)}
 async function refresh(){
  if(!active||disposed)return false;
  const observed=invalidate();if(observed===null||!active||disposed||revision!==observed)return false;
  const controller=new AbortController();pending.add(controller);const timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   // Ignore event/session payloads; the genuine user client must validate with
   // the auth server. Abort stops waiting locally, not necessarily the request.
   const result=await waitForAbortable(controller.signal,()=>auth.getUser());
   if(controller.signal.aborted||disposed||!active||revision!==observed||result?.error)return false;
   const userId=result?.data?.user?.id;if(typeof userId!=='string'||!UUID.test(userId))return false;
   current={verified:true,userId:userId.toLowerCase(),revision:observed};notify();
   return !disposed&&active&&revision===observed&&current!==null;
  }catch{return false}finally{clearTimeout(timeout);pending.delete(controller)}
 }
 function schedule(){if(!active||disposed)return;clearScheduled();scheduled=setTimeout(()=>{scheduled=null;void refresh()},0)}
 function start(){
  if(disposed)return false;if(active)return true;
  if(!auth||typeof auth.getUser!=='function'||typeof auth.onAuthStateChange!=='function')return false;
  active=true;let candidate;
  try{
   const response=auth.onAuthStateChange(()=>{
    if(!active||disposed)return;
    // Never call another async auth API inside a Supabase auth callback.
    invalidate();schedule();
   });
   candidate=response?.data?.subscription;
   if(response?.error||!candidate||typeof candidate.unsubscribe!=='function')throw Error('Missing subscription');
   if(!active||disposed){try{candidate.unsubscribe()}catch{}return false}
   subscription=candidate;schedule();return true;
  }catch{
   try{candidate?.unsubscribe?.()}catch{}active=false;clearScheduled();invalidate();return false;
  }
 }
 function dispose(){
  if(disposed)return;
  clearScheduled();active=false;disposed=true;current=null;
  for(const c of pending)c.abort();pending.clear();notify();
  try{subscription?.unsubscribe()}catch{}subscription=null;listeners.clear();
 }
 return Object.freeze({start,refresh,invalidate,getContext,subscribe,dispose});
}
module.exports={createGamehubAuthContext};
