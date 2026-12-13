'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const labels=require('../data/studio-submission-owned-profile.json'),translations=require('../data/translations.json');
test('profile-link guidance is available in every supported language and is cautious about unapproved profiles',()=>{
 assert.deepEqual(Object.keys(labels).sort(),Object.keys(translations).sort());
 for(const [language,copy] of Object.entries(labels)){assert.equal(copy.length,9,language);assert.ok(copy.every(x=>typeof x==='string'&&x.trim()),language)}
 assert.match(labels.vi[1],/có thể chưa được liên kết/);assert.match(labels.en[1],/may not be linked/);assert.match(labels.vi[1],/xét duyệt riêng/);assert.match(labels.en[1],/reviewed separately/);
});
