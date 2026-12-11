'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createNotificationMarkController}=require('../lib/account-notification-mark-controller');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
test('mark controller prevents duplicate pending requests and reports only exact results',async()=>{
 const states=[],calls=[];let finish;const controller=createNotificationMarkController({onState:s=>states.push(s),markRead:p=>{calls.push(p);return new Promise(r=>{finish=r})}});
 controller.setSession(a);const first=controller.mark(id);await Promise.resolve();assert.equal(await controller.mark(id),false);assert.equal(calls.length,1);assert.equal(calls[0].userId,a);assert.equal(states.at(-1).status,'pending');
 finish('marked');assert.equal(await first,true);assert.deepEqual(states.at(-1),{status:'marked',userId:a,id});controller.dispose();
});
test('identity and same-account session changes suppress late results, even if transport ignores abort',async()=>{
 const states=[],calls=[];const controller=createNotificationMarkController({onState:s=>states.push(s),markRead:p=>new Promise(resolve=>calls.push({p,resolve}))});
 controller.setSession(a);const old=controller.mark(id);await Promise.resolve();controller.setSession(b);assert.equal(calls[0].p.signal.aborted,true);assert.equal(await old,true);calls[0].resolve('marked');assert.deepEqual(states.at(-1),{status:'idle',userId:null,id:null});
 const second=controller.mark(id);await Promise.resolve();controller.setSession(b);assert.equal(await second,true);calls[1].resolve('marked');assert.equal(states.at(-1).status,'idle');
 const third=controller.mark(id);await Promise.resolve();controller.dispose();assert.equal(await third,true);calls[2].resolve('marked');assert.equal(states.at(-1).status,'pending');
});
test('errors and malformed outcomes are unknown; invalid session clears state',async()=>{
 for(const markRead of [async()=>{throw Error('private')},async()=>true,async()=>undefined,async()=> 'unknown']){
  const states=[];const controller=createNotificationMarkController({onState:s=>states.push(s),markRead});controller.setSession(a);await controller.mark(id);assert.deepEqual(states.at(-1),{status:'unknown',userId:a,id});controller.dispose();
 }
 const states=[];const controller=createNotificationMarkController({onState:s=>states.push(s),markRead:async()=> 'not-found-or-not-owned'});controller.setSession(a);await controller.mark(id);assert.equal(states.at(-1).status,'not-found-or-not-owned');assert.throws(()=>controller.setSession('bad'));assert.equal(states.at(-1).status,'idle');assert.equal(await controller.mark(id),false);controller.dispose();
});
test('synchronous session change in pending callback prevents dispatch under the old account',async()=>{
 const states=[],calls=[];let controller,switched=false;
 controller=createNotificationMarkController({onState:state=>{states.push(state);if(state.status==='pending'&&!switched){switched=true;controller.setSession(b)}},markRead:async req=>{calls.push(req);return 'marked'}});
 controller.setSession(a);assert.equal(await controller.mark(id),true);assert.equal(calls.length,0);assert.deepEqual(states.at(-1),{status:'idle',userId:null,id:null});
 assert.equal(await controller.mark(id),true);assert.equal(calls.length,1);assert.equal(calls[0].userId,b);assert.equal(states.at(-1).status,'marked');controller.dispose();
});

test('mark callback exceptions propagate without false unknown results or stuck locks',async()=>{
 for(const failStatus of ['pending','marked','unknown']){
  const events=[],calls=[];let fail=true;
  const controller=createNotificationMarkController({onState:s=>{events.push(s.status);if(fail&&s.status===failStatus)throw Error('UI failed')},markRead:async p=>{calls.push(p);if(failStatus==='unknown')throw Error('fictional network');return 'marked'}});
  controller.setSession(a);await assert.rejects(controller.mark(id),/UI failed/);
  assert.deepEqual(events,failStatus==='pending'?['idle','pending']:['idle','pending',failStatus]);assert.equal(calls.length,failStatus==='pending'?0:1);
  fail=false;assert.equal(await controller.mark(id),true);assert.equal(events.at(-1),failStatus==='unknown'?'unknown':'marked');controller.dispose();
 }
});

test('old throwing pending callback does not clear a nested new-session write',async()=>{
 let controller,nested,resolve;const states=[],calls=[];
 controller=createNotificationMarkController({onState:s=>{states.push(s);if(s.status==='pending'&&s.userId===a){controller.setSession(b);nested=controller.mark(id);throw Error('old callback')}},markRead:p=>{calls.push(p);return new Promise(r=>resolve=r)}});
 controller.setSession(a);await assert.rejects(controller.mark(id),/old callback/);await Promise.resolve();assert.equal(calls.length,1);assert.equal(calls[0].userId,b);assert.equal(await controller.mark(id),false);
 resolve('marked');assert.equal(await nested,true);assert.equal(states.at(-1).status,'marked');assert.equal(states.at(-1).userId,b);controller.dispose();
});
