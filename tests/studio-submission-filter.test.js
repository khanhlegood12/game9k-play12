'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('Studio submission filter copy covers every language',()=>{const t=require('../data/studio-submission-filter-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))assert.ok(x.length===4&&x.every(s=>typeof s==='string'&&s.trim()))});
