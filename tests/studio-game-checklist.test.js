'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const translations=require('../data/studio-game-checklist.json');
test('checklist translations contain non-blocking, honest guidance',()=>{
 assert.deepEqual(Object.keys(translations).sort(),Object.keys(require('../data/account-translations.json')).sort());
 for(const t of Object.values(translations)) {assert.ok(t.title && t.note);assert.equal(t.items.length,5);assert.ok(t.items.every(x=>typeof x==='string'&&x.trim()));}
 assert.match(translations.en.note,/does not automatically verify/);
 assert.match(translations.en.note,/does not upload/);
 assert.match(translations.en.items[3],/public repository/);
});
test('checklist is an optional details element in studio submission form area',()=>{
 const component=fs.readFileSync('app/components/studio-game-checklist.js','utf8'),client=fs.readFileSync('app/components/studio-client.js','utf8');
 assert.match(component,/<details/);assert.match(component,/<summary>/);assert.doesNotMatch(component,/<input|<button/);
 assert.match(client,/<StudioGameChecklist lang=\{lang\} \/><form onSubmit=\{submit\}/);
});
