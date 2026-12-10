'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('observation errors and retries are translated and separated from submission errors',()=>{
 const labels=require('../data/publication-observation-error-translations.json'),languages=require('../data/list-loading-translations.json');assert.deepEqual(Object.keys(labels).sort(),Object.keys(languages).sort());for(const text of Object.values(labels))assert.ok(text.trim());
 const s=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(s,/stage === 'observations'\) setObservationError\(detail\)/);assert.match(s,/observations\.error\) setObservationError/);assert.match(s,/setPublication\(\{\}\); setObservationError\(null\); setReconciliations\(\{\}\)/);assert.match(s,/disabled=\{dataLoading \|\| !!studioLoadError \|\| itemActionsBusy\[i.id\] \|\| publication\[i.id\]\?\.state==='checking' \|\| publicationFences\.current\.has\(i.id\) \|\| reconcileFences\.current\.has\(i.id\)\}/);assert.match(s,/disabled=\{dataLoading \|\| !!studioLoadError \|\| itemActionsBusy\[i.id\] \|\| reconciliations\[i.id\]==='checking' \|\| reconcileFences\.current\.has\(i.id\)\}/);
});
