'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateSubmissions,validateSubmissionHistory,validateSubmissionEvents,validatePublicationObservations}=require('../lib/submission-list-integrity');
const ok=data=>({data,error:null});
test('submission and history list checks reject missing and duplicate keys',()=>{
 for(const [validate,good,bad] of [[validateSubmissions,[{id:'a'},{id:'b'}],[{id:'a'},{id:'a'}]],[validateSubmissionHistory,[{id:1},{id:'2'}],[{id:1},{id:'1'}]]]){
  const input=ok(good),err={data:null,error:{message:'offline'}};assert.equal(validate(input),input);assert.equal(validate(err),err);assert.equal(validate(ok([])).data.length,0);
  for(const value of [null,{},ok([null]),ok([{}]),ok(bad)]){const result=validate(value);assert.equal(result.data,null);assert.ok(result.error)}
 }
});
test('publication observations cannot falsely confirm via duplicates or nonboolean values',()=>{
 const row={submission_id:'a',verified:true,checked_at:'2026-01-01T00:00:00Z'},valid=ok([row]);assert.equal(validatePublicationObservations(valid),valid);
 for(const list of [[row,{...row,verified:false}],[{...row,verified:'false'}],[{...row,checked_at:'broken'}],[{...row,submission_id:''}]]){const result=validatePublicationObservations(ok(list));assert.equal(result.data,null);assert.ok(result.error)}
});

test('submission display fields reject non-renderable values without rejecting unsafe URL strings',()=>{
 const row={id:'a',studio_name:'Studio',titolo:'Game',url:'javascript:alert(1)',img:'invalid',desc:'Text',categoria:'puzzle',status:'future-status',rejection_reason:null,studio_profile_id:null,pr_url:null};assert.equal(validateSubmissions(ok([row])).data[0],row);
 for(const key of ['studio_name','titolo','url','img','desc','categoria','status','rejection_reason','studio_profile_id','pr_url'])for(const bad of [{},[],42])assert.ok(validateSubmissions(ok([{...row,[key]:bad}])).error,key);
 for(const key of ['studio_name','titolo','url','img','desc','categoria','status'])assert.ok(validateSubmissions(ok([{...row,[key]:null}])).error,key);
});

test('submission history events require renderable fields and unique ids',()=>{
 const row={id:1,submission_id:'a',event_type:'status',status:'constructor',note:null,created_at:'not a date'},input=ok([row]);assert.equal(validateSubmissionEvents(input),input);assert.equal(validateSubmissionEvents(ok([])).data.length,0);
 for(const key of ['submission_id','event_type','status','created_at'])for(const bad of [null,{},42])assert.ok(validateSubmissionEvents(ok([{...row,[key]:bad}])).error,key);
 for(const key of ['submission_id','event_type','status'])assert.ok(validateSubmissionEvents(ok([{...row,[key]:''}])).error,key);
 for(const bad of [{},[],42,undefined])assert.ok(validateSubmissionEvents(ok([{...row,note:bad}])).error);assert.ok(validateSubmissionEvents(ok([row,{...row,id:'1'}])).error);
});

test('admin list requires a known PR field and status, without requiring owner PR access',()=>{
 const {validateAdminSubmissions,validateSubmissions}=require('../lib/submission-list-integrity');const row={id:'a',status:'pending',pr_url:null},input=ok([row]);assert.equal(validateAdminSubmissions(input),input);assert.equal(validateAdminSubmissions(ok([{...row,pr_url:'https://invalid.example/'}])).data.length,1);assert.equal(validateSubmissions(ok([{id:'a',status:'pending'}])).data.length,1);
 for(const item of [{id:'a',status:'pending'},{...row,pr_url:''},{...row,pr_url:{}},{...row,pr_url:false},{id:'a',pr_url:null},{...row,status:''}]){assert.equal(validateAdminSubmissions(ok([item])).data,null);assert.ok(validateAdminSubmissions(ok([item])).error)}
});
