'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('studio profile surfaces are translated and game publication remains separate',()=>{
 const langs=['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh'];
 for(const file of ['studio-profile-translations','studio-profile-admin-translations','studio-profile-directory-translations','studio-profile-extra-translations']){const copy=require('../data/'+file+'.json');assert.deepEqual(Object.keys(copy).sort(),langs);for(const values of Object.values(copy))assert.ok(values.every(x=>typeof x==='string'&&x.length>0));}
 const profileCopy=require('../data/studio-profile-translations.json'),adminCopy=require('../data/studio-profile-admin-translations.json');assert.match(profileCopy.en[1],/not an approved profile/);assert.match(profileCopy.vi[1],/không bắt buộc/);assert.match(adminCopy.en[20],/does not block game submissions/);assert.match(adminCopy.vi[20],/không chặn gửi game/);
 const directoryCopy=require('../data/studio-profile-directory-translations.json'),extra=require('../data/studio-profile-extra-translations.json');for(const lang of langs)assert.equal(directoryCopy[lang][1],extra[lang][0]);
 const empty=require('../data/studio-directory-empty-page.json');assert.deepEqual(Object.keys(empty).sort(),langs);for(const text of Object.values(empty))assert.ok(typeof text==='string'&&text.length>0);
 const feedback=require('../data/studio-profile-history-feedback.json');assert.deepEqual(Object.keys(feedback).sort(),langs);for(const item of Object.values(feedback))assert.ok(item.error&&item.emptyPage);
 const directory=fs.readFileSync('app/components/studio-directory.js','utf8');assert.match(directory,/page===0\?t\[2\]:emptyPage\[lang\]/);
 const sql=fs.readFileSync('supabase/migrations/20261212000000_studio_profiles.sql','utf8');assert.doesNotMatch(sql,/alter table public\.game9k_submissions/i);assert.doesNotMatch(sql,/update public\.game9k_submissions/i);
 const client=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(client,/StudioProfiles key=\{'profile:'\+user\.id\+':'\+sessionEpoch\}/);assert.match(client,/StudioProfiles key=\{'admin-profile:'\+user\.id\+':'\+sessionEpoch\}/);
});


test('profile refresh confirmation has text for every supported language',()=>{
 const copy=require('../data/studio-profile-refresh-confirm.json'),languages=require('../data/studio-profile-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const value of Object.values(copy))assert.ok(typeof value==='string'&&value.trim());
});

test('profile directory leave confirmation covers supported languages',()=>{
 const copy=require('../data/studio-profile-leave-confirm.json'),languages=require('../data/studio-profile-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const value of Object.values(copy))assert.ok(typeof value==='string'&&value.trim());
});

test('profile sign-out confirmation covers supported languages',()=>{
 const copy=require('../data/studio-profile-signout-confirm.json'),languages=require('../data/studio-profile-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const value of Object.values(copy))assert.ok(typeof value==='string'&&value.trim());
});
