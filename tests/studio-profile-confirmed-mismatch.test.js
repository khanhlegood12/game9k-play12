'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('profile confirmed-read discrepancy warning covers supported languages',()=>{const messages=require('../data/studio-profile-confirmed-mismatch.json'),languages=require('../data/studio-profile-translations.json');assert.deepEqual(Object.keys(messages).sort(),Object.keys(languages).sort());for(const value of Object.values(messages))assert.ok(typeof value==='string'&&value.trim())});
