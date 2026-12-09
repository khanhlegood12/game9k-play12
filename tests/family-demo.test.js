const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/family-demo-translations.json');
const languages = require('../data/translations.json');

test('family demo copy covers every language without empty strings', () => {
 assert.deepEqual(Object.keys(translations).sort(),Object.keys(languages).sort());
 for(const [language,text] of Object.entries(translations)) {
  assert.ok(text.length === 114 && text.every(value => typeof value === 'string' && value.trim()),language);
  assert.equal(text[44],text[49],`${language}: consistent mutual sharing scope`);
 }
});
test('family demo is development-only, opt-in, and never uses account or network data', () => {
 const route=fs.readFileSync('app/family-demo/page.js','utf8');
 const demo=fs.readFileSync('app/family-demo/family-demo.js','utf8');
 assert.match(route,/NODE_ENV !== 'development'/);
 assert.match(route,/VERCEL_ENV === 'production'/);
 assert.match(route,/FAMILY_PROGRESS_DEMO !== '1'/);
 assert.match(route,/notFound\(\)/);
 assert.doesNotMatch(demo,/supabase|localStorage|sessionStorage|\bfetch\s*\(|window\.location|<iframe/i);
 assert.match(demo,/role="note"/);
 assert.match(demo,/aria-pressed=\{role === 'player'\}/);
 assert.match(demo,/aria-pressed=\{role === 'parent'\}/);
 assert.match(demo,/item\.style === 'direct' \? t\[85\] : t\[86\]/);
 assert.match(demo,/style === 'direct' \? t\[85\] : t\[86\]/);
 assert.match(demo,/family-demo-suggestion-preview/);
 assert.match(demo,/expectedRevision:removePrompt.revision/);
 assert.match(demo,/expectedRevision:invitationRevision/);
 assert.match(demo,/expectedRevision:nameEdit.revision/);
 assert.match(demo,/useReducer\(familyDemoReducer, publicPreview \?/);
 assert.match(demo,/nicknames\[invitation.creator\]/);
 assert.match(demo,/removePromptHeading.current\?\.focus\(\)/);
 assert.match(demo,/aria-live="polite"/);
 assert.match(demo,/activitySharing \? <>{played.length \?/);
 assert.match(demo,/played.map\(name =>/);
 assert.match(demo,/type:'play',role,game:gameToPlay,expectedRevision:consentRevision/);
 assert.match(demo,/role === 'player' &&/);
 assert.match(demo,/expectedRevision:sharingPrompt.revision/);
 assert.match(demo,/expectedRevision:unlinkPrompt.revision/);
 assert.match(demo,/unlinkPromptHeading.current\?\.focus\(\)/);
 assert.match(demo,/unlinkPrompt.role !== role/);
 assert.match(demo,/sharingPromptHeading.current\?\.focus\(\)/);
 assert.match(demo,/setSharingPrompt\(null\)/);
 assert.match(demo,/getSampleMilestoneProgress\(count\)/);
 assert.match(demo,/activitySharing && <section className="family-demo-card family-demo-shared-score"/);
 assert.match(demo,/family-demo-shared-total/);
 assert.match(demo,/basePoints === 3 \? t\[90\] : t\[106\]/);
 assert.match(demo,/aria-valuetext=/);
 assert.match(demo,/played.length > 0 && milestone.achieved/);
 assert.match(demo,/disabled=\{hasPlayed\}/);
});


test('demo dismissal, blocking, duplicates and restoration remain local and predictable', () => {
 const {initialFamilyDemoState, familyDemoReducer: reduce} = require('../lib/family-demo-state');
 let state=initialFamilyDemoState;
 state=reduce(state,{type:'dismiss',role:'player',game:'Falling Fruits',expectedRevision:state.suggestionRevision});
 assert.deepEqual(state.suggestions,[]); assert.deepEqual(state.dismissed,['Falling Fruits']);
 state=reduce(state,{type:'suggest',role:'parent',game:'Falling Fruits',style:'direct',expectedRevision:state.suggestionRevision});
 assert.equal(state.parentMessage,38); assert.deepEqual(state.suggestions,[]);
 state=reduce(state,{type:'restore',role:'player',game:'Falling Fruits',expectedRevision:state.suggestionRevision});
 assert.equal(state.playerMessage,37); assert.deepEqual(state.dismissed,[]); assert.deepEqual(state.suggestions,[]);
 state=reduce(state,{type:'suggest',role:'parent',game:'Falling Fruits',style:'direct',expectedRevision:state.suggestionRevision});
 state=reduce(state,{type:'suggest',role:'parent',game:'Falling Fruits',style:'gentle',expectedRevision:state.suggestionRevision});
 assert.equal(state.parentMessage,39); assert.deepEqual(state.suggestions,[{game:'Falling Fruits',style:'direct'}]);
 state=reduce(state,{type:'suggest',role:'parent',game:'Merge Royal',style:'gentle',expectedRevision:state.suggestionRevision});
 state=reduce(state,{type:'dismiss',role:'player',game:'Falling Fruits',expectedRevision:state.suggestionRevision});
 assert.deepEqual(state.suggestions,[{game:'Merge Royal',style:'gentle'}]);
 assert.deepEqual(initialFamilyDemoState.suggestions,[{game:'Falling Fruits',style:'gentle'}]);
});


test('sample invites require both confirmations, support both orders and revocation', () => {
 const {initialFamilyDemoState, familyDemoReducer:r} = require('../lib/family-demo-state');
 for (const sender of ['parent','player']) {
  const receiver=sender === 'parent' ? 'player' : 'parent';
  let s=r(initialFamilyDemoState,{type:'unlink',role:sender,confirmed:true,expectedRevision:0});
  assert.equal(s.linked,false); assert.deepEqual(s.suggestions,[]);
  assert.equal(r(s,{type:'invite',role:sender,confirmed:false,expectedRevision:s.invitationRevision}),s);
  s=r(s,{type:'invite',role:sender,confirmed:true,expectedRevision:s.invitationRevision});
  assert.equal(r(s,{type:'accept-invite',role:sender,confirmed:true,expectedRevision:s.invitationRevision}),s);
  assert.equal(r(s,{type:'accept-invite',role:receiver,confirmed:false,expectedRevision:s.invitationRevision}),s);
  assert.equal(r(s,{type:'cancel-invite',role:receiver,expectedRevision:s.invitationRevision}),s);
  assert.equal(r(s,{type:'decline-invite',role:sender,expectedRevision:s.invitationRevision}),s);
  let accepted=r(s,{type:'accept-invite',role:receiver,confirmed:true,expectedRevision:s.invitationRevision});
  assert.equal(accepted.linked,true); assert.equal(accepted.invitation,null);
  assert.equal(accepted.connectionMessage,56);
  let declined=r(s,{type:'decline-invite',role:receiver,expectedRevision:s.invitationRevision});
  assert.equal(declined.linked,false); assert.equal(declined.invitation,null);
  assert.equal(r(s,{type:'cancel-invite',role:sender,expectedRevision:s.invitationRevision}).invitation,null);
  const expired=r(s,{type:'expire-invite',role:sender,expectedRevision:s.invitationRevision});
  assert.equal(expired.connectionMessage,54);assert.equal(expired.invitation,null);
  assert.equal(r(expired,{type:'accept-invite',role:receiver,confirmed:true,expectedRevision:s.invitationRevision}),expired);
  assert.equal(r(expired,{type:'suggest',game:'Merge Royal',style:'direct'}),expired);
 }
});


test('sample activity sharing is player-controlled, revision-checked and resets on relink',()=>{
 const {initialFamilyDemoState, familyDemoReducer:r}=require('../lib/family-demo-state');
 const start=initialFamilyDemoState;
 assert.equal(start.activitySharing,true);
 for(const action of [
  {type:'set-sharing',role:'parent',confirmed:true,enabled:false,expectedRevision:0},
  {type:'set-sharing',role:'player',confirmed:false,enabled:false,expectedRevision:0},
  {type:'set-sharing',role:'player',confirmed:true,enabled:false,expectedRevision:99},
  {type:'set-sharing',role:'player',confirmed:true,enabled:true,expectedRevision:0},
 ]) assert.equal(r(start,action),start);
 let paused=r(start,{type:'set-sharing',role:'player',confirmed:true,enabled:false,expectedRevision:0});
 assert.equal(paused.activitySharing,false);assert.equal(paused.sharingRevision,1);assert.equal(paused.sharingMessage,62);
 assert.deepEqual(paused.suggestions,start.suggestions);
 assert.equal(r(paused,{type:'set-sharing',role:'player',confirmed:true,enabled:true,expectedRevision:0}),paused);
 let resumed=r(paused,{type:'set-sharing',role:'player',confirmed:true,enabled:true,expectedRevision:1});
 assert.equal(resumed.activitySharing,true);assert.equal(resumed.sharingMessage,61);
 let unlinked=r(paused,{type:'unlink',role:'parent',confirmed:true,expectedRevision:paused.linkRevision});assert.equal(unlinked.activitySharing,false);
 assert.equal(r(unlinked,{type:'set-sharing',role:'player',confirmed:true,enabled:true,expectedRevision:unlinked.sharingRevision}),unlinked);
 unlinked=r(unlinked,{type:'invite',role:'parent',confirmed:true,expectedRevision:unlinked.invitationRevision});
 const relink=r(unlinked,{type:'accept-invite',role:'player',confirmed:true,expectedRevision:unlinked.invitationRevision});
 assert.equal(relink.activitySharing,true);assert.ok(relink.sharingRevision>paused.sharingRevision);
 assert.equal(r(relink,{type:'set-sharing',role:'player',confirmed:true,enabled:false,expectedRevision:0}),relink);
});


test('sample unlink requires explicit confirmation and rejects a stale relationship',()=>{
 const {initialFamilyDemoState, familyDemoReducer:r}=require('../lib/family-demo-state');
 const start=initialFamilyDemoState;
 for(const action of [
  {type:'unlink',role:'parent'},
  {type:'unlink',role:'player',confirmed:false,expectedRevision:0},
  {type:'unlink',role:'parent',confirmed:true,expectedRevision:1},
  {type:'unlink',role:'other',confirmed:true,expectedRevision:0},
 ]) assert.equal(r(start,action),start);
 const unlinked=r(start,{type:'unlink',role:'player',confirmed:true,expectedRevision:0});
 assert.equal(unlinked.linked,false);assert.equal(unlinked.linkRevision,1);assert.deepEqual(unlinked.suggestions,[]);
 const invited=r(unlinked,{type:'invite',role:'parent',confirmed:true,expectedRevision:unlinked.invitationRevision});
 const relinked=r(invited,{type:'accept-invite',role:'player',confirmed:true,expectedRevision:invited.invitationRevision});
 assert.equal(relinked.linkRevision,2);assert.equal(r(relinked,{type:'unlink',role:'player',confirmed:true,expectedRevision:0}),relinked);
});


test('parent withdraws only a current sample suggestion, without changing player suppression',()=>{
 const {initialFamilyDemoState, familyDemoReducer:r}=require('../lib/family-demo-state');
 const start=initialFamilyDemoState;
 for(const action of [
  {type:'remove-suggestion',role:'player',confirmed:true,game:'Falling Fruits',expectedRevision:0},
  {type:'remove-suggestion',role:'parent',confirmed:false,game:'Falling Fruits',expectedRevision:0}
 ])assert.equal(r(start,action),start);
 let removed=r(start,{type:'remove-suggestion',role:'parent',confirmed:true,game:'Falling Fruits',expectedRevision:0});
 assert.deepEqual(removed.suggestions,[]);assert.deepEqual(removed.dismissed,[]);assert.equal(removed.parentMessage,95);
 removed=r(removed,{type:'suggest',role:'parent',game:'Falling Fruits',style:'direct',expectedRevision:removed.suggestionRevision});
 const stale=r(removed,{type:'remove-suggestion',role:'parent',confirmed:true,game:'Falling Fruits',expectedRevision:0});
 assert.equal(stale.parentMessage,96);assert.deepEqual(stale.suggestions,removed.suggestions);
 let dismissed=r(removed,{type:'dismiss',role:'player',game:'Falling Fruits',expectedRevision:removed.suggestionRevision});
 const after=r(dismissed,{type:'remove-suggestion',role:'parent',confirmed:true,game:'Falling Fruits',expectedRevision:removed.suggestionRevision});
 assert.deepEqual(after.dismissed,['Falling Fruits']);assert.equal(after.parentMessage,96);
 const unlinked=r(removed,{type:'unlink',role:'parent',confirmed:true,expectedRevision:0});
 assert.equal(r(unlinked,{type:'remove-suggestion',role:'parent',confirmed:true,game:'Falling Fruits',expectedRevision:removed.suggestionRevision}),unlinked);
});

test('sample invitation revisions reject stale actions after replacement or relinking',()=>{
 const {initialFamilyDemoState, familyDemoReducer:r}=require('../lib/family-demo-state');
 for(const sender of ['parent','player']) for(const finish of ['cancel-invite','expire-invite','decline-invite']){
  const receiver=sender==='parent'?'player':'parent';
  let s=r(initialFamilyDemoState,{type:'unlink',role:sender,confirmed:true,expectedRevision:0});
  const firstCreate={type:'invite',role:sender,confirmed:true,expectedRevision:s.invitationRevision};
  s=r(s,firstCreate);const oldRevision=s.invitationRevision;
  const staleActions=[
   {type:'accept-invite',role:receiver,confirmed:true,expectedRevision:oldRevision},
   {type:'decline-invite',role:receiver,expectedRevision:oldRevision},
   {type:'cancel-invite',role:sender,expectedRevision:oldRevision},
   {type:'expire-invite',role:sender,expectedRevision:oldRevision},
  ];
  s=r(s,staleActions.find(action=>action.type===finish));assert.equal(s.invitation,null);assert.equal(r(s,firstCreate),s);
  s=r(s,{type:'invite',role:sender,confirmed:true,expectedRevision:s.invitationRevision});
  for(const action of staleActions)assert.equal(r(s,action),s,action.type);
  assert.equal(r(s,{type:'accept-invite',role:receiver,confirmed:true}),s);
  const accept={type:'accept-invite',role:receiver,confirmed:true,expectedRevision:s.invitationRevision};
  s=r(s,accept);assert.equal(s.linked,true);assert.equal(r(s,accept),s);
  s=r(s,{type:'unlink',role:receiver,confirmed:true,expectedRevision:s.linkRevision});
  assert.equal(r(s,firstCreate),s);assert.equal(r(s,accept),s);
  s=r(s,{type:'invite',role:receiver,confirmed:true,expectedRevision:s.invitationRevision});
  assert.equal(s.invitation.creator,receiver);
 }
});

test('sample opt-out clears progress and links; only a new explicit player opt-in restarts at zero',()=>{
 const {initialFamilyDemoState, familyDemoReducer:r}=require('../lib/family-demo-state');
 let s=initialFamilyDemoState;
 s=r(s,{type:'play',role:'player',game:'Merge Royal',expectedRevision:0});
 s=r(s,{type:'dismiss',role:'player',game:'Falling Fruits',expectedRevision:s.suggestionRevision});assert.equal(s.played.length,1);assert.equal(s.dismissed.length,1);
 for(const action of [
  {type:'disable-progress',role:'parent',confirmed:true,expectedRevision:0},
  {type:'disable-progress',role:'player',confirmed:false,expectedRevision:0},
  {type:'disable-progress',role:'player',confirmed:true,expectedRevision:1},
 ])assert.equal(r(s,action),s);
 const off=r(s,{type:'disable-progress',role:'player',confirmed:true,expectedRevision:0});
 assert.equal(off.progressEnabled,false);assert.equal(off.basePoints,0);assert.deepEqual(off.played,[]);assert.equal(off.linked,false);assert.equal(off.invitation,null);assert.equal(off.activitySharing,false);assert.deepEqual(off.suggestions,[]);assert.deepEqual(off.dismissed,[]);
 for(const action of [
  {type:'play',role:'player',game:'Merge Royal',expectedRevision:off.consentRevision},
  {type:'invite',role:'parent',confirmed:true,expectedRevision:off.invitationRevision},
  {type:'enable-progress',role:'parent',confirmed:true,ageConfirmed:true,expectedRevision:off.consentRevision},
  {type:'enable-progress',role:'player',confirmed:false,ageConfirmed:true,expectedRevision:off.consentRevision},
  {type:'enable-progress',role:'player',confirmed:true,ageConfirmed:true,expectedRevision:0},
 ])assert.equal(r(off,action),off);
 const on=r(off,{type:'enable-progress',role:'player',confirmed:true,ageConfirmed:true,expectedRevision:off.consentRevision});
 assert.equal(on.progressEnabled,true);assert.equal(on.linked,false);assert.equal(on.basePoints,0);assert.deepEqual(on.played,[]);
 assert.equal(r(on,{type:'play',role:'player',game:'Merge Royal',expectedRevision:0}),on);
 assert.equal(r(on,{type:'disable-progress',role:'player',confirmed:true,expectedRevision:0}),on);
 assert.equal(r(on,{type:'invite',role:'parent',confirmed:true,expectedRevision:0}),on);
 const replay=r(on,{type:'play',role:'player',game:'Merge Royal',expectedRevision:on.consentRevision});assert.deepEqual(replay.played,['Merge Royal']);
 assert.equal(replay.basePoints+replay.played.length,1);
 let unlinked=r(initialFamilyDemoState,{type:'unlink',role:'player',confirmed:true,expectedRevision:0});
 unlinked=r(unlinked,{type:'invite',role:'player',confirmed:true,expectedRevision:unlinked.invitationRevision});
 const prior=unlinked.invitationRevision;
 const erased=r(unlinked,{type:'disable-progress',role:'player',confirmed:true,expectedRevision:unlinked.consentRevision});
 assert.equal(erased.invitation,null);assert.ok(erased.invitationRevision>prior);
 const restarted=r(erased,{type:'enable-progress',role:'player',confirmed:true,ageConfirmed:true,expectedRevision:erased.consentRevision});
 assert.equal(r(restarted,{type:'accept-invite',role:'parent',confirmed:true,expectedRevision:prior}),restarted);
});

test('sample nickname changes invalidate a creator preview, even when changed back',()=>{
 const {initialFamilyDemoState, familyDemoReducer:r,normalizeSampleNickname:normalize}=require('../lib/family-demo-state');
 for(const sender of ['player','parent']){
  const receiver=sender==='player'?'parent':'player';let s=r(initialFamilyDemoState,{type:'unlink',role:sender,confirmed:true,expectedRevision:0});
  s=r(s,{type:'invite',role:sender,confirmed:true,expectedRevision:s.invitationRevision});const old=s.invitationRevision,oldName=s.nicknames[sender];
  const rename=(state,role,name)=>r(state,{type:'rename',role,name,confirmed:true,expectedRevision:state.nicknameRevision});
  let recipientRename=rename(s,receiver,'Other');assert.equal(recipientRename.invitationRevision,old);
  s=rename(s,sender,'  New Name  ');assert.equal(s.nicknames[sender],'New Name');assert.ok(s.invitationRevision>old);
  assert.equal(r(s,{type:'accept-invite',role:receiver,confirmed:true,expectedRevision:old}),s);
  s=rename(s,sender,oldName);assert.equal(s.nicknames[sender],oldName);assert.equal(r(s,{type:'accept-invite',role:receiver,confirmed:true,expectedRevision:old}),s);
  const rev=s.invitationRevision;s=rename(s,sender,oldName);assert.ok(s.invitationRevision>rev);
  const accepted=r(s,{type:'accept-invite',role:receiver,confirmed:true,expectedRevision:s.invitationRevision});assert.equal(accepted.linked,true);
  assert.equal(r(accepted,{type:'rename',role:sender,name:'Stale',confirmed:true,expectedRevision:0}),accepted);
 }
 for(const bad of ['', '  ','\u00a0','x'.repeat(41),'bad\n','\ud800'])assert.equal(normalize(bad),null);
 assert.equal(normalize(' 🐱 '),'🐱');
 const base=initialFamilyDemoState;assert.equal(r(base,{type:'rename',role:'parent',name:'Test',confirmed:false,expectedRevision:0}),base);
 const renamed=r(base,{type:'rename',role:'player',name:'Changed',confirmed:true,expectedRevision:0});
 const off=r(renamed,{type:'disable-progress',role:'player',confirmed:true,expectedRevision:0});assert.deepEqual(off.nicknames,{player:'Alex',parent:'Sam'});assert.ok(off.nicknameRevision>renamed.nicknameRevision);
 const on=r(off,{type:'enable-progress',role:'player',confirmed:true,ageConfirmed:true,expectedRevision:off.consentRevision});assert.equal(r(on,{type:'rename',role:'player',name:'Old',confirmed:true,expectedRevision:renamed.nicknameRevision}),on);
});

test('sample recommendation actions reject stale revisions, roles and non-sample content',()=>{
 const {initialFamilyDemoState:initial,familyDemoReducer:r}=require('../lib/family-demo-state');
 const dismiss={type:'dismiss',role:'player',game:'Falling Fruits',expectedRevision:initial.suggestionRevision};
 const oldSuggest={type:'suggest',role:'parent',game:'Merge Royal',style:'direct',expectedRevision:initial.suggestionRevision};
 for(const action of [{...dismiss,role:'parent'},{...dismiss,expectedRevision:99},{...dismiss,game:'Unlisted'}, {...oldSuggest,role:'player'}, {...oldSuggest,game:'Unlisted'}, {...oldSuggest,style:'free text'}])assert.equal(r(initial,action),initial);
 let s=r(initial,dismiss);assert.equal(r(s,oldSuggest),s);assert.deepEqual(s.dismissed,['Falling Fruits']);
 const oldRestore={type:'restore',role:'player',game:'Falling Fruits',expectedRevision:s.suggestionRevision};
 assert.equal(r(s,{...oldRestore,role:'parent'}),s);s=r(s,oldRestore);assert.deepEqual(s.dismissed,[]);
 s=r(s,{type:'suggest',role:'parent',game:'Falling Fruits',style:'gentle',expectedRevision:s.suggestionRevision});
 s=r(s,{...dismiss,expectedRevision:s.suggestionRevision});assert.deepEqual(s.dismissed,['Falling Fruits']);
 assert.equal(r(s,oldRestore),s);assert.equal(r(s,dismiss),s);
 const unlinked=r(s,{type:'unlink',role:'player',confirmed:true,expectedRevision:s.linkRevision});
 assert.equal(r(unlinked,{...oldRestore,expectedRevision:s.suggestionRevision}),unlinked);
 const invited=r(unlinked,{type:'invite',role:'parent',confirmed:true,expectedRevision:unlinked.invitationRevision});
 const relinked=r(invited,{type:'accept-invite',role:'player',confirmed:true,expectedRevision:invited.invitationRevision});
 assert.equal(r(relinked,oldSuggest),relinked);
 const restored=r(relinked,{...oldRestore,expectedRevision:relinked.suggestionRevision});assert.deepEqual(restored.dismissed,[]);
});

test('sample re-enable requires separate age self-declaration and explicit confirmation',()=>{
 const {familyDemoReducer,initialFamilyDemoState}=require('../lib/family-demo-state');
 const off=familyDemoReducer(initialFamilyDemoState,{type:'disable-progress',role:'player',confirmed:true,expectedRevision:initialFamilyDemoState.consentRevision});
 for(const [confirmed,ageConfirmed] of [[true,undefined],[true,false],[true,'true'],[false,true]])assert.equal(familyDemoReducer(off,{type:'enable-progress',role:'player',confirmed,ageConfirmed,expectedRevision:off.consentRevision}),off);
 const enabled=familyDemoReducer(off,{type:'enable-progress',role:'player',confirmed:true,ageConfirmed:true,expectedRevision:off.consentRevision});assert.equal(enabled.progressEnabled,true);assert.equal(enabled.basePoints,0);assert.equal(enabled.linked,false);
});
