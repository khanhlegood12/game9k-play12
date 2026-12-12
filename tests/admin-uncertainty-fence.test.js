'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createAdminUncertaintyFence}=require('../lib/admin-uncertainty-fence');
test('only a newer successful observation acknowledges an uncertain write',()=>{
 const f=createAdminUncertaintyFence();f.mark('a',4);assert.equal(f.has('a'),true);assert.equal(f.checked('a'),false);
 f.observe(4,()=>true);assert.equal(f.checked('a'),false);f.observe(5,()=>false);assert.equal(f.checked('a'),false);f.observe(6,()=>true);assert.equal(f.checked('a'),true);
 f.beginRefresh();assert.equal(f.checked('a'),false);f.mark('b',7);f.observe(7,()=>true);assert.equal(f.checked('a'),true);assert.equal(f.checked('b'),false);
 f.mark('a',7);assert.equal(f.checked('a'),false);f.observe(8,id=>id==='a');assert.equal(f.checked('a'),true);assert.equal(f.checked('b'),false);f.remove('a');assert.equal(f.has('a'),false);f.reset();assert.equal(f.has('b'),false);
});
test('per-item sync acknowledgement does not change other entries and requires a newer generation',()=>{
 const f=createAdminUncertaintyFence();f.mark('a',3);f.mark('b',3);f.observeOne('a',3,true);assert.equal(f.checked('a'),false);f.observeOne('a',4,false);assert.equal(f.checked('a'),false);f.observeOne('a',4,true);assert.equal(f.checked('a'),true);assert.equal(f.checked('b'),false);f.beginRefresh();assert.equal(f.checked('a'),false);f.observeOne('missing',9,true);assert.equal(f.has('missing'),false);
});
test('an uncertain PR target stays bound to its original identity until removal',()=>{
 const f=createAdminUncertaintyFence(),old='https://github.com/khanhlegood2/giochi-playcombo/pull/42',replacement='https://github.com/khanhlegood2/giochi-playcombo/pull/43';
 assert.equal(f.matchesTarget('a',replacement),true);f.mark('a',1,old);assert.equal(f.target('a'),old);assert.equal(f.matchesTarget('a',old),true);assert.equal(f.matchesTarget('a',replacement),false);f.mark('a',2,replacement);assert.equal(f.target('a'),old);f.observeOne('a',3,true);assert.equal(f.checked('a'),true);f.remove('a');f.mark('a',4,replacement);assert.equal(f.target('a'),replacement);
});
test('the PR identity warning is localized for every supported language',()=>{const labels=require('../data/admin-pr-uncertain-target.json'),supported=require('../data/admin-uncertain-translations.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(supported).sort());for(const row of Object.values(labels))assert.ok(Array.isArray(row)&&row.length===2&&row.every(x=>typeof x==='string'&&x.trim()));});
test('PR sync and acknowledgement check original identity synchronously',()=>{
 const s=require('node:fs').readFileSync('app/components/studio-client.js','utf8'),body=s.split('async function managePR(item, action)')[1].split('async function reconcileSubmission')[0];
 assert.match(body,/action === 'sync' && !prManageFence\.current\.matchesTarget\(item\.id,item\.pr_url\)/);
 assert.match(body,/prManageFence\.current\.mark\(item\.id,loadGeneration\.current,item\.pr_url\)/);
 assert.match(s,/prManageFence\.current\.checked\(i\.id\)&&prManageFence\.current\.matchesTarget\(i\.id,i\.pr_url\)/);
 assert.match(s,/uncertainPrTarget\(id,null\)/);assert.match(s,/uncertainPrTarget\(i\.id,i\.pr_url\)/);
});
