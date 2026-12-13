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
