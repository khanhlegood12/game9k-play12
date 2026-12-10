'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('profile association labels cover all supported languages and are included in the owner query',()=>{
 const copy=require('../data/studio-submission-profile-translations.json');assert.deepEqual(Object.keys(copy).sort(),['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh']);for(const values of Object.values(copy))assert.equal(values.filter(v=>typeof v==='string'&&v.trim()).length,2);
 const source=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(source,/created_at,studio_profile_id/);assert.equal((source.match(/<SubmissionProfileLink item=\{i\} lang=\{lang\}/g)||[]).length,3);assert.match(source,/studio_profile_id === undefined/);
});
