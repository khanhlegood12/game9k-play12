'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const supported=require('../data/funding-close-translations.json'),confirmed=require('../data/funding-close-confirmed-refresh.json');
test('confirmed-close refresh warning covers every supported language',()=>{
 assert.deepEqual(Object.keys(confirmed).sort(),Object.keys(supported).sort());
 for(const [lang,text] of Object.entries(confirmed))assert.ok(typeof text==='string'&&text.trim(),lang);
});
