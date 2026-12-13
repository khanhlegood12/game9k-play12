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
 assert.doesNotThrow(()=>labels(text,original,text,original,'sports'));
 for(const lang of Object.keys(translations)){const changed=structuredClone(translations);changed[lang][13][group.index]+=' changed';assert.throws(()=>labels(text,original,text,JSON.stringify(changed),'sports'),/labels changed/,lang)}
 const unrelated=structuredClone(translations);unrelated.en[13][groups[0].index]='Different other category';assert.doesNotThrow(()=>labels(text,original,text,JSON.stringify(unrelated),'sports'));
 for(const bad of [null,{},[],{...translations,en:null},Object.fromEntries(Object.entries(translations).filter(([key])=>key!=='vi'))])assert.throws(()=>labels(text,original,text,JSON.stringify(bad),'sports'),/Invalid category translations/);
 const blank=structuredClone(translations);blank.en[13][group.index]='  ';assert.throws(()=>labels(text,original,text,JSON.stringify(blank),'sports'),/Invalid category translations/);
 assert.throws(()=>labels(text,original,text,'x'.repeat(2000001),'sports'),/Invalid category translations/);
});

test('selected category must not share a normalized label with another category in either snapshot',()=>{
 const {assertMatchingPublishedCategoryLabels:labels}=require('../lib/studio-published-category'),translations=require('../data/translations.json'),original=JSON.stringify(translations),selected=groups.find(g=>g.keys.includes('sports')),other=groups.find(g=>g.keys.includes('puzzle'));
 for(const lang of Object.keys(translations)){
  const collision=structuredClone(translations);collision[lang][13][other.index]='  '+translations[lang][13][selected.index]+'  ';
  assert.throws(()=>labels(text,original,text,JSON.stringify(collision),'sports'),/label ambiguous/,lang);assert.throws(()=>labels(text,JSON.stringify(collision),text,original,'sports'),/label ambiguous/,lang);
 }
 const compat=structuredClone(translations);compat.en[13][other.index]='ＳＰＯＲＴＳ';assert.throws(()=>labels(text,original,text,JSON.stringify(compat),'sports'),/label ambiguous/);
 // Categories newly introduced on main must be considered, not just parent indices.
 const extended=[...groups,{index:translations.en[13].length,slug:'fictional-new',keys:['fictional-new']}],extendedTranslations=structuredClone(translations);for(const lang of Object.keys(extendedTranslations))extendedTranslations[lang][13].push('Fictional unique '+lang);extendedTranslations.fr[13][extended.at(-1).index]=translations.fr[13][selected.index];
 assert.throws(()=>labels(text,original,JSON.stringify(extended),JSON.stringify(extendedTranslations),'sports'),/label ambiguous/);
 // A collision between two unrelated groups doesn't make the selected label ambiguous.
 const unrelated=structuredClone(translations);unrelated.en[13][groups[2].index]=unrelated.en[13][other.index];assert.doesNotThrow(()=>labels(text,original,text,JSON.stringify(unrelated),'sports'));
 const missing=structuredClone(translations);missing.en[13][other.index]='';assert.throws(()=>labels(text,original,text,JSON.stringify(missing),'sports'),/Invalid category translations/);
});
