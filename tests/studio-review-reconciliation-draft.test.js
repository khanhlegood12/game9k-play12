'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {classifyReviewObservationDraft:classify}=require('../lib/studio-review-reconciliation-draft');
const id='11111111-1111-4111-8111-111111111111',requestId='22222222-2222-4222-8222-222222222222',oldRevision='33333333-3333-4333-8333-333333333333',receipt='44444444-4444-4444-8444-444444444444',newer='55555555-5555-4555-8555-555555555555';
const fixture=()=>({decision:{submissionId:id,requestId,oldRevision,key:'word-games',newName:'  Word games  '},receipt,submission:{id,status:'pending',categoria:'word-games'},details:{submission_id:id,review_revision:receipt,category_reviewed:true,reviewed_category_name:'Word games'}});
test('receipt plus matching coherent pending observation is only a current observation',()=>{
 const input=fixture();assert.equal(classify(input),'current');input.decision.key='puzzle';input.decision.newName=null;input.submission.categoria='puzzle';input.details.reviewed_category_name=null;assert.equal(classify(input),'current');
});
test('a historical receipt can be superseded, claimed, or inconsistent',()=>{
 const input=fixture();input.details.review_revision=newer;assert.equal(classify(input),'superseded');input.details.review_revision=receipt;
 for(const status of ['pr_creating','pr_open','pr_closed','pr_merged','rejected']){input.submission.status=status;assert.equal(classify(input),'no-longer-pending')}
 input.submission.status='pending';input.submission.categoria='puzzle';assert.equal(classify(input),'inconsistent');input.submission.categoria='word-games';input.details.reviewed_category_name='Other';assert.equal(classify(input),'inconsistent');input.details.reviewed_category_name='Word games';input.details.category_reviewed=false;assert.equal(classify(input),'inconsistent');
});
test('missing, malformed or cross-submission observations do not unlock anything',()=>{
 const mutations=[x=>{x.receipt=null},x=>{x.receipt=oldRevision},x=>{x.details=null},x=>{x.submission.id=newer},x=>{x.details.submission_id=newer},x=>{x.submission.status='future-status'},x=>{x.details.review_revision='bad'},x=>{delete x.details.reviewed_category_name},x=>{x.decision.requestId='bad'},x=>{x.decision.newName='  '},x=>{x.decision.key='../other'},x=>{x.submission.categoria='invalid!'}];
 assert.equal(classify(),'unavailable');for(const mutate of mutations){const input=fixture();mutate(input);assert.equal(classify(input),'unavailable',mutate.toString())}
});
test('a matching observation cannot legitimize control characters or malformed Unicode in a new category name',()=>{
 for(const name of ['Word\u0080games','Word\u009fgames','\u0085Word','Word\ud800games']){const input=fixture();input.decision.newName=name;input.details.reviewed_category_name=name;assert.equal(classify(input),'unavailable',JSON.stringify(name))}
});
