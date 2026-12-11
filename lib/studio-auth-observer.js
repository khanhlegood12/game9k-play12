'use strict';
// Coordinates local UI state only; backend authorization still relies on RLS
// and server-verified credentials, not the user object from the session.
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
 try{
  const response=auth.onAuthStateChange((event,session)=>{
   if(disposed)return;
   // Auth JS may emit INITIAL_SESSION null after swallowing a read error. Let
   // the independent bootstrap read decide this ambiguous case, with a bound.
   if(event==='INITIAL_SESSION'){
    if(initialDecided)return;
    if(!session?.user)return;
   }
   accept(session);
  });subscription=response?.data?.subscription;
  if(!subscription||typeof subscription.unsubscribe!=='function')throw Error('Session unavailable');
  if(!initialDecided)timer=setTimeout(()=>fail(Error('Session unavailable')),timeoutMs);
  // A non-initial auth event wins over a late bootstrap read, including sign-out.
  Promise.resolve().then(()=>auth.getSession()).then(({data,error})=>{
   if(disposed||revision!==0)return;if(error)throw error;accept(data?.session||null);
  }).catch(fail);
 }catch(error){disposed=true;stopTimer();try{subscription?.unsubscribe()}catch{}throw error}
 return ()=>{if(disposed)return;disposed=true;revision++;stopTimer();try{subscription.unsubscribe()}catch{}};
}
module.exports={observeStudioSession};
