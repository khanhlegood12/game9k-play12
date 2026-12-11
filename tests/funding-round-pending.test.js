'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('round creation pending status covers all supported languages',()=>{
 const labels=require('../data/funding-round-pending.json'),languages=require('../data/funding-translations.json');
 assert.deepEqual(Object.keys(labels).sort(),Object.keys(languages).sort());for(const [lang,text] of Object.entries(labels))assert.ok(typeof text==='string'&&text.trim(),lang);
});
