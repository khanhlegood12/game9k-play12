'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const hints=require('../data/studio-url-hint.json'),langs=require('../data/account-translations.json');
test('URL guidance covers supported languages and specifies HTTPS',()=>{
 assert.deepEqual(Object.keys(hints).sort(),Object.keys(langs).sort());
 for(const hint of Object.values(hints))assert.match(hint,/https:\/\//);
});
test('URL fields keep their guidance when field error is also present',()=>{
 const src=fs.readFileSync('app/components/studio-client.js','utf8');
 assert.match(src,/id=\{studioUrlHintId\} className="form-guidance"/);
 assert.match(src,/type === 'url' \? studioUrlHintId : null, studioMessage\?\.invalidField===k \? studioValidationId : null/);
});
