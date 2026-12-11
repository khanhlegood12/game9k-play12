'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('funding round navigation and sign-out warnings cover all supported locales',()=>{
 const languages=require('../data/funding-translations.json');for(const name of ['funding-round-navigation','funding-round-signout']){const labels=require('../data/'+name+'.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(languages).sort());for(const [lang,text] of Object.entries(labels))assert.ok(typeof text==='string'&&text.trim(),name+' '+lang)}
});
