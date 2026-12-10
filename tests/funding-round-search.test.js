'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('round search guidance covers every supported language',()=>{const t=require('../data/funding-round-search-translations.json'),langs=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))assert.ok(x.length===2&&x.every(s=>typeof s==='string'&&s.trim()))});
