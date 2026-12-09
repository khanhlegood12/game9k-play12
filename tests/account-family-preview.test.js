'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('account family preview copy covers every supported language',()=>{const t=require('../data/account-family-preview-translations.json'),langs=require('../data/account-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const v of Object.values(t))for(const k of ['title','description','link'])assert.ok(typeof v[k]==='string'&&v[k].trim())});
