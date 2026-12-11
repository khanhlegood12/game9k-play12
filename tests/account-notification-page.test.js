'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateNotificationPage,notificationNextCursor}=require('../lib/account-notification-page');
const row={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Hello',body:'Body',created_at:'2026-01-01T00:00:00.123456+00:00',read_at:null};
test('notification page keeps original microsecond timestamp in cursor',()=>{
 const rows=Array.from({length:8},(_,i)=>({...row,id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(99-i).padStart(12,'0')}`}));
 const checked=validateNotificationPage({data:rows,error:null},true);assert.equal(checked.error,null);assert.deepEqual(notificationNextCursor(checked.data),{createdAt:'2026-01-01T00:00:00.123456+00:00',id:rows[7].id});
 assert.equal(notificationNextCursor(rows.slice(0,7)),null);assert.equal(notificationNextCursor(Array(8).fill(null)),null);assert.equal(validateNotificationPage({data:[],error:null}).error,null);
});
test('malformed response is unavailable rather than a partial or empty inbox',()=>{
 for(const value of [null,{}, {data:null}, {data:[],error:{message:'sensitive'}}, {data:Array(9).fill(row)}, {data:[row,{...row,id:row.id.toUpperCase()}]}, ...[null,{}, {...row,id:'bad'}, {...row,title:' '}, {...row,title:'x'.repeat(161)}, {...row,body:3}, {...row,body:'x'.repeat(2001)}, {...row,created_at:'invalid'}, {...row,read_at:undefined}, {...row,read_at:'invalid'}].map(item=>({data:[item]}))]){
  assert.deepEqual(validateNotificationPage(value),{data:null,error:{message:'Unavailable'}});
 }
 assert.ok(validateNotificationPage({data:[{...row,read_at:'2026-01-02T00:00:00Z'}]},true).error);
 assert.ok(validateNotificationPage({data:[row]},null).error);
});

test('timestamp check rejects normalized impossible calendar dates without rounding',()=>{
 for(const timestamp of ['2026-02-29T00:00:00Z','2026-02-30T00:00:00Z','2026-04-31T00:00:00Z','2026-01-01T24:00:00Z','0000-01-01T00:00:00Z'])assert.ok(validateNotificationPage({data:[{...row,created_at:timestamp}]}).error,timestamp);
 for(const timestamp of ['2024-02-29T23:59:59.123456+00:00','2000-02-29T00:00:00Z'])assert.equal(validateNotificationPage({data:[{...row,created_at:timestamp}]}).error,null,timestamp);
});
test('page ordering matches PostgreSQL microseconds, time zones, UUID and exclusive cursor',()=>{
 const r=(id,time)=>({...row,id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(id).padStart(12,'0')}`,created_at:time});
 const a=r(3,'2026-01-01T00:00:00.123457Z'),b=r(2,'2026-01-01T01:00:00.123456+01:00'),c=r(1,'2026-01-01T00:00:00.123456Z');
 assert.equal(validateNotificationPage({data:[a,b,c]}).error,null);
 assert.ok(validateNotificationPage({data:[b,a]}).error);
 assert.ok(validateNotificationPage({data:[c,b]}).error);
 assert.equal(validateNotificationPage({data:[b,c]},false,{createdAt:a.created_at,id:a.id}).error,null);
 assert.ok(validateNotificationPage({data:[a]},false,{createdAt:a.created_at,id:a.id}).error);
 assert.ok(validateNotificationPage({data:[]},false,{createdAt:'bad',id:a.id}).error);
});
test('validated rows are detached and do not propagate unexpected response fields',()=>{
 const source={...row,recipient_id:'private',internal_event_id:'private'};
 const result=validateNotificationPage({data:[source]});assert.equal(result.error,null);
 assert.deepEqual(result.data,[row]);assert.notEqual(result.data[0],source);
 source.title='Changed';source.read_at='2026-01-02T00:00:00Z';assert.deepEqual(result.data,[row]);
});
test('snapshot uses only values actually validated, including cursor and next cursor',()=>{
 let titleReads=0;const changing={...row,get title(){return ++titleReads===1?'Valid':''}};
 const checked=validateNotificationPage({data:[changing]});assert.equal(checked.error,null);assert.equal(checked.data[0].title,'Valid');assert.equal(titleReads,1);
 let cursorReads=0;const cursor={get createdAt(){return ++cursorReads===1?'2026-01-02T00:00:00Z':'invalid'},id:row.id};
 assert.equal(validateNotificationPage({data:[row]},false,cursor).error,null);assert.equal(cursorReads,1);
 let idReads=0;const items=Array.from({length:8},(_,i)=>({...row,id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(99-i).padStart(12,'0')}`}));
 const id=items[7].id;Object.defineProperty(items[7],'id',{get(){return ++idReads===1?id:'invalid'}});
 assert.deepEqual(notificationNextCursor(items),{createdAt:row.created_at,id});assert.equal(idReads,1);
 assert.ok(validateNotificationPage({get data(){throw Error('private')}}).error);
 assert.ok(validateNotificationPage({data:[{...row,get title(){throw Error('private')}}]}).error);
});
