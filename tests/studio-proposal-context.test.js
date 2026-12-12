'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createStudioProposalContext}=require('../lib/studio-proposal-context');
test('parent proposal context invalidates on refresh and compares selected game metadata',()=>{
 const c=createStudioProposalContext(),g={id:'game',titolo:'Game',studio_name:'Studio'};assert.equal(c.hasGames(),false);assert.equal(c.canReview(),false);assert.equal(c.matchesGame(g),false);
 c.installGames([g]);assert.equal(c.hasGames(),true);assert.equal(c.matchesGame(g),true);assert.equal(c.matchesGame({...g,titolo:'changed'}),false);assert.equal(c.matchesGame({...g,studio_name:'other'}),false);assert.equal(c.matchesGame({...g,id:'other'}),false);g.titolo='changed';assert.equal(c.matchesGame(g),false);
 c.setAdmin(true);assert.equal(c.canReview(),true);c.invalidate();assert.equal(c.canReview(),false);assert.equal(c.hasGames(),false);assert.equal(c.matchesGame(g),false);c.installGames([]);assert.equal(c.hasGames(),true);assert.equal(c.matchesGame(g),false);c.setAdmin('true');assert.equal(c.canReview(),false);
});
test('parent synchronously fences child actions using identity, read scope and context',()=>{
 const root=fs.readFileSync('app/components/studio-client.js','utf8'),child=fs.readFileSync('app/components/funding-proposals.js','utf8');
 assert.match(root,/sessionUserId\.current!==expected \|\| !actionFence\.current\?\.capture\(expected\) \|\| loadScope\.current/);
 assert.match(root,/proposalContext\.current\.installGames\(data\)/);assert.match(root,/proposalContext\.current\.setAdmin\(admin\)/);
 assert.match(root,/canAct=\{game=>proposalContextReady\(user\.id,false,game,proposalSessionGuard\)\}/);assert.match(root,/canAct=\{\(\)=>proposalContextReady\(user\.id,true,null,proposalSessionGuard\)\}/);
 assert.match(root,/setSessionEpoch\(epoch=>epoch\+1\)/);assert.match(root,/key=\{'studio:'\+user\.id\+':'\+sessionEpoch\}/);assert.match(root,/!guard\?\.\(\)/);
 assert.match(child,/!selectedGame\|\|!canAct\?\.\(selectedGame\)/);assert.match(child,/if\(!canAct\?\.\(selectedGame\)\|\|!live\.current/);assert.match(child,/!admin\|\|!canAct\?\.\(\)/);
});
