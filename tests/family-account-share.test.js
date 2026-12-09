'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('account link copy explains its limits in all site languages',()=>{const t=require('../data/family-account-share-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))for(const k of ['title','description','copy','copied','unknown'])assert.ok(typeof x[k]==='string'&&x[k].trim())});
