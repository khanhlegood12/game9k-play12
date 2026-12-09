'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('public family preview has explicit translated limitations and links',()=>{
 const texts=require('../data/family-public-preview-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(texts).sort(),Object.keys(langs).sort());for(const t of Object.values(texts))for(const key of ['nav','note','account','accountNote'])assert.ok(typeof t[key]==='string'&&t[key].trim());
 const page=fs.readFileSync('app/family/page.js','utf8'),demo=fs.readFileSync('app/family-demo/family-demo.js','utf8'),footer=fs.readFileSync('app/components/site-footer.js','utf8');assert.match(page,/<FamilyDemo publicPreview \/>/);assert.match(demo,/publicPreviewText\[lang\]\.note/);assert.match(fs.readFileSync('app/family/family-account-link.js','utf8'),/href="\/account\/"/);assert.match(footer,/href="\/family\/"/);assert.doesNotMatch(demo,/supabase|localStorage|sessionStorage|\bfetch\s*\(|<iframe/i);
});
