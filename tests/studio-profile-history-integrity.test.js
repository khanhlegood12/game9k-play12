'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateProfileHistoryPage:validate}=require('../lib/studio-profile-history-integrity');
const row={id:1,action:'created',actor_id:null,reason:null,created_at:'2026-01-01T00:00:00Z'};
test('profile history validates the complete page before rendering',()=>{
 for(const data of [[],[row],[{...row,id:'9223372036854775807',action:'future_action',reason:'Reason',actor_id:'user'}]])assert.equal(validate({data,error:null}).error,null);
 for(const data of [null,[null],[{...row,id:null}],[row,row],[{...row,action:{}}],[{...row,action:''}],[{...row,actor_id:{}}],[{...row,reason:{}}],[{...row,created_at:{}}],Array.from({length:9},(_,i)=>({...row,id:i+1}))])assert.ok(validate({data,error:null}).error,JSON.stringify(data));
 assert.equal(validate({error:{message:'offline'},data:null}).error.message,'offline');
 // Date formatting deliberately hides unparseable strings without changing the rest of the event.
 assert.equal(validate({data:[{...row,created_at:'bad date'}],error:null}).error,null);
});
