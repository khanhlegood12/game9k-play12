'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('proposal navigation text covers supported languages',()=>{const copy=require('../data/funding-proposal-jump-translations.json'),langs=require('../data/funding-proposal-search-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const value of Object.values(copy))assert.ok(typeof value==='string'&&value.trim())});
