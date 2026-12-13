'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {findStudioCategories:find}=require('../lib/studio-category-search');
const groups=require('../data/categories.json'),translations=require('../data/translations.json'),copy=require('../data/studio-category-search.json');
test('category search covers all supported translations without changing canonical values',()=>{
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(translations).sort());
 for(const [language,text] of Object.entries(copy)){
  assert.equal(text.length,3);assert.ok(text.every(s=>typeof s==='string'&&s.trim()));const labels=translations[language][13];
  assert.deepEqual(find(groups,labels,'').map(x=>x.keys[0]),groups.map(x=>x.keys[0]));
  for(const group of groups){assert.ok(find(groups,labels,labels[group.index]).includes(group),`${language}:${group.slug}`);assert.ok(find(groups,labels,group.keys[0]).includes(group))}
 }
});
test('search supports case, Vietnamese accents, aliases and non-Latin labels',()=>{
 const vi=translations.vi[13];assert.deepEqual(find(groups,vi,' THE THAO ').map(x=>x.keys[0]),['sports']);assert.deepEqual(find(groups,vi,'soccer').map(x=>x.keys[0]),['sports']);assert.deepEqual(find(groups,vi,'jigsaw-puzzles').map(x=>x.keys[0]),['puzzle']);
 const ja=translations.ja[13];assert.ok(find(groups,ja,ja[1]).some(x=>x.keys[0]==='puzzle'));assert.deepEqual(find(groups,vi,'no category has this name'),[]);
 assert.deepEqual(find(groups,vi,null),[]);assert.deepEqual(find(null,vi,''),[]);assert.deepEqual(find(groups,null,''),[]);
});

test('search preserves meaningful marks in Devanagari and Japanese',()=>{
 const hi=translations.hi[13],ja=translations.ja[13],ar=translations.ar[13];
 assert.ok(find(groups,hi,'खेल').some(x=>x.keys[0]==='sports'));assert.ok(!find(groups,hi,'खल').some(x=>x.keys[0]==='sports'));
 assert.ok(find(groups,ja,'バブル').some(x=>x.keys[0]==='shooter'));assert.ok(!find(groups,ja,'ハブル').some(x=>x.keys[0]==='shooter'));
 assert.ok(find(groups,ar,'الغاز').some(x=>x.keys[0]==='puzzle'));
});
