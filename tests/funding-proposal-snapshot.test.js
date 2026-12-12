'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createFundingProposalSnapshot}=require('../lib/funding-proposal-snapshot');
const row={id:'a',studio_user_id:'u',submission_id:'game',studio_name:'Studio',game_title:'Game',version:'v1',description:'Desc',status:'pending'};
test('snapshot invalidates old rows and compares the contents before acting',()=>{
 const s=createFundingProposalSnapshot();assert.equal(s.ready(),false);assert.equal(s.matches(row,'pending'),false);
 s.install([row]);assert.equal(s.ready(),true);assert.equal(s.matches(row,'pending'),true);assert.equal(s.hasActiveVersion('u','game',' v1 '),true);assert.equal(s.hasActiveVersion('u','game','v2'),false);
 for(const field of ['id','submission_id','studio_user_id','studio_name','game_title','version','description','status'])assert.equal(s.matches({...row,[field]:'changed'},'pending'),false,field);
 row.description='changed';assert.equal(s.matches(row,'pending'),false);s.invalidate();assert.equal(s.ready(),false);assert.equal(s.matches(row,'pending'),false);s.install([]);assert.equal(s.ready(),true);assert.equal(s.matches(row,'pending'),false);
});
test('proposal handlers recheck synchronous state after confirmation and before unlock',()=>{
 const s=fs.readFileSync('app/components/funding-proposals.js','utf8');
 assert.match(s,/snapshot\.current\.invalidate\(\);dataRevision\.current=null;checkedRef\.current=false;.*setJump/);
 assert.match(s,/snapshot\.current\.install\(data\);dataRevision\.current=readRevision;setRows/);
 assert.match(s,/snapshot\.current\.hasActiveVersion\(user\.id,game,version\)/);
 assert.match(s,/if\(!window\.confirm\(question\)\)return;\s*if\(!live\.current\|\|!canAct\?\.\(\)\|\|dataRevision\.current!==getSessionRevision\?\.\(\)\|\|locked\.current\|\|scope\.current\|\|!snapshot\.current\.matches\(row,'pending'\)/);
 assert.match(s,/if\(checked&&checkedRef\.current&&checkedRevisionRef\.current===getSessionRevision\?\.\(\)&&uncertainRef\.current&&live\.current&&canAct\?\.\(\)&&!locked\.current&&snapshot\.current\.ready\(\)/);
});
