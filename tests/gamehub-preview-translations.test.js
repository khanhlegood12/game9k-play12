'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),translations=require('../lib/gamehub-preview-translations');
test('preview translation groups have complete matching keys and explicit safety notices',()=>{
 for(const group of ['profile','game','report']){const variants=translations[group];assert.deepEqual(Object.keys(variants).sort(),['ar','es','fr','hi','it','ja','ko','pt','ru','zh']);const keys=Object.keys(variants.es).sort();for(const [lang,words] of Object.entries(variants)){assert.deepEqual(Object.keys(words).sort(),keys,`${group} ${lang}`);for(const [key,value] of Object.entries(words))assert.ok(typeof value==='string'&&value.trim().length>0,`${group} ${lang} ${key}`)}}
 for(const key of ['banner','readonly','visibilityHelp','declared'])for(const lang of ['ar','es','fr','hi','it','ja','ko','pt','ru','zh'])assert.ok(translations.profile[lang][key]);for(const key of ['intro','help','done'])for(const lang of ['ar','es','fr','hi','it','ja','ko','pt','ru','zh'])assert.ok(translations.report[lang][key]);
});

test('translated keys stay in sync with the English preview copy',()=>{
 for(const [file,name,group] of [['profile-demo.js','labels','profile'],['game-preview.js','words','game'],['sample-report-demo.js','copy','report']]){
  const source=fs.readFileSync(`app/gamehub-profile-demo/${file}`,'utf8'),start=source.indexOf(`const ${name}=`),end=source.indexOf('\n};',start);
  assert.ok(start>=0&&end>start);const declaration=source.slice(start,end+3).replace(`const ${name}=`,`globalThis.result=`).replace(/\.\.\.translations\.[a-z]+,/, '');const context={};vm.runInNewContext(declaration,context,{timeout:1000});const expected=Object.keys(context.result.en).sort();
  for(const [lang,copy] of Object.entries(translations[group]))assert.deepEqual(Object.keys(copy).sort(),expected,`${group} ${lang}`);
 }
});
test('visitor simulation copy is present across all twelve supported languages',()=>{
 const visitor=require('../lib/gamehub-visitor-preview-copy'),langs=['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh'];assert.deepEqual(Object.keys(visitor).sort(),langs);const keys=Object.keys(visitor.en).sort();assert.ok(keys.includes('privateHelp')&&keys.includes('intro')&&keys.includes('author'));for(const [lang,copy] of Object.entries(visitor)){assert.deepEqual(Object.keys(copy).sort(),keys,lang);for(const value of Object.values(copy))assert.ok(typeof value==='string'&&value.trim().length>0)}
});
