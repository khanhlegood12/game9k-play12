'use strict';
// Local files and synthetic trees only, no GitHub or Supabase access.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {deriveReservedRoutesDraft:derive}=require('../lib/studio-reserved-routes-draft');
const configs=['next.config.mjs','vercel.json','package.json','package-lock.json','scripts/prepare-next.js','scripts/catalog-maintenance.js'];
const blob=text=>{const b=Buffer.from(text);return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')};
function fixture(){
 const files=Object.fromEntries(configs.map(p=>[p,fs.readFileSync(p,'utf8')]));
 const tree={sha:'a'.repeat(40),truncated:false,tree:Object.entries(files).map(([path,text])=>({path,type:'blob',mode:'100644',sha:blob(text)}))};
 for(const p of ['app/[category]/page.js','app/studio/page.js','app/admin/review/page.js','app/api/x/route.js','app/(marketing)/about/page.js','app/@modal/family/page.js','public/assets/logo.svg'])tree.tree.push({path:p,type:'blob',mode:'100644',sha:'b'.repeat(40)});
 return {tree,files};
}
test('conservatively inventories application, route group, parallel slot and public roots',()=>{
 const value=derive(fixture());for(const p of ['studio','admin','api','about','family','assets'])assert.ok(value.includes(p),p);assert.equal(value.includes('[category]'),false);assert.deepEqual(value,[...value].sort());
});
test('the checked-in app route roots are covered by an artificial full local tree',()=>{
 const input=fixture(),seen=new Set(input.tree.tree.map(e=>e.path));
 function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const p=path.posix.join(dir,entry.name);if(entry.isDirectory()){walk(p);continue}if(!seen.has(p)){input.tree.tree.push({path:p,type:'blob',mode:'100644',sha:'c'.repeat(40)});seen.add(p)}}}
 walk('app');const got=derive(input);for(const p of ['about','account','admin','api','studio','studios','funding','family','family-demo','family-account-staging','family-consent-staging','family-recommendation-demo','studio-submission-demo','whitepaper'])assert.ok(got.includes(p),p);
});
test('unknown config, dynamic root, route interception or incomplete tree fail closed',()=>{
 const changes=[
  x=>{x.tree.truncated=true},x=>{x.tree.sha='bad'},x=>{x.files['next.config.mjs']+='\n// changed'},x=>{delete x.files['vercel.json']},x=>{x.tree.tree.find(e=>e.path==='package.json').sha='c'.repeat(40)},x=>{x.tree.tree=x.tree.tree.filter(e=>e.path!=='app/[category]/page.js')},x=>{x.tree.tree.push({...x.tree.tree[0]})},
  ...['middleware.ts','src/proxy.ts','pages/index.js','src/app/page.js','now.json','next.config.js','public/_redirects','app/[...slug]/page.js','app/(group)/[id]/page.js','app/(.)other/page.js','app/foo/../../secret','app/%66oo/page.js','public/%66oo/icon.svg'].map(p=>x=>x.tree.tree.push({path:p,type:'blob',mode:'100644',sha:'b'.repeat(40)})),
  x=>{x.tree.tree.push({path:'public/games',type:'blob',mode:'120000',sha:'b'.repeat(40)})},x=>{x.tree.tree.push({path:'app/unsafe',type:'blob',mode:'040000',sha:'b'.repeat(40)})},
 ];
 for(const change of changes){const value=fixture();change(value);assert.throws(()=>derive(value),/manual review/,change.toString())}
});
test('Unicode and case variants are reserved conservatively',()=>{
 const input=fixture();input.tree.tree.push({path:'app/Ｆａｍｉｌｙ/page.js',type:'blob',mode:'100644',sha:'b'.repeat(40)},{path:'public/Foo/logo.svg',type:'blob',mode:'100644',sha:'b'.repeat(40)});const got=derive(input);assert.ok(got.includes('family'));assert.ok(got.includes('foo'));
});
