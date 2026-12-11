'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{observeStudioSession}=require('../lib/studio-auth-observer');
function fixture(){let callback,resolve,reject,stops=0;const scheduled=[],sessions=[],loads=[],errors=[];const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){stops++}}}}},getSession(){return new Promise((a,b)=>{resolve=a;reject=b})}};const stop=observeStudioSession({auth,onSession:u=>sessions.push(u),onError:e=>errors.push(e),load:u=>loads.push(u),schedule:fn=>scheduled.push(fn)});return {emit:(event,user)=>callback(event,user?{user}:null),resolve:x=>resolve(x),reject:x=>reject(x),scheduled,sessions,loads,errors,stop,get stops(){return stops}}}
const a={id:'a'},b={id:'b'};const tick=()=>new Promise(r=>setImmediate(r));
test('bootstrap session loads only if no auth event has arrived',async()=>{const f=fixture();await tick();f.resolve({data:{session:{user:a}}});await tick();assert.deepEqual(f.sessions,[a]);assert.equal(f.loads.length,0);f.scheduled.shift()();assert.deepEqual(f.loads,[a]);f.stop();assert.equal(f.stops,1)});
test('late bootstrap cannot overwrite a newer sign-out or changed account',async()=>{for(const user of [null,b]){const f=fixture();await tick();f.emit(user?'SIGNED_IN':'SIGNED_OUT',user);f.resolve({data:{session:{user:a}}});await tick();assert.deepEqual(f.sessions,[user]);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[user]);f.stop()}});
test('queued stale loads are skipped after rapid auth events',async()=>{const f=fixture();await tick();f.emit('SIGNED_IN',a);f.emit('SIGNED_IN',b);f.emit('SIGNED_OUT',null);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.sessions,[a,b,null]);assert.deepEqual(f.loads,[null]);f.resolve({data:{session:{user:a}}});await tick();assert.deepEqual(f.sessions,[a,b,null]);f.stop()});
test('dispose blocks scheduled work, late bootstrap and errors; unsubscribes once',async()=>{const f=fixture();await tick();f.emit('SIGNED_IN',a);f.stop();f.stop();f.scheduled.forEach(fn=>fn());f.reject(Error('late error'));await tick();assert.equal(f.loads.length,0);assert.equal(f.errors.length,0);assert.equal(f.stops,1)});
test('bootstrap errors fail visibly only while still current',async()=>{const f=fixture();await tick();f.resolve({error:Error('unavailable')});await tick();assert.equal(f.errors.length,1);f.stop();const g=fixture();await tick();g.emit('SIGNED_OUT',null);g.reject(Error('obsolete'));await tick();assert.equal(g.errors.length,0);g.stop()});
test('invalid auth subscriptions fail closed',()=>{assert.throws(()=>observeStudioSession({auth:{onAuthStateChange(){return {}},getSession(){}},onSession(){},onError(){},load(){}}),/Session unavailable/)});
test('synchronous auth event during subscription wins over bootstrap',async()=>{const sessions=[],loads=[],tasks=[];let resolve,unsubscribed=0;const stop=observeStudioSession({auth:{onAuthStateChange(fn){fn('INITIAL_SESSION',{user:b});return {data:{subscription:{unsubscribe(){unsubscribed++}}}}},getSession(){return new Promise(r=>resolve=r)}},onSession:u=>sessions.push(u),onError:()=>assert.fail('unexpected error'),load:u=>loads.push(u),schedule:fn=>tasks.push(fn)});await tick();resolve({data:{session:{user:a}}});await tick();tasks.forEach(fn=>fn());assert.deepEqual(sessions,[b]);assert.deepEqual(loads,[b]);stop();assert.equal(unsubscribed,1)});
test('same-account profile updates replace stale metadata and queued loads',async()=>{
 const f=fixture();await tick();
 const oldUser={id:'a',email:'old@example.invalid',user_metadata:{full_name:'Old name'},created_at:'2025-01-01T00:00:00Z'};
 const newUser={id:'a',email:'new@example.invalid',user_metadata:{full_name:'New name'},created_at:'2025-01-01T00:00:00Z'};
 f.emit('SIGNED_IN',oldUser);f.emit('USER_UPDATED',newUser);
 f.resolve({data:{session:{user:oldUser}}});await tick();
 assert.deepEqual(f.sessions,[oldUser,newUser]);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[newUser]);
 const {accountDisplayName,accountDisplayEmail,accountCreatedAt}=require('../lib/account-profile-display');
 assert.equal(accountDisplayName(f.sessions.at(-1)),'New name');assert.equal(accountDisplayEmail(f.sessions.at(-1)),'new@example.invalid');assert.ok(accountCreatedAt(f.sessions.at(-1),'en'));
 f.stop();
});
test('sign-out after profile update prevents all previously queued loads',async()=>{
 const f=fixture();await tick();f.emit('USER_UPDATED',{id:'a',user_metadata:{name:'Updated'}});f.emit('SIGNED_OUT',null);
 f.resolve({data:{session:{user:a}}});await tick();f.scheduled.forEach(fn=>fn());
 assert.equal(f.sessions.at(-1),null);assert.deepEqual(f.loads,[null]);f.stop();
});
