'use strict';
const {validateNotificationPage,notificationNextCursor}=require('./account-notification-page');
// Prototype navigation only. Each read gets a fresh ticket; stale responses
// cannot advance the current cursor. This does not provide a DB snapshot.
function createNotificationNavigation(){
 let unreadOnly=false,cursors=[null],ticket=null;
 const copy=value=>value?{createdAt:value.createdAt,id:value.id}:null;
 function beginRead(){ticket=Object.freeze({unreadOnly,page:cursors.length,cursor:cursors.at(-1)?Object.freeze(copy(cursors.at(-1))):null});return ticket}
 function advance(read,rows){
  if(read!==ticket || !read || cursors.length>=1000)return false;
  const checked=validateNotificationPage({data:rows},unreadOnly,read.cursor);if(checked.error)return false;
  const next=notificationNextCursor(checked.data);if(!next)return false;
  // A repeated cursor would trap navigation on the same page.
  if(cursors.some(c=>c && c.id.toLowerCase()===next.id.toLowerCase() && c.createdAt===next.createdAt))return false;
  cursors.push(copy(next));ticket=null;return true;
 }
 function back(){if(cursors.length<=1)return false;cursors.pop();ticket=null;return true}
 function setFilter(value){if(typeof value!=='boolean')throw Error('Invalid filter');unreadOnly=value;cursors=[null];ticket=null}
 function clear(){unreadOnly=false;cursors=[null];ticket=null}
 return {beginRead,advance,back,setFilter,clear};
}
module.exports={createNotificationNavigation};
