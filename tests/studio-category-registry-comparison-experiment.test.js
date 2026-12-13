'use strict';
// Read-only observations of fictional/checked-in data; no GitHub or Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const {compareCategoryRegistryExperiment:compare}=require('../lib/studio-category-registry-comparison-experiment');
const groups=require('../data/categories.json'),translations=require('../data/translations.json'),sha='a'.repeat(40),registry=['puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman'];
const input=()=>({catalogSha:sha,observedMainSha:sha,categoriesText:JSON.stringify(groups),translationsText:JSON.stringify(translations),registryKeys:[...registry]});
test('read-only comparison distinguishes a published alias from a new category',()=>{
 const x=input(),before=JSON.stringify(x),observed=compare(x);assert.equal(JSON.stringify(x),before);assert.equal(observed.catalogSha,sha);assert.equal(observed.catalogCategoryCount,groups.length);assert.equal(observed.registryKeyCount,16);assert.equal(observed.sharedKeyCount,16);assert.deepEqual(observed.catalogOnly,[{key:'jigsaw-puzzles',canonicalKey:'puzzle',alias:true}]);assert.deepEqual(observed.registryOnly,[]);assert.equal(Object.hasOwn(observed,'safeToImport'),false);
});
test('fictional additions, removals and label/identity conflicts stay observations only',()=>{
 const x=input(),g=structuredClone(groups),t=structuredClone(translations),index=t.en[13].length;g.push({index,slug:'fictional-genre',keys:['fictional-genre','fictional-alias']});for(const language of Object.keys(t))t[language][13].push('Fictional genre');x.categoriesText=JSON.stringify(g);x.translationsText=JSON.stringify(t);x.registryKeys.push('registry-only');
 assert.deepEqual(compare(x).catalogOnly,[{key:'fictional-alias',canonicalKey:'fictional-genre',alias:true},{key:'fictional-genre',canonicalKey:'fictional-genre',alias:false},{key:'jigsaw-puzzles',canonicalKey:'puzzle',alias:true}]);assert.deepEqual(compare(x).registryOnly,['registry-only']);
 for(const lang of Object.keys(t)){const bad=structuredClone(t);bad[lang][13][index]=t[lang][13][g[0].index];assert.throws(()=>compare({...x,translationsText:JSON.stringify(bad)}),/unavailable/,lang)}
 for(const bad of ['', 'x\u0000y','\ud800','x'.repeat(1001)]){const copy=structuredClone(t);copy.en[13][index]=bad;assert.throws(()=>compare({...x,translationsText:JSON.stringify(copy)}))}
 const ambiguous=structuredClone(g);ambiguous.at(-1).keys.push(g[0].slug);assert.throws(()=>compare({...x,categoriesText:JSON.stringify(ambiguous)}));
});
test('malformed, duplicate, unstable, sparse and accessor-provided registry inventories fail closed',()=>{
 const x=input();for(const patch of [{catalogSha:'bad'},{observedMainSha:'b'.repeat(40)},{registryKeys:null},{registryKeys:['bad key']},{registryKeys:['puzzle','puzzle']},{categoriesText:'{'},{translationsText:'{}'}])assert.throws(()=>compare({...x,...patch}));
 const sparse=['puzzle'];sparse.length=2;assert.throws(()=>compare({...x,registryKeys:sparse}),/unavailable/);const accessor=[];Object.defineProperty(accessor,'0',{get(){throw Error('unsafe getter')},enumerable:true});accessor.length=1;assert.throws(()=>compare({...x,registryKeys:accessor}),/unavailable/);
 assert.throws(()=>compare({...x,registryKeys:Array(100001).fill('puzzle')}),/unavailable/);assert.throws(()=>compare({...x,registryKeys:['x'.repeat(61)]}),/unavailable/);
});
test('comparison against the prepared registry never mutates disposable SQL state',async()=>{const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;`);for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
 const keys=(await db.query('select category_key from public.game9k_category_registry order by category_key')).rows.map(r=>r.category_key),before=JSON.stringify(keys),out=compare({...input(),registryKeys:keys});assert.deepEqual(out.catalogOnly,[{key:'jigsaw-puzzles',canonicalKey:'puzzle',alias:true}]);assert.deepEqual(out.registryOnly,[]);assert.equal(JSON.stringify((await db.query('select category_key from public.game9k_category_registry order by category_key')).rows.map(r=>r.category_key)),before);
 }finally{await db.close()}});

test('offline CLI reports differences without changing files or implying import approval',()=>{
 const {execFileSync,spawnSync}=require('node:child_process'),os=require('node:os'),path=require('node:path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'registry-comparison-'));
 try{const paths=['categories.json','translations.json','registry.json'].map(x=>path.join(dir,x)),contents=[JSON.stringify(groups),JSON.stringify(translations),JSON.stringify(registry)];paths.forEach((p,i)=>fs.writeFileSync(p,contents[i]));const script='scripts/compare-studio-category-registry-experiment.js';
  const result=JSON.parse(execFileSync(process.execPath,[script,...paths,sha,sha],{encoding:'utf8'}));assert.match(result.notice,/not evidence/);assert.deepEqual(result.catalogOnly,[{key:'jigsaw-puzzles',canonicalKey:'puzzle',alias:true}]);assert.deepEqual(result.registryOnly,[]);paths.forEach((p,i)=>assert.equal(fs.readFileSync(p,'utf8'),contents[i]));
  for(const args of [[...paths,sha,'b'.repeat(40)],[...paths,sha],['missing.json',...paths.slice(1),sha,sha]]){const run=spawnSync(process.execPath,[script,...args],{encoding:'utf8'});assert.equal(run.status,1);assert.equal(run.stdout,'');assert.match(run.stderr,/No changes were made/)}
  fs.writeFileSync(paths[2],Buffer.from([0xff]));const invalid=spawnSync(process.execPath,[script,...paths,sha,sha],{encoding:'utf8'});assert.equal(invalid.status,1);assert.equal(invalid.stdout,'');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('equal flat key sets cannot detect a key moved between category groups',()=>{
 const x=input(),before=compare(x),moved=structuredClone(groups),sports=moved.find(g=>g.keys.includes('soccer')),cards=moved.find(g=>g.keys.includes('solitaire'));
 sports.keys=sports.keys.map(k=>k==='soccer'?'solitaire':k);cards.keys=cards.keys.map(k=>k==='solitaire'?'soccer':k);
 const after=compare({...x,categoriesText:JSON.stringify(moved)});assert.deepEqual(after,before); // explicit counterexample, not readiness
});
