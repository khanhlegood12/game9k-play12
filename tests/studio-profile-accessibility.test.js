'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('profile review controls reference per-card and per-warning descriptions',()=>{
 const source=fs.readFileSync('app/components/studio-profiles.js','utf8');
 assert.match(source,/descriptionPrefix=useId\(\)/);
 assert.match(source,/id=\{`\$\{descriptionPrefix\}-profile-\$\{index\}`\}/);
 assert.match(source,/<textarea aria-describedby=\{`\$\{descriptionPrefix\}-profile-\$\{index\}`\}/);
 for(const action of ['approve','reject','suspend','restore']) assert.ok(source.includes(`aria-describedby={\`\${descriptionPrefix}-profile-\${index}\`} onClick={()=>decide(row,'${action}')}`));
 assert.match(source,/<bdi id=\{descriptionId\}>\{w.name\} · \{w.id\}/);
 assert.equal((source.match(/aria-describedby=\{descriptionId\}/g)||[]).length,2);
});
