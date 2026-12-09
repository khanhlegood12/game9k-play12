'use strict';
// Server-only coordinator; caller supplies an authorized client and signal.
// Never call with production data before the family release gates are met.
const {runFamilyRetentionPass}=require('./family-retention-pass');
const {readFamilyRetentionBacklog}=require('./family-retention-backlog');
const KINDS=Object.freeze(['history','invitations','unlink_challenges','invite_quotas']);
/**
 * Finite sequential pass followed by an independent aggregate observation.
 * Unknown or interrupted mutations stop the job: no automatic retry. Counts
 * are lower bounds and the observation is not evidence that deletion is done.
 */
async function runFamilyRetentionJob({client,signal,batchSize=100,maxBatches=5,timeoutMs=10000,now}={}){
 if(typeof window!=='undefined'||!client||typeof client.rpc!=='function'||!(signal instanceof AbortSignal)||
 !Number.isInteger(batchSize)||batchSize<1||batchSize>1000||!Number.isInteger(maxBatches)||maxBatches<1||maxBatches>20||
 !Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000||(now!==undefined&&typeof now!=='function'))throw Error('Retention unavailable');
 const passes={};
 for(const kind of KINDS){
  if(signal.aborted)return {status:'stopped',passes};
  let result;
  try{result=await runFamilyRetentionPass({client,kind,signal,batchSize,maxBatches,timeoutMs,...(now?{now}:{})});}
  catch{return {status:'unavailable',passes};}
  passes[kind]=result;
  if(result.status==='unknown'||result.status==='stopped')return {status:result.status,passes};
 }
 if(signal.aborted)return {status:'stopped',passes};
 const backlog=await readFamilyRetentionBacklog({client,signal,timeoutMs});
 if(backlog.status!=='observed')return {status:'unavailable',passes};
 return {status:'observed',passes,backlog};
}
module.exports={runFamilyRetentionJob};
