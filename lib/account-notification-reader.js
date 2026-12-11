'use strict';
const {createStudioLoadScope}=require('./studio-load-scope');
const {validateNotificationPage,notificationNextCursor}=require('./account-notification-page');
// Prototype UI coordinator only. Caller must supply a session-scoped fetchPage;
// the backend must enforce RLS. Never enable this against an undeployed schema.
function createNotificationReader({fetchPage,onState,timeoutMs=20000}={}){
 if(typeof fetchPage!=='function'||typeof onState!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000)throw Error('Invalid reader');
 let generation=0,active=null,disposed=false;
 async function load(request={}){
  if(disposed)return;
  let userId,unreadOnly,cursor;
  // Invalid session or cursor data must not leave an older account visible or
  // allow its pending read to update the view. Never expose input error details.
  try{
   if(!request || typeof request!=='object')throw Error();
   ({userId,unreadOnly=false,cursor=null}=request);
   if(typeof userId!=='string'||!userId||typeof unreadOnly!=='boolean')throw Error();
   // Capture once, then detach from caller mutations while the read is in flight.
   if(cursor!==null){
    if(!cursor || typeof cursor!=='object')throw Error();
    const {createdAt,id}=cursor;
    if(typeof createdAt!=='string'||typeof id!=='string')throw Error();
    cursor=Object.freeze({createdAt,id});
    if(validateNotificationPage({data:[]},false,cursor).error)throw Error();
   }
  }catch{clear();throw Error('Invalid request')}
  const current=++generation;active?.cancel();active?.finish();const scope=createStudioLoadScope(timeoutMs);active=scope;
  try{
   // Caller callbacks are not transport failures: propagate their exceptions
   // but always finish the scope and do not fabricate another state event.
   onState({status:'loading',userId,rows:[],nextCursor:null});
   let state;
   try{
    const result=await scope.wait(()=>fetchPage({userId,unreadOnly,cursor,signal:scope.signal}));
    if(disposed||current!==generation)return;
    const checked=validateNotificationPage(result,unreadOnly,cursor);
    state=checked.error?{status:'error',userId,rows:[],nextCursor:null}:{status:'ready',userId,rows:checked.data,nextCursor:notificationNextCursor(checked.data)};
   }catch{
    if(disposed||current!==generation)return;
    state={status:'error',userId,rows:[],nextCursor:null};
   }
   onState(state);
  }finally{scope.finish();if(active===scope)active=null}
 }
 function clear(){if(disposed)return;generation++;active?.cancel();active?.finish();active=null;onState({status:'idle',userId:null,rows:[],nextCursor:null})}
 function dispose(){if(disposed)return;disposed=true;generation++;active?.cancel();active?.finish();active=null}
 return {load,clear,dispose};
}
module.exports={createNotificationReader};
