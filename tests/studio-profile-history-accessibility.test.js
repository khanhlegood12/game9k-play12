'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('admin profile history controls share the current profile description',()=>{
 const history=fs.readFileSync('app/components/studio-profile-history.js','utf8');
 const profiles=fs.readFileSync('app/components/studio-profiles.js','utf8');
 assert.match(profiles,/<StudioProfileHistory client=\{client\} id=\{row.id\} lang=\{lang\} descriptionId=\{`\$\{descriptionPrefix\}-profile-\$\{index\}`\}/);
 assert.match(history,/<summary aria-describedby=\{descriptionId\}>/);
 assert.equal((history.match(/aria-describedby=\{descriptionId\}/g)||[]).length,5);
});
