'use strict';
// Unwired experiment: coordinates one journal instance in one JS realm only.
// No authentication, cross-tab lock, automatic retries, release, or UI.
const {captureRoundRequest,createRoundOnceDraft}=require('./funding-round-once-draft');
const {usableSignal}=require('./progress-abort-wait');
const PLACEHOLDER='00000000-0000-4000-8000-000000000000';
function createRoundRecoveryFlowDraft({journal,client,isCurrent}={}){
 if(!journal||typeof journal.reserve!=='function'||typeof journal.match!=='function'||!client||typeof client.rpc!=='function'||typeof isCurrent!=='function')throw Error('Round recovery unavailable');
 let busy=false,started=false,confirmed=false;
 const current=id=>{try{return isCurrent(id)===true}catch{return false}};
 const signalReady=signal=>{try{return usableSignal(signal)}catch{return false}};
 // Snapshot before yielding: mutable form objects cannot alter a later retry.
 function snapshot(value){return captureRoundRequest({...value,requestId:PLACEHOLDER})}
 async function run(kind,value,signal){
  if(busy)return {status:'busy'};
  if(confirmed)return {status:'confirmed-previously'};
  if(kind==='begin'&&started)return {status:'recovery-required'};
  let input;try{input=snapshot(value)}catch{return {status:'unavailable'}}
  if(!signalReady(signal))return {status:'unavailable'};
  if(!current(input.adminId))return {status:'stale'};
  // Take the local lock before any await, including before storage access.
  busy=true;
  try{
   let capture;
   if(kind==='begin'){
    // Even an error or timeout may hide a committed reservation. This flow
    // never creates a second key in this instance or clears the first.
    started=true;
    try{capture=await journal.reserve(input)}catch{return {status:'recovery-required'}}
   }else{
    // A missing read is not proof that an earlier reservation or dispatch
    // cannot still complete; never fall back to a new key in this instance.
    started=true;
    let match;try{match=await journal.match(input)}catch{return {status:'recovery-required'}}
    if(!current(input.adminId))return {status:'stale'};
    if(!match||!['missing','changed','mismatch','matched'].includes(match.status))return {status:'recovery-required'};
    if(match.status!=='matched')return {status:match.status};
    try{capture=captureRoundRequest(match.capture)}catch{return {status:'recovery-required'}}
    // Do not trust an injected journal to substitute a different account or
    // form. A conforming journal already checks this; keep the boundary safe.
    if(capture.adminId!==input.adminId||['studioName','gameTitle','version','description','status'].some(k=>capture[k]!==input[k]))return {status:'recovery-required'};
    started=true;
   }
   // Revalidate even for a substituted/malformed journal implementation.
   try{capture=captureRoundRequest(capture)}catch{return {status:'recovery-required'}}
   if(capture.adminId!==input.adminId||['studioName','gameTitle','version','description','status'].some(k=>capture[k]!==input[k]))return {status:'recovery-required'};
   if(!current(input.adminId))return {status:'stale'};
   const result=await createRoundOnceDraft(client,capture,signal,()=>current(input.adminId));
   if(result.status==='confirmed')confirmed=true;
   if(!current(input.adminId))return {status:'stale'};
   return result;
  }finally{busy=false}
 }
 return Object.freeze({begin:(value,signal)=>run('begin',value,signal),retry:(value,signal)=>run('retry',value,signal)});
}
module.exports={createRoundRecoveryFlowDraft};
