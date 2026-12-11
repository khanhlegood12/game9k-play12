'use strict';
// Coordinates local UI state only; backend authorization still relies on RLS
// and server-verified credentials, not the user object from the session.
function validUserSession(session){return !!session && typeof session==='object' && !!session.user && typeof session.user==='object' && typeof session.user.id==='string' && session.user.id.length>0}
function observeStudioSession({auth,onSession,onError,load,schedule=fn=>setTimeout(fn,0),timeoutMs=20000}={}){
 if(!auth||typeof auth.onAuthStateChange!=='function'||typeof auth.getSession!=='function'||typeof onSession!=='function'||typeof onError!=='function'||typeof load!=='function'||typeof schedule!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Session unavailable');
 let disposed=false,revision=0,subscription,timer,initialDecided=false;
 function stopTimer(){if(timer!==undefined){clearTimeout(timer);timer=undefined}}
 function accept(session){
  if(disposed)return;initialDecided=true;stopTimer();const observed=++revision,user=session?.user||null;
  onSession(user);
  // Do not run Supabase calls inside the auth callback, which can hold a lock.
  schedule(()=>{if(!disposed&&revision===observed)load(user)});
 }
 function fail(error){if(disposed||revision!==0)return;initialDecided=true;revision++;stopTimer();onError(error)}
 function rejectEvent(){
  // Invalidate pending work and ask the UI to clear its current account before
  // reporting unknown state; do not schedule a signed-out load.
  initialDecided=true;const rejected=++revision;stopTimer();onSession(null);
  // A consumer may synchronously process a newer event or dispose while
  // clearing identity. Do not let this old error mask that newer state.
  if(!disposed&&revision===rejected)onError(Error('Session unavailable'));
 }
 try{
  const response=auth.onAuthStateChange((event,session)=>{
   if(disposed)return;
   // Auth JS may emit INITIAL_SESSION null after swallowing a read error. Let
   // the independent bootstrap read decide this ambiguous case, with a bound.
   if(event==='INITIAL_SESSION'){
    if(initialDecided)return;
    if(session===null)return;
   }
   // Auth JS emits null for SIGNED_OUT and a session for the other known
   // non-initial events. Contradictory payloads are not evidence of sign-out.
   const needsSession=['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED','PASSWORD_RECOVERY','MFA_CHALLENGE_VERIFIED'].includes(event);
   // A future or malformed event has no defined identity semantics here. Do
   // not interpret its payload as a sign-in or sign-out; require a known event.
   if(event!=='INITIAL_SESSION' && event!=='SIGNED_OUT' && !needsSession){rejectEvent();return}
   if((event==='SIGNED_OUT' && session!==null)||(needsSession && session===null)||(session!==null && !validUserSession(session))){rejectEvent();return}
   accept(session);
  });subscription=response?.data?.subscription;
  if(!subscription||typeof subscription.unsubscribe!=='function')throw Error('Session unavailable');
  if(!initialDecided)timer=setTimeout(()=>fail(Error('Session unavailable')),timeoutMs);
  // A non-initial auth event wins over a late bootstrap read, including sign-out.
  Promise.resolve().then(()=>auth.getSession()).then(result=>{
   if(disposed||revision!==0)return;
   if(!result||typeof result!=='object'||result.error)throw Error('Session unavailable');
   const data=result.data;
   if(!data||typeof data!=='object'||!Object.hasOwn(data,'session'))throw Error('Session unavailable');
   const session=data.session;
   if(session!==null && !validUserSession(session))throw Error('Session unavailable');
   accept(session);
  }).catch(fail);
 }catch(error){disposed=true;stopTimer();try{subscription?.unsubscribe()}catch{}throw error}
 return ()=>{if(disposed)return;disposed=true;revision++;stopTimer();try{subscription.unsubscribe()}catch{}};
}
module.exports={observeStudioSession};
