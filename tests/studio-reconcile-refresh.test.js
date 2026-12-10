'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{hasMatchingSubmission,retainUnconfirmed,recordUnconfirmed}=require('../lib/studio-reconcile-refresh');
test('unconfirmed status survives failures, mismatches, missing and duplicate items',()=>{
 const a={id:'a',status:'pr_merged'},b={id:'b',status:'pr_closed'},warnings=[a,b];
 for(const rows of [null,undefined,[],[{id:'a',status:'pr_open'}],[a,a]])assert.deepEqual(retainUnconfirmed(warnings,rows),warnings);
 assert.equal(hasMatchingSubmission([a,a],'a','pr_merged'),false);assert.deepEqual(retainUnconfirmed(warnings,[a]),[b]);assert.deepEqual(retainUnconfirmed(warnings,[a,b]),[]);
 assert.deepEqual(recordUnconfirmed(warnings,'a','pr_closed'),[b,{id:'a',status:'pr_closed'}]);assert.deepEqual(recordUnconfirmed(warnings,'a','pr_closed','Game A'),[b,{id:'a',status:'pr_closed',title:'Game A'}]);assert.deepEqual(warnings,[a,b]);
});

test('expected-status labels exist in every supported language',()=>{
 const labels=require('../data/reconcile-expected-translations.json'),langs=require('../data/reconcile-refresh-translations.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(langs).sort());for(const label of Object.values(labels))assert.ok(typeof label==='string'&&label.trim());
});
