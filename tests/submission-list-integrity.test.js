'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateSubmissions,validateSubmissionHistory,validatePublicationObservations}=require('../lib/submission-list-integrity');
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
