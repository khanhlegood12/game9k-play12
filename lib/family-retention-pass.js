'use strict';
// Server-side experiment only. No scheduler, credentials or production wiring.
// Calling this deletes data if given a real privileged client. The trusted job
// must choose configuration and keep service-role credentials off the client.
function cutoffForHistory(now){
 const date=now();
 if(!(date instanceof Date)||!Number.isFinite(date.getTime())||date.getUTCFullYear()<2000||date.getUTCFullYear()>9998)throw Error('Retention unavailable');
 const midnight=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 return new Date(midnight-90*86400000).toISOString().slice(0,10);
}
/**
 * One finite, dependency-injected pass. A zero result means only that no rows
 * were returned unlocked, not that the backlog is empty. An error or abort
 * after dispatch is unknown: a database transaction may still have committed.
 * No automatic retry or scheduler is provided; confirmed counts are lower bounds.
 */
async function runFamilyRetentionPass({client,kind,signal,batchSize=100,maxBatches=5,timeoutMs=10000,now=()=>new Date()}={}){
 if(typeof window!=='undefined'||!client||typeof client.rpc!=='function'||!['history','invitations','unlink_challenges','invite_quotas'].includes(kind)||
  !(signal instanceof AbortSignal)||!Number.isInteger(batchSize)||batchSize<1||batchSize>1000||
  !Number.isInteger(maxBatches)||maxBatches<1||maxBatches>20||!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000||typeof now!=='function')throw Error('Retention unavailable');
 const cutoff=kind==='history'?cutoffForHistory(now):null;
 const name={history:'game9k_purge_old_play_starts_batch',invitations:'game9k_purge_expired_family_invites_batch',unlink_challenges:'game9k_purge_expired_unlink_challenges_batch',invite_quotas:'game9k_clear_expired_invite_quotas_batch'}[kind];
 const args=Object.freeze(kind==='history'?{p_before:cutoff,p_limit:batchSize}:{p_limit:batchSize});
 let batches=0,removed=0;const controller=new AbortController();
 const abort=()=>controller.abort();
 if(signal.aborted)controller.abort();else signal.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,timeoutMs);
 try{
  for(let i=0;i<maxBatches;i++){
   if(controller.signal.aborted)return {status:'stopped',batches,removed};
   let onAbort;
   try{
    // Make the wait bounded even if a transport ignores AbortSignal. Abort is
    // best effort and cannot undo server-side deletion.
    const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));controller.signal.addEventListener('abort',onAbort,{once:true})});
    aborted.catch(()=>{}); // synchronous client failure can bypass Promise.race
    const req=client.rpc(name,args);if(!req||typeof req.abortSignal!=='function')throw Error('Unsupported client');
    if(controller.signal.aborted)throw Error('Aborted');
    const result=await Promise.race([req.abortSignal(controller.signal),aborted]);
    if(controller.signal.aborted||result?.error||!Number.isInteger(result?.data)||result.data<0||result.data>batchSize)throw Error('Unconfirmed batch');
    batches++;removed+=result.data;
    if(result.data===0)return {status:'zero',batches,removed};
   }catch{return {status:'unknown',batches,removed}}finally{if(onAbort)controller.signal.removeEventListener('abort',onAbort)}
  }
  return {status:'batch_limit',batches,removed};
 }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
}
module.exports={runFamilyRetentionPass};
