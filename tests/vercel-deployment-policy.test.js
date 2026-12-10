'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('Vercel Git policy disables automatic branch deployments except main',()=>{
 const config=JSON.parse(fs.readFileSync('vercel.json','utf8'));
 assert.deepEqual(config.git.deploymentEnabled,{'**':false,main:true});
 assert.equal(config.ignoreCommand,undefined,'an ignored build may still count against deployment quota');
 assert.equal(config.buildCommand,undefined,'the policy must not override the normal Next.js build');
});
