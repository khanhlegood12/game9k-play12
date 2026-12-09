'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('public family preview guidance is available in all languages',()=>{const t=require('../data/family-preview-steps-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const v of Object.values(t))for(const key of ['title','invite','suggest','progress','go'])assert.ok(typeof v[key]==='string'&&v[key].trim())});
