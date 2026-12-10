'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('studio profile surfaces are translated and game publication remains separate',()=>{
 const langs=['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh'];
 for(const file of ['studio-profile-translations','studio-profile-admin-translations','studio-profile-directory-translations','studio-profile-extra-translations']){const copy=require('../data/'+file+'.json');assert.deepEqual(Object.keys(copy).sort(),langs);for(const values of Object.values(copy))assert.ok(values.every(x=>typeof x==='string'&&x.length>0));}
 const sql=fs.readFileSync('supabase/migrations/20261212000000_studio_profiles.sql','utf8');assert.doesNotMatch(sql,/alter table public\.game9k_submissions/i);assert.doesNotMatch(sql,/update public\.game9k_submissions/i);
 const client=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(client,/StudioProfiles key=\{'profile:'\+user\.id\}/);assert.match(client,/StudioProfiles key=\{'admin-profile:'\+user\.id\}/);
});
