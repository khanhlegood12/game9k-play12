'use strict';
// Experimental server-only read. No scheduler, credentials or production use.
// This aggregate is sensitive operational data; never expose it to browsers.
function valid(data){
 if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).sort().join(',')!=='cutoff_at,history_at_least,history_before,history_capped,invitations_at_least,invitations_capped,invite_quotas_at_least,invite_quotas_capped,unlink_challenges_at_least,unlink_challenges_capped')return false;
 if(typeof data.cutoff_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(data.cutoff_at)||typeof data.history_before!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.history_before))return false;
 const t=Date.parse(data.cutoff_at),day=data.cutoff_at.slice(0,10);
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==day||new Date(t).toISOString().slice(0,19)!==data.cutoff_at.slice(0,19))return false;
 if(new Date(Date.parse(day+'T00:00:00Z')-90*86400000).toISOString().slice(0,10)!==data.history_before)return false;
 for(const kind of ['history','invitations','unlink_challenges','invite_quotas']){
  const n=data[`${kind}_at_least`],c=data[`${kind}_capped`];
  if(!Number.isInteger(n)||n<0||n>1000||typeof c!=='boolean'||(c&&n!==1000))return false;
 }
 return true;
}
async function readFamilyRetentionBacklog({client,signal,timeoutMs=10000}={}){
 if(typeof window!=='undefined'||!client||typeof client.rpc!=='function'||!(signal instanceof AbortSignal)||!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000)throw Error('Retention unavailable');
 if(signal.aborted)return {status:'unavailable'};
 const controller=new AbortController(),abort=()=>controller.abort();signal.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,timeoutMs);let onAbort;
 try{
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));controller.signal.addEventListener('abort',onAbort,{once:true})});aborted.catch(()=>{});
  const request=client.rpc('game9k_retention_backlog',{});if(!request||typeof request.abortSignal!=='function'||controller.signal.aborted)throw Error('Unavailable');
  const result=await Promise.race([request.abortSignal(controller.signal),aborted]);
  if(controller.signal.aborted||result?.error||!valid(result?.data))throw Error('Unavailable');
  const d=result.data;return Object.freeze({status:'observed',cutoffAt:d.cutoff_at,historyBefore:d.history_before,historyAtLeast:d.history_at_least,historyCapped:d.history_capped,invitationsAtLeast:d.invitations_at_least,invitationsCapped:d.invitations_capped,unlinkChallengesAtLeast:d.unlink_challenges_at_least,unlinkChallengesCapped:d.unlink_challenges_capped,inviteQuotasAtLeast:d.invite_quotas_at_least,inviteQuotasCapped:d.invite_quotas_capped});
 }catch{return {status:'unavailable'}}finally{if(onAbort)controller.signal.removeEventListener('abort',onAbort);clearTimeout(timer);signal.removeEventListener('abort',abort)}
}
module.exports={readFamilyRetentionBacklog};
