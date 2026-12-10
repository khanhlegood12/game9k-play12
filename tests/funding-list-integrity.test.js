'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {validateFundingList:v}=require('../lib/funding-list-integrity');
test('funding lists reject detectable duplicate or malformed IDs without passing partial rows',()=>{
 const good={data:[{id:'a'},{id:'b'}],error:null},empty={data:[],error:null},err={data:null,error:{message:'read error'}};
 assert.equal(v(good),good);assert.equal(v(empty),empty);assert.equal(v(err),err);
 for(const input of [null,{}, {data:null}, {data:[null]},{data:[{}]},{data:[{id:''}]},{data:[{id:2}]},{data:[{id:'a'},{id:'a'}]}]){const r=v(input);assert.equal(r.data,null);assert.ok(r.error)}
});

test('admin registrations reject malformed fields without leaking contact data',()=>{
 const {validateFundingRegistrations:v}=require('../lib/funding-list-integrity');const row={id:'a',round_id:'b',contact:'private@example.invalid',message:'note',created_at:'invalid-date'},input={data:[row],error:null};assert.equal(v(input),input);assert.deepEqual(v({data:[],error:null}).data,[]);
 for(const key of ['round_id','contact','message','created_at'])for(const value of [null,{},[],1,undefined]){const result=v({data:[row,{...row,id:'b',[key]:value}]});assert.equal(result.data,null);assert.ok(result.error);assert.doesNotMatch(JSON.stringify(result),/private@example/)}
 assert.ok(v({data:[{...row,round_id:''}]}).error);assert.ok(v({data:[row,row]}).error);const err={data:null,error:{message:'offline'}};assert.equal(v(err),err);
});

test('rounds validate display fields and only recognised statuses',()=>{
 const {validateFundingRounds:v}=require('../lib/funding-list-integrity'),row={id:'a',studio_name:'Studio',game_title:'Game',version:'v1',description:'text',status:'open'};for(const status of ['draft','open','closed']){const input={data:[{...row,status}]};assert.equal(v(input),input)}assert.deepEqual(v({data:[]}).data,[]);
 for(const key of ['studio_name','game_title','version','description'])for(const value of [undefined,null,[],{},1])assert.ok(v({data:[row,{...row,id:'b',[key]:value}]}).error,key);
 for(const status of [undefined,null,{},'future','constructor'])assert.ok(v({data:[{...row,status}]}).error);assert.ok(v({data:[row,row]}).error);const err={data:null,error:{message:'offline'}};assert.equal(v(err),err);
});

test('proposal validation rejects non-renderable fields and unknown state before duplicate or review checks',()=>{
 const {validateFundingProposals:v}=require('../lib/funding-list-integrity'),row={id:'a',submission_id:'g',studio_user_id:'u',studio_name:'Studio',game_title:'Game',version:'v1',description:'Sample',status:'pending',rejection_reason:null,created_at:'bad-date',reviewed_at:null};for(const status of ['pending','approved','rejected']){const input={data:[{...row,status}]};assert.equal(v(input),input)}assert.deepEqual(v({data:[]}).data,[]);
 for(const key of ['submission_id','studio_user_id','studio_name','game_title','version','description','created_at'])for(const val of [undefined,null,{},[],2])assert.ok(v({data:[row,{...row,id:'b',[key]:val}]}).error,key);for(const key of ['submission_id','studio_user_id'])assert.ok(v({data:[{...row,[key]:''}]}).error);for(const key of ['rejection_reason','reviewed_at'])for(const val of [{},[],2])assert.ok(v({data:[{...row,[key]:val}]}).error);for(const status of ['constructor','future',null,{}])assert.ok(v({data:[{...row,status}]}).error);assert.ok(v({data:[row,row]}).error);const err={data:null,error:{message:'offline'}};assert.equal(v(err),err);
});

test('owner proposal batches reject wrong-owner rows without exposing their contents',()=>{
 const {validateFundingProposals:v}=require('../lib/funding-list-integrity'),row={id:'a',submission_id:'g',studio_user_id:'owner',studio_name:'Studio',game_title:'Game',version:'v1',description:'private text',status:'pending',created_at:'2026-01-01'};
 const good={data:[row],error:null};assert.equal(v(good,'owner'),good);assert.equal(v(good),good);assert.deepEqual(v({data:[]},'owner').data,[]);
 for(const owner of ['',null,123,'other']){const result=v(good,owner);assert.equal(result.data,null);assert.ok(result.error);assert.doesNotMatch(JSON.stringify(result),/private text/)}
 const mixed={data:[row,{...row,id:'b',studio_user_id:'other'}]};assert.ok(v(mixed,'owner').error);assert.equal(v(mixed),mixed);
});
