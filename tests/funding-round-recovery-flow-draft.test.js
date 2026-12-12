'use strict';
const {test:nodeTest}=require('node:test'),assert=require('node:assert/strict');
const test=(name,fn)=>nodeTest(name,{timeout:5000},fn);
const {IDBFactory}=require('fake-indexeddb'),{webcrypto}=require('node:crypto');
const {openRoundRecoveryJournal}=require('../lib/funding-round-recovery-journal-draft');
const {createRoundRecoveryFlowDraft}=require('../lib/funding-round-recovery-flow-draft');
const admin='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const input={adminId:admin,studioName:'Studio',gameTitle:'Game',version:'v1',description:'Original',status:'open'};
const sig=()=>new AbortController().signal,ok={status:200,error:null,data:id};
const client=fn=>({rpc:(name,args)=>({abortSignal:signal=>fn(args,signal)})});
const defer=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve}};
const open=idb=>openRoundRecoveryJournal({indexedDB:idb,cryptoApi:webcrypto,timeoutMs:1000});
test('one local attempt at a time; unknown requires exact explicit retry and confirmed seals this flow',async()=>{
 const idb=new IDBFactory(),journal=await open(idb),response=defer(),sent=[];try{
  const flow=createRoundRecoveryFlowDraft({journal,client:client(args=>{sent.push(args);return sent.length===1?response.promise:Promise.resolve(ok)}),isCurrent:id=>id===admin});
  const first=flow.begin(input,sig());assert.deepEqual(await flow.begin(input,sig()),{status:'busy'});assert.deepEqual(await flow.retry(input,sig()),{status:'busy'});
  while(!sent.length)await new Promise(r=>setImmediate(r));response.resolve({status:400,error:{},data:null});assert.deepEqual(await first,{status:'unknown'});assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});
  assert.deepEqual(await flow.retry({...input,description:'Changed'},sig()),{status:'mismatch'});assert.equal(sent.length,1);assert.deepEqual(await flow.retry(input,sig()),{status:'confirmed',id});assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);assert.deepEqual(await flow.retry(input,sig()),{status:'confirmed-previously'});assert.deepEqual(await flow.begin(input,sig()),{status:'confirmed-previously'});assert.equal(sent.length,2);assert.ok(await journal.inspect(admin));
 }finally{journal.close()}
});
test('identity change during reservation or retry prevents dispatch and retains the key',async()=>{
 const journal=await open(new IDBFactory());let epoch=0,calls=0;const pending=defer(),wrapped={reserve:async v=>{const c=await journal.reserve(v);await pending.promise;return c},match:v=>journal.match(v)};try{
  const observed=epoch,flow=createRoundRecoveryFlowDraft({journal:wrapped,client:client(()=>{calls++;return ok}),isCurrent:()=>epoch===observed});const first=flow.begin(input,sig());while(!await journal.inspect(admin))await new Promise(r=>setImmediate(r));epoch++;pending.resolve();assert.deepEqual(await first,{status:'stale'});assert.equal(calls,0);assert.ok(await journal.inspect(admin));assert.deepEqual(await flow.retry(input,sig()),{status:'stale'});
 }finally{journal.close()}
});
test('reopening requires an explicit retry and exact user input',async()=>{
 const idb=new IDBFactory(),one=await open(idb),saved=await one.reserve(input);one.close();const two=await open(idb),sent=[];try{
  const flow=createRoundRecoveryFlowDraft({journal:two,client:client(args=>{sent.push(args);return Promise.resolve(ok)}),isCurrent:()=>true});assert.equal(sent.length,0);assert.deepEqual(await flow.retry({...input,version:'v2'},sig()),{status:'mismatch'});assert.deepEqual(await flow.retry(input,sig()),{status:'confirmed',id});assert.equal(sent[0].p_request_id,saved.requestId);
 }finally{two.close()}
});
test('reservation errors never dispatch or allow another begin in the same flow',async()=>{
 let reserves=0,calls=0;const journal={reserve:async()=>{reserves++;throw Error('timeout')},match:async()=>({status:'missing'})};const flow=createRoundRecoveryFlowDraft({journal,client:client(()=>{calls++;return ok}),isCurrent:()=>true});assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.deepEqual(await flow.retry(input,sig()),{status:'missing'});assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.equal(reserves,1);assert.equal(calls,0);
});
test('invalid, aborted or substituted values fail closed before transport',async()=>{
 let calls=0;const journal={reserve:async v=>({...v,requestId:id,description:'Substituted'}),match:async v=>({status:'matched',capture:{...v,requestId:id,adminId:id}})};const flow=createRoundRecoveryFlowDraft({journal,client:client(()=>{calls++;return ok}),isCurrent:()=>true});const controller=new AbortController();controller.abort();assert.deepEqual(await flow.begin(input,controller.signal),{status:'unavailable'});assert.deepEqual(await flow.begin({...input,description:''},sig()),{status:'unavailable'});assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.deepEqual(await flow.retry(input,sig()),{status:'recovery-required'});assert.equal(calls,0);
});
test('aborting while storage is pending prevents dispatch without discarding the reservation',async()=>{
 const journal=await open(new IDBFactory()),gate=defer();let calls=0;try{
  const flow=createRoundRecoveryFlowDraft({journal:{reserve:async v=>{const c=await journal.reserve(v);await gate.promise;return c},match:v=>journal.match(v)},client:client(()=>{calls++;return Promise.resolve(ok)}),isCurrent:()=>true}),controller=new AbortController();const pending=flow.begin(input,controller.signal);while(!await journal.inspect(admin))await new Promise(r=>setImmediate(r));controller.abort();gate.resolve();assert.deepEqual(await pending,{status:'unavailable'});assert.equal(calls,0);assert.ok(await journal.inspect(admin));assert.deepEqual(await flow.retry(input,sig()),{status:'confirmed',id});assert.equal(calls,1);
 }finally{journal.close()}
});
test('form is captured before asynchronous storage work',async()=>{
 const journal=await open(new IDBFactory()),gate=defer(),sent=[];try{
  const flow=createRoundRecoveryFlowDraft({journal:{reserve:async v=>{await gate.promise;return journal.reserve(v)},match:v=>journal.match(v)},client:client(args=>{sent.push(args);return Promise.resolve(ok)}),isCurrent:()=>true}),value={...input},pending=flow.begin(value,sig());value.description='Changed after click';gate.resolve();assert.deepEqual(await pending,{status:'confirmed',id});assert.equal(sent[0].p_description,'Original');assert.equal((await journal.match(input)).status,'matched');
 }finally{journal.close()}
});
test('a missing or failed recovery read never falls through to a fresh key',async()=>{
 for(const match of [async()=>({status:'missing'}),async()=>{throw Error('storage unavailable')}]){
  let calls=0,reserves=0;const flow=createRoundRecoveryFlowDraft({journal:{match,reserve:async()=>{reserves++;throw Error()}},client:client(()=>{calls++;return ok}),isCurrent:()=>true});const result=await flow.retry(input,sig());assert.ok(['missing','recovery-required'].includes(result.status));assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.equal(calls,0);assert.equal(reserves,0);
 }
});
test('a same-account epoch guard is checked after a deferred response',async()=>{
 const journal=await open(new IDBFactory()),response=defer();let epoch=0,calls=0;try{
  const observed=epoch,flow=createRoundRecoveryFlowDraft({journal,client:client(()=>{calls++;return response.promise}),isCurrent:()=>epoch===observed}),pending=flow.begin(input,sig());while(!calls)await new Promise(r=>setImmediate(r));epoch++;epoch++;response.resolve(ok);assert.deepEqual(await pending,{status:'stale'});assert.ok(await journal.inspect(admin));assert.equal(calls,1);
 }finally{journal.close()}
});
test('an abort after dispatch retains the exact key for a user-initiated retry; late success does not settle it',async()=>{
 const journal=await open(new IDBFactory()),response=defer(),sent=[];try{
  const flow=createRoundRecoveryFlowDraft({journal,client:client(args=>{sent.push(args);return sent.length===1?response.promise:Promise.resolve(ok)}),isCurrent:()=>true}),controller=new AbortController(),pending=flow.begin(input,controller.signal);while(!sent.length)await new Promise(r=>setImmediate(r));controller.abort();assert.deepEqual(await pending,{status:'unknown'});response.resolve(ok);await new Promise(r=>setImmediate(r));assert.equal(sent.length,1);assert.ok(await journal.inspect(admin));assert.deepEqual(await flow.retry(input,sig()),{status:'confirmed',id});assert.deepEqual(sent[0],sent[1]);
 }finally{journal.close()}
});
test('identity change while matching a recovery prevents dispatch even for the same account again',async()=>{
 const journal=await open(new IDBFactory()),gate=defer();let epoch=0,calls=0;try{
  await journal.reserve(input);const observed=epoch,flow=createRoundRecoveryFlowDraft({journal:{reserve:v=>journal.reserve(v),match:async v=>{const result=await journal.match(v);await gate.promise;return result}},client:client(()=>{calls++;return Promise.resolve(ok)}),isCurrent:()=>epoch===observed}),pending=flow.retry(input,sig());epoch++;epoch++;gate.resolve();assert.deepEqual(await pending,{status:'stale'});assert.equal(calls,0);assert.ok(await journal.inspect(admin));
 }finally{journal.close()}
});
test('recovery compares exact Unicode input, not visually similar normalized text',async()=>{
 const journal=await open(new IDBFactory()),sent=[];try{
  const original={...input,description:'Caf\u00e9'},changed={...input,description:'Cafe\u0301'};await journal.reserve(original);const flow=createRoundRecoveryFlowDraft({journal,client:client(args=>{sent.push(args);return Promise.resolve(ok)}),isCurrent:()=>true});assert.deepEqual(await flow.retry(changed,sig()),{status:'mismatch'});assert.equal(sent.length,0);assert.deepEqual(await flow.retry(original,sig()),{status:'confirmed',id});assert.equal(sent[0].p_description,original.description);
 }finally{journal.close()}
});
test('a reservation timeout after a storage commit requires explicit recovery of the original key',async()=>{
 // Synthetic event delay: allow fake IndexedDB to commit but withhold the
 // completion callback past the deadline. abort() after commit cannot undo it.
 const idb=new IDBFactory();let delayed=false;
 const wrapped={open(...args){const request=idb.open(...args);return new Proxy(request,{get(target,prop){if(prop==='result')return new Proxy(target.result,{get(db,k){if(k==='transaction')return (...a)=>{const tx=db.transaction(...a);if(a[1]!=='readwrite'||delayed)return tx;delayed=true;return new Proxy(tx,{get(t,p){const v=Reflect.get(t,p,t);return typeof v==='function'?v.bind(t):v},set(t,p,v){if(p==='oncomplete'){t.oncomplete=event=>setTimeout(()=>v(event),80);return true}return Reflect.set(t,p,v,t)}})};const v=Reflect.get(db,k,db);return typeof v==='function'?v.bind(db):v},set(db,k,v){return Reflect.set(db,k,v,db)}});const v=Reflect.get(target,prop,target);return typeof v==='function'?v.bind(target):v},set(target,prop,value){return Reflect.set(target,prop,value,target)}})}};
 const journal=await openRoundRecoveryJournal({indexedDB:wrapped,cryptoApi:webcrypto,timeoutMs:20}),sent=[];try{
  const flow=createRoundRecoveryFlowDraft({journal,client:client(args=>{sent.push(args);return Promise.resolve(ok)}),isCurrent:()=>true});assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.equal(sent.length,0);const reservation=await journal.inspect(admin);assert.ok(reservation);assert.deepEqual(await flow.begin(input,sig()),{status:'recovery-required'});assert.deepEqual(await flow.retry(input,sig()),{status:'confirmed',id});assert.equal(sent.length,1);assert.equal(sent[0].p_request_id,reservation.requestId);await new Promise(r=>setTimeout(r,100));assert.equal(sent.length,1);
 }finally{journal.close()}
});
