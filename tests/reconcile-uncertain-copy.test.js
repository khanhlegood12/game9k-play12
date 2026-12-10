'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('reconciliation uncertainty warning covers all supported languages',()=>{const copy=require('../data/reconcile-uncertain-translations.json');assert.deepEqual(Object.keys(copy).sort(),['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh']);for(const text of Object.values(copy))assert.ok(typeof text==='string'&&text.length>20)});
