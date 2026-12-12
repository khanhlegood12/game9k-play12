'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createStudioAdminSnapshot}=require('../lib/studio-admin-snapshot');
test('only the latest installed admin identity/status/link snapshot matches displayed actions',()=>{
 const s=createStudioAdminSnapshot(),a={id:'a',status:'pending',pr_url:null};assert.equal(s.matches(a),false);
 s.install([a]);assert.equal(s.matches(a),true);a.status='pr_open';assert.equal(s.matches(a),false);
 s.install([{id:'a',status:'pr_open',pr_url:'https://example.invalid/pr/1'}]);assert.equal(s.matches(a),false);
 assert.equal(s.matches({id:'a',status:'pr_open',pr_url:'https://example.invalid/pr/1'}),true);s.invalidate();assert.equal(s.matches(a),false);
});
test('admin actions consult snapshot invalidated by refresh and installed only from validated reads',()=>{
 const s=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(s,/if \(mode === 'admin'\) adminSnapshot.current.invalidate\(\)/);assert.match(s,/loadedSubmissions=data; adminSnapshot.current.install\(data\)/);for(const name of ['reject','createPR','managePR']){const start=s.indexOf(`async function ${name}(`),end=s.indexOf('\n  async function',start+5);assert.ok(start>=0&&end>start);assert.match(s.slice(start,end),/adminSnapshot.current.matches\(/)}
});
