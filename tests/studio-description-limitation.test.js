'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('the current description limitation is explained in every supported language',()=>{
 const copy=require('../data/studio-description-limitation.json'),translations=require('../data/translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(translations).sort());for(const [lang,text] of Object.entries(copy))assert.ok(typeof text==='string'&&text.trim().length>15,lang);
 const source=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(source,/studioDescriptionLimitation\[lang\]/);assert.match(source,/studioDescriptionHintId/);
 // The current writer explicitly labels the single description Vietnamese.
 assert.match(fs.readFileSync('lib/github-app-pr.js','utf8'),/vi: submission\.desc\.trim\(\)/);
});
