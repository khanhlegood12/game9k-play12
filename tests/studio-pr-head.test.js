'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {reviewedHead,retainReviewedHeads}=require('../lib/studio-pr-head');
const url='https://github.com/khanhlegood2/giochi-playcombo/pull/42',sha='a'.repeat(40),item={id:'a',pr_url:url,status:'pr_open'},heads={a:{url,sha}};
test('reviewed SHA is bound to the exact open canonical PR',()=>{
 assert.equal(reviewedHead(heads,item),sha);for(const bad of [{...item,pr_url:url+'0'},{...item,pr_url:'https://evil.invalid/pull/42'},{...item,status:'pr_closed'},{...item,status:'pr_merged'}])assert.equal(reviewedHead(heads,bad),null);assert.equal(reviewedHead({a:{url,sha:'bad'}},item),null);assert.equal(reviewedHead({a:sha},item),null);
});
test('refresh discards disappeared, changed, duplicated or closed identities without resurrection',()=>{
 assert.deepEqual(retainReviewedHeads(heads,[item]),heads);for(const rows of [null,[],[{...item,pr_url:url+'0'}],[{...item,status:'pr_closed'}],[item,item]])assert.deepEqual(retainReviewedHeads(heads,rows),{});
 const changed=retainReviewedHeads(heads,[{...item,pr_url:url+'0'}]);assert.deepEqual(retainReviewedHeads(changed,[item]),{});
});
test('merge rechecks the synchronous reviewed head after confirmation and before dispatch',()=>{const s=require('node:fs').readFileSync('app/components/studio-client.js','utf8'),body=s.split('async function managePR(item, action)')[1].split('async function reconcileSubmission')[0];assert.match(s,/prHeadsRef\.current=next; setPrHeads\(next\)/);assert.equal((body.match(/reviewedHead\(prHeadsRef\.current,item\)!==sha/g)||[]).length,3);assert.match(s,/updatePrHeads\(\{\}\); setReconciliations/)});
