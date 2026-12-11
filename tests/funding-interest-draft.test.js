'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {hasInterestDraft:risk}=require('../lib/funding-interest-draft');
test('interest draft compares each visible or hidden round to its confirmed local snapshot',()=>{
 assert.equal(risk({}, {}, {}),false);assert.equal(risk({a:' '},{},{}),true);assert.equal(risk({a:'person@example.invalid'},{a:'note'},{a:{contact:'person@example.invalid',message:'note'}}),false);
 assert.equal(risk({a:'person@example.invalid'},{a:'new'},{a:{contact:'person@example.invalid',message:'note'}}),true);assert.equal(risk({a:'person@example.invalid',b:'other'},{a:'note'},{a:{contact:'person@example.invalid',message:'note'}}),true);assert.equal(risk({a:''},{a:''},{a:{contact:'person@example.invalid',message:'note'}}),false);
});

test('interest draft prompts and pending feedback cover all supported languages',()=>{
 const languages=require('../data/funding-translations.json');for(const name of ['funding-interest-navigation','funding-interest-signout','funding-interest-pending','funding-interest-confirmed']){const labels=require('../data/'+name+'.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(languages).sort());for(const [lang,text] of Object.entries(labels))assert.ok(typeof text==='string'&&text.trim(),name+' '+lang)}
});
