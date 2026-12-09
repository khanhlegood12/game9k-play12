'use strict';
// Read-only staging helper. Auth events invalidate synchronously; event payloads
// are never trusted as identity. Callers must not reuse it across clients.
function createFamilyStagingAccountReader(client,onChange){
 if(!client?.auth?.onAuthStateChange||!client?.auth?.getUser||typeof client.from!=='function'||typeof onChange!=='function')throw Error('Unavailable');
 let revision=0, disposed=false, timer=null, subscription=null;
 function publish(status){if(!disposed)onChange(status)}
 function refresh(){
  if(disposed)return;
  const current=++revision;publish({status:'checking'});
  // Never call an async Supabase method inside an auth callback (auth lock).
  if(timer!==null)clearTimeout(timer);
  timer=setTimeout(async()=>{
   timer=null;
   try{
    const auth=await client.auth.getUser();if(disposed||current!==revision)return;
    if(auth?.error){publish({status:auth.error.name==='AuthSessionMissingError'?'signed_out':'unavailable'});return}
    if(!auth?.data||!Object.prototype.hasOwnProperty.call(auth.data,'user')){publish({status:'unavailable'});return}
    if(auth.data.user===null){publish({status:'signed_out'});return}
    const id=auth.data.user?.id;
    if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){publish({status:'unavailable'});return}
    const profile=await client.from('game9k_progress_profiles').select('user_id').eq('user_id',id).maybeSingle();
    if(disposed||current!==revision)return;
    if(profile?.error||!(profile?.data===null||profile?.data?.user_id===id)){publish({status:'unavailable'});return}
    publish({status:profile.data===null?'disabled':'enabled'});
   }catch{if(!disposed&&current===revision)publish({status:'unavailable'})}
  },0);
 }
 try{subscription=client.auth.onAuthStateChange(refresh)?.data?.subscription;if(typeof subscription?.unsubscribe!=='function')throw Error('Unavailable');refresh()}
 catch{disposed=true;if(timer!==null)clearTimeout(timer);try{subscription?.unsubscribe()}catch{}throw Error('Unavailable')}
 return {refresh,dispose(){if(disposed)return;disposed=true;revision++;if(timer!==null)clearTimeout(timer);try{subscription.unsubscribe()}catch{}}};
}
module.exports={createFamilyStagingAccountReader};
