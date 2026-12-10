'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('admin uncertain action summary covers all site languages',()=>{const t=require('../data/admin-uncertain-summary-translations.json'),langs=require('../data/admin-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const x of Object.values(t))assert.ok(x.length===4&&x.every(s=>typeof s==='string'&&s.trim()))});
