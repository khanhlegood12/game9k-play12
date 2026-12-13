'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {categoryFromSnapshot:get,assertMatchingPublishedCategory:matching}=require('../lib/studio-published-category');
const groups=require('../data/categories.json'),text=JSON.stringify(groups);
test('pinned category snapshot validates keys, aliases and stable identity',()=>{
 for(const group of groups)for(const key of group.keys)assert.deepEqual(get(text,key),{index:group.index,slug:group.slug,keys:[...group.keys].sort()});
 assert.throws(()=>get(text,'fictional-new'),/not in published/);assert.doesNotThrow(()=>matching(text,text,'soccer'));
 const sports=groups.find(g=>g.keys.includes('soccer'));
 for(const patch of [{slug:'other-sport'},{index:999},{keys:['sports','soccer','other-alias']}]){
  const changed=groups.map(g=>g===sports?{...g,...patch}:g);assert.throws(()=>matching(text,JSON.stringify(changed),'soccer'),/category changed/);
 }
 const reordered=groups.map(g=>g===sports?{...g,keys:[...g.keys].reverse()}:g);assert.doesNotThrow(()=>matching(text,JSON.stringify(reordered),'soccer'));
 assert.throws(()=>matching(text,JSON.stringify(groups.filter(g=>g!==sports)),'soccer'),/not in published/);
});
test('unknown, ambiguous or malformed registry structures fail closed',()=>{
 for(const value of [null,'',{},[],[null],[{index:1,slug:'bad/path',keys:['puzzle']}],[{index:1,slug:'puzzle',keys:[]}],[{index:1,slug:'puzzle',keys:['bad key']}],[{index:1,slug:'puzzle',keys:['puzzle']},{index:1,slug:'other',keys:['other']}],[{index:1,slug:'puzzle',keys:['puzzle']},{index:2,slug:'other',keys:['puzzle']}],[{index:1,slug:'puzzle',keys:['puzzle']},{index:2,slug:'puzzle',keys:['other']}]])assert.throws(()=>get(JSON.stringify(value),'puzzle'),/Invalid category registry/);
 assert.throws(()=>get('x'.repeat(200001),'puzzle'),/Invalid/);assert.throws(()=>get('{','puzzle'),/Invalid/);
});
test('rejects cross-category route aliases and validates selected labels in all supported languages',()=>{
 const {assertMatchingPublishedCategoryLabels:labels}=require('../lib/studio-published-category'),translations=require('../data/translations.json'),original=JSON.stringify(translations),group=groups.find(g=>g.keys.includes('sports'));
 const collision=groups.map(g=>g===group?{...g,slug:groups[0].keys[0]}:g);assert.throws(()=>get(JSON.stringify(collision),'sports'),/Invalid category registry/);
 assert.doesNotThrow(()=>labels(text,original,original,'sports'));
 for(const lang of Object.keys(translations)){const changed=structuredClone(translations);changed[lang][13][group.index]+=' changed';assert.throws(()=>labels(text,original,JSON.stringify(changed),'sports'),/labels changed/,lang)}
 const unrelated=structuredClone(translations);unrelated.en[13][groups[0].index]='Different other category';assert.doesNotThrow(()=>labels(text,original,JSON.stringify(unrelated),'sports'));
 for(const bad of [null,{},[],{...translations,en:null},Object.fromEntries(Object.entries(translations).filter(([key])=>key!=='vi'))])assert.throws(()=>labels(text,original,JSON.stringify(bad),'sports'),/Invalid category translations/);
 const blank=structuredClone(translations);blank.en[13][group.index]='  ';assert.throws(()=>labels(text,original,JSON.stringify(blank),'sports'),/Invalid category translations/);
 assert.throws(()=>labels(text,original,'x'.repeat(2000001),'sports'),/Invalid category translations/);
});
