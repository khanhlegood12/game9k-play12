'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('stale Studio submission warning covers every language',()=>{const copy=require('../data/studio-submission-stale-translations.json'),languages=require('../data/studio-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const text of Object.values(copy))assert.ok(typeof text==='string'&&text.trim())});
