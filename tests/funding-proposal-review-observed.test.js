'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('proposal review observation messages cover all supported languages',()=>{const copy=require('../data/funding-proposal-review-observed.json'),langs=require('../data/funding-proposal-search-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const value of Object.values(copy))assert.ok(Array.isArray(value)&&value.length===2&&value.every(s=>typeof s==='string'&&s.trim()))});
