'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateNotificationPage,notificationNextCursor}=require('../lib/account-notification-page');
const row={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Hello',body:'Body',created_at:'2026-01-01T00:00:00.123456+00:00',read_at:null};
test('notification page keeps original microsecond timestamp in cursor',()=>{
 const rows=Array.from({length:8},(_,i)=>({...row,id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`}));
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
