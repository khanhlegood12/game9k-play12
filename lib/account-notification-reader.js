'use strict';
const {createStudioLoadScope}=require('./studio-load-scope');
const {validateNotificationPage,notificationNextCursor}=require('./account-notification-page');
// Prototype UI coordinator only. Caller must supply a session-scoped fetchPage;
// the backend must enforce RLS. Never enable this against an undeployed schema.
function createNotificationReader({fetchPage,onState,timeoutMs=20000}={}){
 if(typeof fetchPage!=='function'||typeof onState!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Invalid reader');
 let generation=0,active=null,disposed=false;
 async function load({userId,unreadOnly=false,cursor=null}={}){
  if(disposed)return;
  if(typeof userId!=='string'||!userId||typeof unreadOnly!=='boolean'||(cursor!==null&&(!cursor||typeof cursor.createdAt!=='string'||typeof cursor.id!=='string')))throw Error('Invalid request');
  const current=++generation;active?.cancel();active?.finish();const scope=createStudioLoadScope(timeoutMs);active=scope;
  // Clear old data synchronously, including when switching identities/filters.
  onState({status:'loading',userId,rows:[],nextCursor:null});
  try{
   const result=await scope.wait(()=>fetchPage({userId,unreadOnly,cursor,signal:scope.signal}));
   if(disposed||current!==generation)return;
   const checked=validateNotificationPage(result,unreadOnly,cursor);
   if(checked.error){onState({status:'error',userId,rows:[],nextCursor:null});return}
   onState({status:'ready',userId,rows:checked.data,nextCursor:notificationNextCursor(checked.data)});
  }catch{
   if(!disposed&&current===generation)onState({status:'error',userId,rows:[],nextCursor:null});
  }finally{scope.finish();if(active===scope)active=null}
 }
 function clear(){if(disposed)return;generation++;active?.cancel();active?.finish();active=null;onState({status:'idle',userId:null,rows:[],nextCursor:null})}
 function dispose(){if(disposed)return;disposed=true;generation++;active?.cancel();active?.finish();active=null}
 return {load,clear,dispose};
}
module.exports={createNotificationReader};
