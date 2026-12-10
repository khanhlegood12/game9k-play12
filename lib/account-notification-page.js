'use strict';
// Experimental client-side defense in depth for the draft RPC. Server RLS is
// still the privacy boundary; data already returned cannot be made private.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
function validTimestamp(value){return typeof value==='string'&&TIMESTAMP.test(value)&&Number.isFinite(Date.parse(value))}
function validateNotificationPage(result,unreadOnly=false){
 const unavailable=()=>({data:null,error:{message:'Unavailable'}});
 if(result?.error || !Array.isArray(result?.data) || result.data.length>8 || typeof unreadOnly!=='boolean')return unavailable();
 const seen=new Set();
 for(const row of result.data){
  if(!row || typeof row!=='object' || typeof row.id!=='string' || !UUID.test(row.id) || seen.has(row.id.toLowerCase()) ||
   typeof row.title!=='string' || !row.title.trim() || Array.from(row.title).length>160 ||
   typeof row.body!=='string' || Array.from(row.body).length>2000 || !validTimestamp(row.created_at) ||
   !(row.read_at===null || validTimestamp(row.read_at)) || (unreadOnly && row.read_at!==null))return unavailable();
  seen.add(row.id.toLowerCase());
 }
 // Keep raw PostgreSQL timestamp strings; Date conversion loses microseconds.
 return {data:result.data,error:null};
}
function notificationNextCursor(rows){
 if(!Array.isArray(rows)||rows.length!==8||validateNotificationPage({data:rows}).error)return null;
 const last=rows[rows.length-1];return {createdAt:last.created_at,id:last.id};
}
module.exports={validateNotificationPage,notificationNextCursor};
