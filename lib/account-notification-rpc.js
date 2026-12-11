'use strict';
// Draft adapter only. The userId is a local stale-response fence, NOT an
// authorization input; authenticated Supabase RLS enforces recipient access.
function createNotificationRpcFetcher(client){
 if(!client || typeof client.rpc!=='function')throw Error('Invalid notification client');
 return function fetchPage({unreadOnly,cursor,signal}){
  if(typeof unreadOnly!=='boolean'||!signal||typeof signal.aborted!=='boolean'||(cursor!==null&&(!cursor||typeof cursor.createdAt!=='string'||typeof cursor.id!=='string')))throw Error('Invalid notification request');
  const query=client.rpc('game9k_list_notifications',{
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
