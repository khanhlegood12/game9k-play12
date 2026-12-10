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
