'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createFundingRoundSnapshot}=require('../lib/funding-round-snapshot');
test('round action snapshot blocks stale open status, missing rows and stale admin privilege',()=>{
 const s=createFundingRoundSnapshot();assert.equal(s.ids(),null);assert.equal(s.ready(),false);assert.equal(s.isOpen('a'),false);assert.equal(s.isAdmin(),false);
 const rows=[{id:'a',status:'open'},{id:'b',status:'draft'}];s.install(rows,true);assert.deepEqual(s.ids(),['a','b']);s.ids().pop();assert.deepEqual(s.ids(),['a','b']);assert.equal(s.ready(),true);assert.equal(s.isAdmin(),true);assert.equal(s.isOpen('a'),true);assert.equal(s.isOpen('b'),false);assert.equal(s.isOpen('missing'),false);
 rows[0].status='closed';assert.equal(s.isOpen('a'),true);s.invalidate();assert.equal(s.ids(),null);assert.equal(s.ready(),false);assert.equal(s.isOpen('a'),false);assert.equal(s.isAdmin(),false);
 s.install([{id:'a',status:'closed'}],false);assert.equal(s.ready(),true);assert.equal(s.isOpen('a'),false);assert.equal(s.isAdmin(),false);s.install([],true);assert.equal(s.isAdmin(),true);assert.equal(s.isOpen('a'),false);
});
test('round snapshot is invalidated at refresh and session boundaries and fences writes',()=>{
 const s=fs.readFileSync('app/components/studio-client.js','utf8');
 assert.match(s,/roundSnapshot\.current\.invalidate\(\); roundCheckedRef\.current=false/);
 assert.match(s,/if \(!error\) \{ roundSnapshot\.current\.install\(data,admin\)/);
 assert.match(s,/async function register\(id\) \{\s*const current=actionIsCurrent\(\); if \(!current \|\| !user \|\| !roundSnapshot\.current\.isOpen\(id\)/);
 assert.match(s,/async function addRound\(e\)[\s\S]*?!roundSnapshot\.current\.isAdmin\(\)/);
 assert.match(s,/window\.confirm\(question\) \|\| !current\(\) \|\| !roundSnapshot\.current\.isAdmin\(\) \|\| !roundSnapshot\.current\.isOpen\(item\.id\)/);
 assert.match(s,/roundChecked && roundCheckedRef\.current && roundUncertainRef\.current/);
});
