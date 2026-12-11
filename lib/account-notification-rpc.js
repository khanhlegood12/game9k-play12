'use strict';
// Draft adapter only. The expected user ID detects identity changes, not
// authorization; authenticated Supabase RLS enforces recipient access.
const {validateNotificationPage}=require('./account-notification-page');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createNotificationRpcFetcher(client){
 if(!client || typeof client.rpc!=='function')throw Error('Invalid notification client');
 return function fetchPage(request){
  let userId,unreadOnly,cursor,signal;
  try{
   if(!request || typeof request!=='object')throw Error();
   ({userId,unreadOnly,cursor,signal}=request);
   if(typeof userId!=='string'||!UUID.test(userId)||typeof unreadOnly!=='boolean'||!signal||signal.aborted!==false||typeof signal.addEventListener!=='function'||typeof signal.removeEventListener!=='function')throw Error();
   if(cursor!==null){
    if(!cursor || typeof cursor!=='object')throw Error();
    // Read each field once; validate exactly the values sent to the SDK.
    const {createdAt,id}=cursor;cursor=Object.freeze({createdAt,id});
    if(validateNotificationPage({data:[]},false,cursor).error)throw Error();
   }
  }catch{throw Error('Invalid notification request')}
  const query=client.rpc('game9k_list_notifications',{
   p_expected_user_id:userId,
   p_unread_only:unreadOnly,
   p_before_created_at:cursor?.createdAt ?? null,
   p_before_id:cursor?.id ?? null,
   p_limit:8
  });
  if(!query||typeof query.abortSignal!=='function')throw Error('Invalid notification query');
  return query.abortSignal(signal);
 };
}
module.exports={createNotificationRpcFetcher};
