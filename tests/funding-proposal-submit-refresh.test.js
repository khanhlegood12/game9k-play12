'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('proposal submit refresh warning covers all supported languages',()=>{const copy=require('../data/funding-proposal-submit-refresh.json'),langs=require('../data/funding-proposal-search-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const text of Object.values(copy))assert.ok(typeof text==='string'&&text.trim())});
