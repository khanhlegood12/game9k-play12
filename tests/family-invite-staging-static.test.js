'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('isolated invitation UI is unavailable without the staging and write gates',()=>{
 const page=fs.readFileSync('app/family-invite-staging/page.js','utf8'),ui=fs.readFileSync('app/family-invite-staging/staging-invitation.js','utf8');
 assert.match(page,/FAMILY_PROGRESS_STAGING_WRITES!==\s*'1'/);assert.match(page,/isFamilyStagingAvailable/);assert.match(page,/notFound\(\)/);assert.match(ui,/createProgressContext/);assert.match(ui,/createFamilyInvitationPreviewBrowserView/);assert.match(ui,/type="password"/);assert.doesNotMatch(ui,/localStorage|sessionStorage|console\./);
 const values=require('../data/family-staging-invitation.json'),reference=Object.keys(values.en).sort();assert.deepEqual(Object.keys(values).sort(),Object.keys(require('../data/translations.json')).sort());for(const [lang,copy] of Object.entries(values)){assert.deepEqual(Object.keys(copy).sort(),reference,lang);assert.ok(Object.values(copy).every(x=>typeof x==='string'&&x.trim()),lang)}
});
