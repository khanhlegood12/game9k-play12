'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validStudioProfiles:v}=require('../lib/studio-profile-list-integrity');
test('studio profiles reject malformed fields, repeated ids or repeated owners',()=>{
 const row={id:'a',user_id:'user-a',revision:'rev',name:'Studio',description:'',status:'pending',website:null,reason:null};
 assert.equal(v([]),true);assert.equal(v([row,{...row,id:'b',user_id:'user-b'}]),true);
 for(const value of [null,{},[null],[row,row],[row,{...row,id:'b'}],[row,{...row,user_id:'user-b'}]])assert.equal(v(value),false);
 for(const key of ['id','user_id','revision','name'])for(const value of ['', '  ',null,{},[]])assert.equal(v([{...row,[key]:value}]),false,key);
 for(const key of ['description','status','website','reason'])for(const value of [{},[]])assert.equal(v([{...row,[key]:value}]),false,key);
 for(const value of ['unknown','constructor',null,['pending']])assert.equal(v([{...row,status:value}]),false);
 assert.equal(v([{...row,website:'javascript:bad',reason:'reason'}]),true); // links are checked independently
});
