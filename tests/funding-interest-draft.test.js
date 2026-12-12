'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');const {hasInterestDraft:risk,interestDraftIds}=require('../lib/funding-interest-draft');
test('interest draft compares each visible or hidden round to its confirmed local snapshot',()=>{
 assert.equal(risk({}, {}, {}),false);assert.equal(risk({a:' '},{},{}),true);assert.equal(risk({a:'person@example.invalid'},{a:'note'},{a:{contact:'person@example.invalid',message:'note'}}),false);
 assert.equal(risk({a:'person@example.invalid'},{a:'new'},{a:{contact:'person@example.invalid',message:'note'}}),true);assert.equal(risk({a:'person@example.invalid',b:'other'},{a:'note'},{a:{contact:'person@example.invalid',message:'note'}}),true);assert.equal(risk({a:''},{a:''},{a:{contact:'person@example.invalid',message:'note'}}),false);
});

test('interest draft prompts and pending feedback cover all supported languages',()=>{
 const languages=require('../data/funding-translations.json');for(const name of ['funding-interest-navigation','funding-interest-signout','funding-interest-pending','funding-interest-confirmed']){const labels=require('../data/'+name+'.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(languages).sort());for(const [lang,text] of Object.entries(labels))assert.ok(typeof text==='string'&&text.trim(),name+' '+lang)}
});

test('draft recovery enumerates only current values that differ from confirmed snapshots',()=>{assert.deepEqual(interestDraftIds({a:'saved',b:'changed',c:''},{a:'ok',b:'',c:'draft'},{a:{contact:'saved',message:'ok'},b:{contact:'old',message:''}}),['b','c']);assert.deepEqual(interestDraftIds({a:''},{a:''},{a:{contact:'old',message:'old'}}),[])});
test('draft recovery explains session-only, uncertain status in every supported language',()=>{const t=require('../data/funding-interest-recovery.json'),f=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(f).sort());for(const values of Object.values(t))assert.ok(values.length===2&&values.every(x=>typeof x==='string'&&x.trim()))});

test('discard copy is present for each supported language',()=>{const t=require('../data/funding-interest-discard.json'),f=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(f).sort());for(const values of Object.values(t))assert.ok(values.length===2&&values.every(x=>typeof x==='string'&&x.trim()))});

test('discard completion feedback covers supported languages',()=>{const t=require('../data/funding-interest-discarded.json'),f=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(f).sort());for(const value of Object.values(t))assert.ok(typeof value==='string'&&value.trim())});
