'use strict';
// Points only at an explicitly supplied local production-mode test server.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.STUDIO_DEMO_PRODUCTION_URL;
test('production server hides the demo even if opt-in is set',{skip:!endpoint,timeout:15000},async()=>{
 const base=new URL(endpoint);assert.equal(base.protocol,'http:');assert.equal(base.hostname,'127.0.0.1');assert.ok(base.port);assert.equal(base.pathname,'/');assert.equal(base.search,'');assert.equal(base.hash,'');
 const response=await fetch(new URL('/studio-submission-demo/',base),{redirect:'manual'}),body=await response.text();assert.equal(response.status,404);assert.doesNotMatch(body,/Fictional preview: form data stays in this tab/);
});
