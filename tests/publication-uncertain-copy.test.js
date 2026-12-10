'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('publication timeout warning covers all supported languages',()=>{
 const text=require('../data/publication-uncertain-translations.json');assert.deepEqual(Object.keys(text).sort(),['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh']);for(const value of Object.values(text))assert.ok(typeof value==='string'&&value.length>20);
});
