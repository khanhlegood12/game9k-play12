'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('profile uncertain and acknowledgement text covers all supported languages',()=>{const langs=require('../data/studio-profile-translations.json');for(const t of [require('../data/studio-profile-uncertain-translations.json'),require('../data/studio-profile-observed-translations.json'),require('../data/admin-rejection-unlock-translations.json')]){assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const s of Object.values(t))assert.ok(typeof s==='string'&&s.trim())}});
