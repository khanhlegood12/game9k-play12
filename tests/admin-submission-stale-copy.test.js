'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('admin stale submission warning covers every language',()=>{const copy=require('../data/admin-submission-stale-translations.json'),languages=require('../data/admin-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const text of Object.values(copy))assert.ok(typeof text==='string'&&text.trim())});
