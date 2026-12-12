'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createFundingRoundCreateFence}=require('../lib/funding-round-create-fence');
const draft={studio_name:'Studio',game_title:'Game',version:'v1',description:'Draft',status:'open'};
test('confirmed round fences exact input until a later read sees a new matching ID',()=>{
 const f=createFundingRoundCreateFence();assert.equal(f.blocks(draft),false);f.add(draft,['old']);assert.equal(f.blocks(draft),true);assert.equal(f.blocks({...draft,version:'v2'}),false);assert.equal(f.warnings().length,1);
 const before=f.snapshot();f.observe(before,[{...draft,id:'old'}]);assert.equal(f.blocks(draft),true);f.observe(before,[{...draft,id:'new',description:'different'}]);assert.equal(f.blocks(draft),true);f.observe(before,[{...draft,id:'new',status:'closed'}]);assert.equal(f.blocks(draft),false);
});
test('older reads cannot clear a fence installed after they began or its replacement',()=>{
 const f=createFundingRoundCreateFence(),old=f.snapshot();f.add(draft,[]);f.observe(old,[{...draft,id:'new'}]);assert.equal(f.blocks(draft),true);const next=f.snapshot();f.add(draft,['replacement']);f.observe(next,[{...draft,id:'new'}]);assert.equal(f.blocks(draft),true);f.reset();assert.deepEqual(f.warnings(),[]);
});
test('creation refresh warning covers all supported languages',()=>{
 const messages=require('../data/funding-round-create-refresh.json'),supported=require('../data/funding-round-pending.json');
 assert.deepEqual(Object.keys(messages).sort(),Object.keys(supported).sort());
 for(const [lang,text] of Object.entries(messages))assert.ok(typeof text==='string'&&text.trim(),lang);
});
