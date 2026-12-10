'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('proposal submission observation copy covers every language and preserves count placeholder',()=>{const copy=require('../data/funding-proposal-submit-observed.json'),langs=require('../data/funding-proposal-search-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const value of Object.values(copy)){assert.ok(typeof value==='string'&&value.trim());assert.equal((value.match(/\{count\}/g)||[]).length,1)}});
