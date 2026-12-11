'use strict';
const {waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
// Unconnected prototype. Caller must report every session change, even for the
// same user, and must supply the bounded mark-read adapter. RLS and the draft
// RPC must enforce auth and recipient ownership; its expected-user check
// is only an account-switch fence, not authorization.
function createNotificationMarkController({markRead,onState}={}){
 if(typeof markRead!=='function'||typeof onState!=='function')throw Error('Invalid controller');
 let userId=null,active=null,generation=0,disposed=false;
 function setSession(id){
  if(disposed)return;
  const valid=id===null||uuid(id);generation++;active?.abort();active=null;userId=valid?id:null;
  onState({status:'idle',userId:null,id:null});
  if(!valid)throw Error('Invalid session');
 }
 async function mark(id){
  if(disposed||!userId||active||!uuid(id))return false;
  const owner=userId,current=++generation,controller=new AbortController();active=controller;
  try{
   // A caller callback failure is not a server result. Propagate it instead of
   // emitting a fabricated unknown state; always release the local controller.
   onState({status:'pending',userId:owner,id});
   let status;
   try{
    const result=await waitForAbortable(controller.signal,()=>markRead({id,userId:owner,signal:controller.signal}));
    if(disposed||current!==generation)return true;
    status=result==='marked'||result==='not-found-or-not-owned'?result:'unknown';
   }catch{
    if(disposed||current!==generation)return true;
    status='unknown';
   }
   onState({status,userId:owner,id});
  }finally{if(active===controller)active=null}
  // True means only that a request was accepted, not that it committed.
  return true;
 }
 function dispose(){if(disposed)return;disposed=true;generation++;active?.abort();active=null;userId=null}
 return {setSession,mark,dispose};
}
module.exports={createNotificationMarkController};
