'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createNotificationNavigation}=require('../lib/account-notification-navigation');
function rows(start=0){return Array.from({length:8},(_,i)=>({id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(999-start-i).padStart(12,'0')}`,title:'Notice',body:'',created_at:'2026-01-01T00:00:00.123456+00:00',read_at:null}))}
test('navigation uses full validated pages and retains exact cursor for back',()=>{
 const nav=createNotificationNavigation(),first=nav.beginRead();assert.deepEqual(first,{unreadOnly:false,page:1,cursor:null});assert.equal(nav.advance(first,rows()),true);const second=nav.beginRead();assert.equal(second.page,2);assert.deepEqual(second.cursor,{createdAt:'2026-01-01T00:00:00.123456+00:00',id:rows()[7].id});assert.equal(nav.advance(second,rows(8).slice(0,7)),false);assert.equal(nav.back(),true);assert.deepEqual(nav.beginRead().cursor,null);assert.equal(nav.back(),false);
});
test('filter, refresh, navigation and clearing invalidate old tickets',()=>{
 const nav=createNotificationNavigation(),old=nav.beginRead(),fresh=nav.beginRead();assert.equal(nav.advance(old,rows()),false);nav.setFilter(true);assert.equal(nav.advance(fresh,rows()),false);const filtered=nav.beginRead();assert.equal(filtered.unreadOnly,true);assert.equal(nav.advance(filtered,rows().map(r=>({...r,read_at:'2026-01-01T00:00:00Z'}))),false);assert.equal(nav.advance(filtered,rows()),true);assert.equal(nav.advance(filtered,rows(8)),false);const stale=nav.beginRead();nav.clear();assert.equal(nav.advance(stale,rows(8)),false);assert.equal(nav.beginRead().unreadOnly,false);
});
test('invalid and repeated page cursors do not advance',()=>{
 const nav=createNotificationNavigation(),a=nav.beginRead();assert.equal(nav.advance(a,Array(8).fill(null)),false);assert.equal(nav.advance(a,rows()),true);const b=nav.beginRead();assert.equal(nav.advance(b,rows()),false);assert.equal(nav.beginRead().page,2);assert.throws(()=>nav.setFilter('true'));
});
