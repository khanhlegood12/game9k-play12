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
