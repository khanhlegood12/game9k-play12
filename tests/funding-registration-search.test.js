'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('local contact search guidance is available in every site language',()=>{const t=require('../data/funding-registration-search-translations.json'),langs=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))assert.ok(x.length===2&&x.every(s=>typeof s==='string'&&s.trim()))});
