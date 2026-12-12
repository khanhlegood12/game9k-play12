'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createInterestCheckFence}=require('../lib/funding-interest-check-fence');
test('newer checks synchronously revoke an earlier absence until another successful absence',()=>{
 const fence=createInterestCheckFence();
 assert.equal(fence.permitsUnlock('a'),false);
 fence.finish('a','absent');fence.finish('b','absent');assert.equal(fence.permitsUnlock('a'),true);
 fence.begin('a');assert.equal(fence.permitsUnlock('a'),false);assert.equal(fence.permitsUnlock('b'),true);
 for(const result of ['found','error',null,undefined]){fence.finish('a',result);assert.equal(fence.permitsUnlock('a'),false)}
 fence.finish('a','absent');assert.equal(fence.permitsUnlock('a'),true);fence.clear('a');assert.equal(fence.permitsUnlock('a'),false);assert.equal(fence.permitsUnlock('b'),true);
 fence.reset();assert.equal(fence.permitsUnlock('b'),false);
});
test('uncertain unlock consults the synchronous check and action fences',()=>{
 const s=fs.readFileSync('app/components/studio-client.js','utf8');
 assert.match(s,/interestCheckScopes\.current\.set\(id, scope\); interestCheckFence\.current\.begin\(id\)/);
 assert.match(s,/interestCheckFence\.current\.finish\(id,outcome\)/);
 assert.match(s,/interestCheckFence\.current\.finish\(id,'error'\)/);
 assert.match(s,/actionGate\.current\?\.isAvailable\(\).*interestCheckFence\.current\.permitsUnlock\(id\).*uncertainInterestIds\.current\.has\(id\)/);
 assert.match(s,/interestCheckScopes\.current\.clear\(\); interestCheckFence\.current\.reset\(\)/);
});
test('previously found notice is available for every supported language',()=>{
 const found=require('../data/funding-interest-previously-found.json'),supported=require('../data/funding-self-check-translations.json');
 assert.deepEqual(Object.keys(found).sort(),Object.keys(supported).sort());
 for(const [lang,text] of Object.entries(found))assert.ok(typeof text==='string'&&text.trim(),lang);
});
