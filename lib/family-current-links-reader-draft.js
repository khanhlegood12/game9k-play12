'use strict';
// Experimental, unwired reader for family_current_links_snapshot.sql only.
// Use an authenticated user-scoped client, never a service-role client.
const {waitForAbortable,usableSignal}=require('./progress-abort-wait');
const {normalizeProgressNickname}=require('./progress-nickname');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function capture(context){
 try{const c=context.getContext();if(!c||c.enabled!==true||typeof c.userId!=='string'||!UUID.test(c.userId)||typeof c.epoch!=='string'||!UUID.test(c.epoch)||!Number.isSafeInteger(c.revision)||c.revision<0)return null;return {userId:c.userId,epoch:c.epoch,revision:c.revision}}catch{return null}
}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision;
function parse(data){
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!=='links,truncated'||typeof data.truncated!=='boolean'||!Array.isArray(data.links)||data.links.length>20||(data.truncated&&data.links.length!==20))throw Error('Invalid links');
 const links=data.links.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='nickname,role'||!['parent','player'].includes(row.role)||typeof row.nickname!=='string'||normalizeProgressNickname(row.nickname)!==row.nickname)throw Error('Invalid links');
  return Object.freeze({role:row.role,nickname:row.nickname});
 });
 return {links:Object.freeze(links),truncated:data.truncated};
}
/**
 * Caller must provide a verified progress context, its synchronous invalidation
 * subscription, and a bounded abort signal. No visible state, retries or cache.
 * The host must clear data on auth, consent and lifecycle changes, and recheck
 * immediately before rendering. A result is only a point-in-time observation,
 * not proof of invitation acceptance, identity, or a current authorization.
 */
async function readFamilyCurrentLinksDraft({client,context,signal}={}){
 if(!client||typeof client.rpc!=='function'||!context||typeof context.getContext!=='function'||typeof context.subscribe!=='function'||!usableSignal(signal))return {status:'unavailable'};
 const initial=capture(context);if(!initial)return {status:'unavailable'};
 const local=new AbortController();let stop,stopOuter;
 const current=()=>!local.signal.aborted&&!signal.aborted&&same(initial,capture(context));
 try{
  stopOuter=()=>local.abort();signal.addEventListener('abort',stopOuter,{once:true});
  stop=context.subscribe(()=>local.abort());if(typeof stop!=='function')throw Error('Missing subscription');
  if(!current())return {status:'cancelled'};
  const result=await waitForAbortable(local.signal,()=>{
   if(!current())throw Error('Context changed');
   const request=client.rpc('game9k_current_family_links_snapshot_draft',{p_expected_user_id:initial.userId,p_progress_epoch:initial.epoch});
   if(!request||typeof request.abortSignal!=='function'||!current())throw Error('Unsupported client');
   return request.abortSignal(local.signal);
  });
  if(!current())return {status:'cancelled'};
  if(result?.error)throw Error('Links unavailable');
  const parsed=parse(result?.data);
  if(!current())return {status:'cancelled'};
  return Object.freeze({status:'ok',...initial,...parsed});
 }catch{return {status:current()?'unavailable':'cancelled'}}
 finally{if(stopOuter)signal.removeEventListener('abort',stopOuter);if(typeof stop==='function')try{stop()}catch{}}
}
module.exports={readFamilyCurrentLinksDraft};
