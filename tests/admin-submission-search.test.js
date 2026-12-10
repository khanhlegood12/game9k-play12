'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('admin submission search guidance covers supported languages',()=>{const t=require('../data/admin-submission-search-translations.json'),langs=require('../data/admin-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))assert.ok(x.length===3&&x.every(s=>typeof s==='string'&&s.trim()))});
