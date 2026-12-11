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
 try {
  const {data,error}=result || {};
  if(error || !Array.isArray(data) || data.length>8 || typeof unreadOnly!=='boolean')return unavailable();
  // Snapshot cursor fields once too: the same values are checked and compared.
  let previous=null;
  if(cursor!==null){
   if(!cursor || typeof cursor!=='object')return unavailable();
   const {createdAt,id}=cursor;
   if(!validTimestamp(createdAt) || typeof id!=='string' || !UUID.test(id))return unavailable();
   previous={created_at:createdAt,id};
  }
  const seen=new Set(),safeRows=[];
  for(const row of data){
   if(!row || typeof row!=='object')return unavailable();
   // Validate, compare and return exactly the same captured primitive values.
   const {id,title,body,created_at,read_at}=row;
   const safe={id,title,body,created_at,read_at};
   if(typeof id!=='string' || !UUID.test(id) || seen.has(id.toLowerCase()) ||
    typeof title!=='string' || !title.trim() || Array.from(title).length>160 ||
    typeof body!=='string' || Array.from(body).length>2000 || !validTimestamp(created_at) ||
    !(read_at===null || validTimestamp(read_at)) || (unreadOnly && read_at!==null))return unavailable();
   if(previous && compareKeys(previous,safe)<=0)return unavailable();
   previous=safe;seen.add(id.toLowerCase());safeRows.push(safe);
  }
  // Keep raw PostgreSQL timestamp strings; Date conversion loses microseconds.
  return {data:safeRows,error:null};
 }catch{return unavailable()}
}
function notificationNextCursor(rows){
 const checked=validateNotificationPage({data:rows});
 if(checked.error || checked.data.length!==8)return null;
 const last=checked.data[7];return {createdAt:last.created_at,id:last.id};
}
module.exports={validateNotificationPage,notificationNextCursor};
