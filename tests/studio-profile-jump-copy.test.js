'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('profile navigation text covers all languages',()=>{const copy=require('../data/studio-profile-jump-translations.json'),langs=require('../data/studio-profile-admin-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const text of Object.values(copy))assert.ok(typeof text==='string'&&text.trim())});
