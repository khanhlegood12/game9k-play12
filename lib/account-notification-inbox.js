'use strict';
const {createNotificationReader}=require('./account-notification-reader');
const {createNotificationNavigation}=require('./account-notification-navigation');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Unconnected prototype. Caller must call setSession on every auth/session
// change, including token/session changes for the same user. This coordinates
// local state only: the server must enforce authorization and the expected ID.
function createNotificationInbox({fetchPage,onState,timeoutMs}={}){
 if(typeof onState!=='function')throw Error('Invalid inbox');
 const navigation=createNotificationNavigation();
 let userId=null,unreadOnly=false,ready=null,disposed=false,generation=0;
 const reader=createNotificationReader({fetchPage,timeoutMs,onState:state=>{
  if(state.status==='ready'){
   const current=ready;
   if(!current || current.userId!==state.userId)return;
   // Keep a detached navigation copy; a UI callback may mutate its own rows.
   current.rows=state.rows.map(row=>({...row}));
   onState({status:'ready',userId:state.userId,page:current.ticket.page,unreadOnly,rows:state.rows,canNext:state.rows.length===8 && current.ticket.page<1000});
  }else if(state.status==='loading'){
   onState({status:'loading',userId:state.userId,rows:[]});
  }else if(state.status==='error'){
   ready=null;onState({status:'error',userId:state.userId,rows:[]});
  }else onState({status:'idle',userId:null,rows:[]});
 }});
 function setSession(id){
  if(disposed)return;
  const valid=id===null || (typeof id==='string' && UUID.test(id));
  generation++;userId=valid?id:null;unreadOnly=false;ready=null;navigation.clear();reader.clear();
  if(!valid)throw Error('Invalid session');
 }
 function setFilter(value){
  if(disposed)return;
  if(typeof value!=='boolean')throw Error('Invalid filter');
  generation++;unreadOnly=value;ready=null;navigation.setFilter(value);reader.clear();
 }
 // Boolean results report only whether navigation was accepted; they never
 // confirm a read succeeded. Use onState for loading/ready/error.
 function load(){
  if(disposed||!userId)return Promise.resolve(false);
  generation++;const ticket=navigation.beginRead();ready={ticket,userId,rows:null};
  return reader.load({userId,unreadOnly,cursor:ticket.cursor}).then(()=>true);
 }
 // Restart from the head, preserving the selected filter. A refresh is only a
 // new observation: it neither creates a database snapshot nor fences writes.
 function refresh(){
  if(disposed||!userId)return Promise.resolve(false);
  const current=++generation;ready=null;navigation.setFilter(unreadOnly);reader.clear();
  // onState is caller code and can synchronously switch sessions, dispose, or
  // start its own load while clear() emits idle. Do not start an obsolete read.
  if(disposed||current!==generation)return Promise.resolve(false);
  return load();
 }
 function next(){
  if(disposed||!ready?.rows||!navigation.advance(ready.ticket,ready.rows))return Promise.resolve(false);
  ready=null;return load();
 }
 function back(){
  if(disposed||!navigation.back())return Promise.resolve(false);
  ready=null;return load();
 }
 function dispose(){if(disposed)return;disposed=true;generation++;ready=null;userId=null;reader.dispose()}
 return {setSession,setFilter,load,refresh,next,back,dispose};
}
module.exports={createNotificationInbox};
