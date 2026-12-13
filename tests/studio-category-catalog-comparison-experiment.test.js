'use strict';
// Pure fictional input and checked-in catalog, no GitHub or database access.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {compareCategoryCatalogsExperiment:compare}=require('../lib/studio-category-catalog-comparison-experiment');
const groups=require('../data/categories.json'),translations=require('../data/translations.json');
const oldSha='a'.repeat(40),newSha='b'.repeat(40),snap=(sha,g=groups,t=translations)=>({sha,categoriesText:JSON.stringify(g),translationsText:JSON.stringify(t)});
test('unchanged snapshots produce no differences but are not proof of publication',()=>{
 const input={before:snap(oldSha),after:snap(newSha)},serialized=JSON.stringify(input);assert.deepEqual(compare(input),{beforeSha:oldSha,afterSha:newSha,added:[],removed:[],identityChanges:[],labelChanges:[]});assert.equal(JSON.stringify(input),serialized);
 const same=snap(oldSha);assert.deepEqual(compare({before:same,after:same}).identityChanges,[]);
});
test('detects aliases moving between groups despite unchanged flat key sets',()=>{
 const changed=structuredClone(groups),sports=changed.find(x=>x.keys.includes('soccer')),cards=changed.find(x=>x.keys.includes('solitaire'));sports.keys=sports.keys.map(x=>x==='soccer'?'solitaire':x);cards.keys=cards.keys.map(x=>x==='solitaire'?'soccer':x);
 const result=compare({before:snap(oldSha),after:snap(newSha,changed)});assert.deepEqual(result.added,[]);assert.deepEqual(result.removed,[]);assert.deepEqual(result.identityChanges.map(x=>x.key),['soccer','solitaire']);assert.ok(result.identityChanges.every(x=>x.changes.includes('canonicalKey')&&x.changes.includes('slug')&&x.changes.includes('index')));assert.deepEqual(result.labelChanges,[]);
});
test('reports new and removed keys, route and label changes without generating writes',()=>{
 const changed=structuredClone(groups),labels=structuredClone(translations),sport=changed.find(x=>x.keys.includes('sports'));sport.keys=sport.keys.filter(x=>x!=='soccer');sport.slug='fictional-sport';labels.vi[13][sport.index]='Fictional label';const index=labels.en[13].length;changed.push({index,slug:'new-words',keys:['new-words','new-word-alias']});for(const language of Object.keys(labels))labels[language][13].push('Fictional words');
 const out=compare({before:snap(oldSha),after:snap(newSha,changed,labels)});assert.deepEqual(out.added.map(x=>x.key),['new-word-alias','new-words']);assert.deepEqual(out.removed.map(x=>x.key),['soccer']);assert.deepEqual(out.identityChanges.map(x=>[x.key,x.changes]),[['sports',['slug']]]);assert.deepEqual(out.labelChanges,[{canonicalKey:'sports',language:'vi',before:translations.vi[13][sport.index],after:'Fictional label'}]);assert.equal(Object.hasOwn(out,'safeToPublish'),false);
});
test('detects moved indices separately from labels when labels travel with their groups',()=>{
 const changed=structuredClone(groups),labels=structuredClone(translations),a=changed[0],b=changed[1],one=a.index,two=b.index;a.index=two;b.index=one;for(const language of Object.keys(labels))[labels[language][13][one],labels[language][13][two]]=[labels[language][13][two],labels[language][13][one]];
 const out=compare({before:snap(oldSha),after:snap(newSha,changed,labels)});assert.deepEqual(out.identityChanges.map(x=>x.key),['jigsaw-puzzles','puzzle','shooter']);assert.ok(out.identityChanges.every(x=>x.changes.length===1&&x.changes[0]==='index'));assert.deepEqual(out.labelChanges,[]);
});
test('canonical-key reordering is visible and unmatched labels are not guessed',()=>{
 const changed=structuredClone(groups),group=changed.find(g=>g.keys.includes('jigsaw-puzzles'));group.keys.reverse();const out=compare({before:snap(oldSha),after:snap(newSha,changed)});assert.deepEqual(out.identityChanges.map(x=>[x.key,x.changes]),[['jigsaw-puzzles',['canonicalKey']],['puzzle',['canonicalKey']]]);assert.deepEqual(out.added,[]);assert.deepEqual(out.removed,[]);assert.deepEqual(out.labelChanges,[]);
});
test('preserves exact same-language label changes even when normalization matches',()=>{
 const changed=structuredClone(translations),index=groups[0].index,original=changed.en[13][index];changed.en[13][index]=original.toUpperCase();const out=compare({before:snap(oldSha),after:snap(newSha,groups,changed)});assert.deepEqual(out.labelChanges,[{canonicalKey:groups[0].keys[0],language:'en',before:original,after:original.toUpperCase()}]);
});
test('fails closed on malformed snapshots, ambiguities and contradictory equal SHA data',()=>{
 const base=snap(oldSha);for(const value of [undefined,null,{}, {...base,sha:'bad'}, {...base,categoriesText:'{'},{...base,translationsText:'{}'}])assert.throws(()=>compare({before:base,after:value}));
 const modified=structuredClone(translations);modified.fr[13][groups[1].index]=modified.fr[13][groups[0].index];assert.throws(()=>compare({before:base,after:snap(newSha,groups,modified)}));
 const changed=structuredClone(groups);changed[0].keys.push('fictional-alias');assert.throws(()=>compare({before:base,after:snap(oldSha,changed)}),/unavailable/);
 const renamed=structuredClone(translations);renamed.en[13][groups[0].index]='New valid name';assert.throws(()=>compare({before:base,after:snap(oldSha,groups,renamed)}),/unavailable/);
});

test('local CLI detects alias movement and never mutates inputs or authorizes changes',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync,spawnSync}=require('node:child_process'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'catalog-comparison-'));try{
  const changed=structuredClone(groups),sport=changed.find(x=>x.keys.includes('soccer')),cards=changed.find(x=>x.keys.includes('solitaire'));sport.keys=sport.keys.map(x=>x==='soccer'?'solitaire':x);cards.keys=cards.keys.map(x=>x==='solitaire'?'soccer':x);
  const paths=['old-categories.json','old-translations.json','new-categories.json','new-translations.json'].map(name=>path.join(dir,name)),content=[JSON.stringify(groups),JSON.stringify(translations),JSON.stringify(changed),JSON.stringify(translations)];paths.forEach((p,i)=>fs.writeFileSync(p,content[i]));
  const script='scripts/compare-studio-category-catalogs-experiment.js',args=[paths[0],paths[1],oldSha,paths[2],paths[3],newSha],result=JSON.parse(execFileSync(process.execPath,[script,...args],{encoding:'utf8'}));assert.match(result.notice,/not proof/);assert.deepEqual(result.identityChanges.map(x=>x.key),['soccer','solitaire']);paths.forEach((p,i)=>assert.equal(fs.readFileSync(p,'utf8'),content[i]));
  for(const faulty of [[...args.slice(0,5)], [paths[0],paths[1],oldSha,paths[2],paths[3],oldSha],['missing.json',...args.slice(1)]]){const r=spawnSync(process.execPath,[script,...faulty],{encoding:'utf8'});assert.equal(r.status,1);assert.equal(r.stdout,'');assert.match(r.stderr,/No changes were made/)}
  fs.writeFileSync(paths[0],Buffer.from([0xff]));const r=spawnSync(process.execPath,[script,...args],{encoding:'utf8'});assert.equal(r.status,1);assert.equal(r.stdout,'');
  fs.writeFileSync(paths[0],'\ufeff'+content[0]);const bom=spawnSync(process.execPath,[script,...args],{encoding:'utf8'});assert.equal(bom.status,1);assert.equal(bom.stdout,'');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
