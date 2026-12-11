'use strict';
// Experimental client-side defense in depth for the draft RPC. Server RLS is
// still the privacy boundary; data already returned cannot be made private.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
function validTimestamp(value){
 if(typeof value!=='string'||!TIMESTAMP.test(value)||!Number.isFinite(Date.parse(value)))return false;
 const year=Number(value.slice(0,4)),month=Number(value.slice(5,7)),day=Number(value.slice(8,10));
 const hour=Number(value.slice(11,13)),minute=Number(value.slice(14,16)),second=Number(value.slice(17,19));
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 return year>0&&month>=1&&month<=12&&day>=1&&day<=days[month-1]&&hour<=23&&minute<=59&&second<=59;
}
// PostgreSQL orders timestamptz at microsecond precision, then UUID bytes.
// Date.parse supplies whole milliseconds; preserve the remaining three digits.
function timestampMicros(value){
 const fraction=value.match(/\.(\d{1,6})/);
 return BigInt(Date.parse(value))*1000n+BigInt((fraction?.[1] || '').padEnd(6,'0').slice(3));
}
function compareKeys(a,b){
 const aTime=timestampMicros(a.created_at),bTime=timestampMicros(b.created_at);
 if(aTime!==bTime)return aTime>bTime?1:-1;
 const aId=a.id.toLowerCase(),bId=b.id.toLowerCase();
 return aId===bId?0:(aId>bId?1:-1);
}
function validateNotificationPage(result,unreadOnly=false,cursor=null){
 const unavailable=()=>({data:null,error:{message:'Unavailable'}});
 if(result?.error || !Array.isArray(result?.data) || result.data.length>8 || typeof unreadOnly!=='boolean')return unavailable();
 if(cursor!==null&&(!cursor || !validTimestamp(cursor.createdAt) || typeof cursor.id!=='string' || !UUID.test(cursor.id)))return unavailable();
 const seen=new Set();let previous=cursor && {created_at:cursor.createdAt,id:cursor.id};
 for(const row of result.data){
  if(!row || typeof row!=='object' || typeof row.id!=='string' || !UUID.test(row.id) || seen.has(row.id.toLowerCase()) ||
   typeof row.title!=='string' || !row.title.trim() || Array.from(row.title).length>160 ||
   typeof row.body!=='string' || Array.from(row.body).length>2000 || !validTimestamp(row.created_at) ||
   !(row.read_at===null || validTimestamp(row.read_at)) || (unreadOnly && row.read_at!==null))return unavailable();
  if(previous && compareKeys(previous,row)<=0)return unavailable();
  previous=row;seen.add(row.id.toLowerCase());
 }
 // Keep raw PostgreSQL timestamp strings; Date conversion loses microseconds.
 return {data:result.data,error:null};
}
function notificationNextCursor(rows){
 if(!Array.isArray(rows)||rows.length!==8||validateNotificationPage({data:rows}).error)return null;
 const last=rows[rows.length-1];return {createdAt:last.created_at,id:last.id};
}
module.exports={validateNotificationPage,notificationNextCursor};
