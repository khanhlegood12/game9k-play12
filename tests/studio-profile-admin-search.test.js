'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('Studio admin search guidance covers all supported languages',()=>{const t=require('../data/studio-profile-admin-search-translations.json'),langs=require('../data/studio-profile-admin-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))assert.ok(x.length===2&&x.every(s=>typeof s==='string'&&s.trim()))});
