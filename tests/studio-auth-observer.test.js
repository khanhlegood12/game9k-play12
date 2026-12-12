'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{observeStudioSession}=require('../lib/studio-auth-observer');
function fixture(timeoutMs){let callback,resolve,reject,stops=0;const scheduled=[],sessions=[],loads=[],errors=[];const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){stops++}}}}},getSession(){return new Promise((a,b)=>{resolve=a;reject=b})}};const stop=observeStudioSession({auth,onSession:u=>sessions.push(u),onError:e=>errors.push(e),load:u=>loads.push(u),schedule:fn=>scheduled.push(fn),timeoutMs});return {emit:(event,user)=>callback(event,user?{user}:null),resolve:x=>resolve(x),reject:x=>reject(x),scheduled,sessions,loads,errors,stop,get stops(){return stops}}}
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
test('a valid later auth event can recover from bootstrap failure',async()=>{
 const f=fixture();await tick();f.reject(Error('fictional private error'));await tick();assert.equal(f.errors.length,1);
 f.emit('SIGNED_IN',b);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.sessions,[b]);assert.deepEqual(f.loads,[b]);f.stop();
});
test('session errors are distinct from signed-out UI and have localized recovery',()=>{
 const fs=require('node:fs'),s=fs.readFileSync('app/components/studio-client.js','utf8'),copy=require('../data/session-error-translations.json'),languages=require('../data/account-translations.json');
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const entry of Object.values(copy)){assert.equal(entry.length,2);for(const value of entry)assert.ok(typeof value==='string'&&value.trim())}
 assert.match(s,/onSession: next => \{\s*setSessionError\(false\)/);assert.match(s.split('onError: () => {')[1].split('load: next')[0],/setSessionError\(true\)/);
 const errorGuard=s.indexOf('if (sessionError) return'),panel=s.indexOf('<section className={`studio-panel account-panel');assert.ok(errorGuard>0&&errorGuard<panel);assert.match(s,/window\.location\.reload\(\)/);
});
test('ambiguous null initial event waits for bootstrap, including errors',async()=>{
 for(const failed of [false,true]){const f=fixture();await tick();f.emit('INITIAL_SESSION',null);assert.deepEqual(f.sessions,[]);
 if(failed)f.reject(Error('fictional error'));else f.resolve({data:{session:null},error:null});await tick();
 assert.equal(f.errors.length,failed?1:0);assert.deepEqual(f.sessions,failed?[]:[null]);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,failed?[]:[null]);f.stop()}
});
test('authoritative session events override ambiguous initial state and stale bootstrap',async()=>{
 for(const next of [null,b]){const f=fixture();await tick();f.emit('INITIAL_SESSION',null);f.emit(next?'SIGNED_IN':'SIGNED_OUT',next);f.reject(Error('late'));await tick();assert.deepEqual(f.sessions,[next]);assert.equal(f.errors.length,0);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[next]);f.stop()}
});
test('ambiguous initial state times out; late bootstrap and initial events do not overwrite it',async()=>{
 const f=fixture(10);await tick();f.emit('INITIAL_SESSION',null);await new Promise(resolve=>setTimeout(resolve,30));assert.equal(f.errors.length,1);assert.deepEqual(f.sessions,[]);
 f.resolve({data:{session:{user:a}}});await tick();f.emit('INITIAL_SESSION',a);assert.deepEqual(f.sessions,[]);f.emit('SIGNED_IN',b);assert.deepEqual(f.sessions,[b]);f.stop();
});
test('late initial snapshot does not override a settled bootstrap or newer sign-out',async()=>{
 const f=fixture();await tick();f.resolve({data:{session:{user:a}}});await tick();f.emit('INITIAL_SESSION',null);assert.deepEqual(f.sessions,[a]);f.emit('SIGNED_OUT',null);f.emit('INITIAL_SESSION',a);assert.deepEqual(f.sessions,[a,null]);f.stop();
});

test('malformed bootstrap responses fail closed rather than implying signed out',async()=>{
 const cases=[undefined,null,{}, {data:null},{data:{}},{data:{session:undefined}},{data:{session:false}},{data:{session:{}}},{data:{session:{user:null}}},{data:{session:{user:{}}}},{data:{session:{user:{id:''}}}},{data:{session:null},error:Error('fictional')}];
 for(const response of cases){const f=fixture();await tick();f.emit('INITIAL_SESSION',null);f.resolve(response);await tick();assert.equal(f.errors.length,1,JSON.stringify(response));assert.deepEqual(f.sessions,[]);assert.equal(f.loads.length,0);f.stop()}
});
test('newer auth event suppresses malformed bootstrap response',async()=>{
 const f=fixture();await tick();f.emit('INITIAL_SESSION',null);f.emit('SIGNED_IN',b);f.resolve({data:{session:{}}});await tick();assert.deepEqual(f.sessions,[b]);assert.equal(f.errors.length,0);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[b]);f.stop();
});

test('malformed non-null auth events clear old identity and invalidate queued work',async()=>{
 for(const bad of [{},{user:null},{user:{}},{user:{id:''}},{user:{id:42}},'bad']){
  const scheduled=[],sessions=[],loads=[],errors=[];let callback;
  const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}}},getSession:()=>new Promise(()=>{})};
  const stop=observeStudioSession({auth,onSession:value=>sessions.push(value),onError:error=>errors.push(error),load:value=>loads.push(value),schedule:fn=>scheduled.push(fn)});
  callback('SIGNED_IN',{user:a});callback('TOKEN_REFRESHED',bad);scheduled.forEach(fn=>fn());
  assert.deepEqual(sessions,[a,null]);assert.equal(errors.length,1);assert.deepEqual(loads,[]);
  callback('SIGNED_IN',{user:b});scheduled.forEach(fn=>fn());assert.equal(sessions.at(-1),b);assert.deepEqual(loads,[b]);stop();
 }
});
test('malformed initial snapshot fails closed but a late initial snapshot cannot undo a newer event',async()=>{
 const sessions=[],errors=[];let callback;const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}}},getSession:()=>new Promise(()=>{})};
 const stop=observeStudioSession({auth,onSession:value=>sessions.push(value),onError:error=>errors.push(error),load:()=>{},schedule:()=>{}});
 callback('INITIAL_SESSION',{user:{}});assert.deepEqual(sessions,[null]);assert.equal(errors.length,1);callback('SIGNED_IN',{user:b});callback('INITIAL_SESSION',{user:{}});assert.deepEqual(sessions,[null,b]);assert.equal(errors.length,1);stop();
});

test('known auth events reject contradictory null and non-null payloads',async()=>{
 for(const event of ['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED','PASSWORD_RECOVERY','MFA_CHALLENGE_VERIFIED']){
  const f=fixture();await tick();f.emit('SIGNED_IN',a);f.emit(event,null);f.resolve({data:{session:{user:a}}});await tick();
  assert.deepEqual(f.sessions,[a,null],event);assert.equal(f.errors.length,1,event);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[],event);
  f.emit('SIGNED_IN',b);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[b],event);f.stop();
 }
 const f=fixture();await tick();f.emit('SIGNED_IN',a);f.emit('SIGNED_OUT',b);f.resolve({data:{session:{user:a}}});await tick();
 assert.deepEqual(f.sessions,[a,null]);assert.equal(f.errors.length,1);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[]);f.stop();
});


test('unknown auth events clear identity, suppress stale work and allow known recovery',async()=>{
 for(const event of ['FUTURE_EVENT','',null,undefined,42,{}])for(const user of [null,a]){
  const f=fixture();await tick();f.emit('SIGNED_IN',a);f.emit(event,user);f.resolve({data:{session:{user:a}}});await tick();
  assert.deepEqual(f.sessions,[a,null]);assert.equal(f.errors.length,1);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[]);
  f.emit('SIGNED_IN',b);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[b]);f.stop();
 }
});

test('unknown initial event prevents pending bootstrap from silently restoring identity',async()=>{
 const f=fixture();await tick();f.emit('FUTURE_EVENT',null);f.resolve({data:{session:{user:a}}});await tick();assert.deepEqual(f.sessions,[null]);assert.equal(f.errors.length,1);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[]);
 f.emit('SIGNED_OUT',null);f.scheduled.forEach(fn=>fn());assert.deepEqual(f.loads,[null]);f.stop();
});

test('a newer event during unknown-session clearing suppresses the obsolete error',async()=>{
 for(const event of ['SIGNED_IN','SIGNED_OUT']){
  const sessions=[],loads=[],errors=[],tasks=[];let callback,armed=false;
  const stop=observeStudioSession({auth:{onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}}},getSession:()=>new Promise(()=>{})},
   onSession:user=>{sessions.push(user);if(armed&&user===null){armed=false;callback(event,event==='SIGNED_IN'?{user:b}:null)}},onError:error=>errors.push(error),load:user=>loads.push(user),schedule:fn=>tasks.push(fn)});
  callback('SIGNED_IN',{user:a});armed=true;callback('FUTURE_EVENT',null);tasks.forEach(fn=>fn());
  assert.deepEqual(sessions,[a,null,event==='SIGNED_IN'?b:null]);assert.deepEqual(loads,[event==='SIGNED_IN'?b:null]);assert.equal(errors.length,0);stop();
 }
});
test('dispose during unknown-session clearing suppresses the obsolete error',async()=>{
 let callback,stop,armed=false;const errors=[],loads=[],tasks=[];
 stop=observeStudioSession({auth:{onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}}},getSession:()=>new Promise(()=>{})},
  onSession:user=>{if(armed&&user===null)stop()},onError:error=>errors.push(error),load:user=>loads.push(user),schedule:fn=>tasks.push(fn)});
 callback('SIGNED_IN',{user:a});armed=true;callback('FUTURE_EVENT',null);tasks.forEach(fn=>fn());assert.deepEqual(errors,[]);assert.deepEqual(loads,[]);
});
