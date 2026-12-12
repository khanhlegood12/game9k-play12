'use strict';
// Fictional inputs; deliberately stalled local APIs only, no network.
const {test}=require('node:test'),assert=require('node:assert/strict'),{IDBFactory}=require('fake-indexeddb'),{webcrypto}=require('node:crypto');
const {openRoundRecoveryJournal}=require('../lib/funding-round-recovery-journal-draft');
const draft={adminId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',studioName:'Studio',gameTitle:'Game',version:'v1',description:'Draft',status:'open'};
const opts={cryptoApi:webcrypto,timeoutMs:20};
function watched(p){let timer;return Promise.race([p,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('watchdog timeout')),400))]).finally(()=>clearTimeout(timer))}
test('a hung IndexedDB open times out and a late success is closed',async()=>{
 let request,closed=false;const indexedDB={open(){request={result:{close(){closed=true}}};return request}};const pending=openRoundRecoveryJournal({...opts,indexedDB});await assert.rejects(watched(pending),/Round recovery unavailable/);request.onsuccess();assert.equal(closed,true);
});
test('a hung transaction is aborted, and a late completion does not report success',async()=>{
 let tx,notify,aborts=0;const created=new Promise(resolve=>notify=resolve),db={objectStoreNames:{contains:()=>true},close(){},transaction(){tx={objectStore(){return {keyPath:'adminId',add(){}}},abort(){aborts++}};notify();return tx}},indexedDB={open(){const request={result:db};queueMicrotask(()=>request.onsuccess());return request}},journal=await openRoundRecoveryJournal({...opts,indexedDB});let succeeded=false;const result=journal.reserve(draft).then(()=>{succeeded=true});await created;await assert.rejects(watched(result),/Round recovery unavailable/);assert.equal(aborts,1);tx.oncomplete();await new Promise(r=>setImmediate(r));assert.equal(succeeded,false);journal.close();
});
test('a timed-out digest cannot start a late reservation transaction',async()=>{
 const indexedDB=new IDBFactory();let notify,finish;const started=new Promise(resolve=>notify=resolve),cryptoApi={randomUUID:()=>webcrypto.randomUUID(),subtle:{digest(algorithm,data){notify();return new Promise(resolve=>finish=()=>resolve(webcrypto.subtle.digest(algorithm,data)))}}},journal=await openRoundRecoveryJournal({indexedDB,cryptoApi,timeoutMs:20}),result=journal.reserve(draft);await started;await assert.rejects(watched(result),/Round recovery unavailable/);finish();await new Promise(r=>setImmediate(r));assert.equal(await journal.inspect(draft.adminId),null);journal.close();
});
test('a late release callback cannot delete after its transaction timed out',async()=>{
 const idb=new IDBFactory(),real=await openRoundRecoveryJournal({indexedDB:idb,cryptoApi:webcrypto}),capture=await real.reserve(draft);real.close();const db=await new Promise((resolve,reject)=>{const r=idb.open('game9k-funding-round-recovery-draft-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=reject});const record=await new Promise((resolve,reject)=>{const tx=db.transaction('pending','readonly'),r=tx.objectStore('pending').get(draft.adminId);r.onsuccess=()=>resolve(r.result);r.onerror=reject});db.close();
 let tx,request,notify,deletes=0,aborts=0;const created=new Promise(resolve=>notify=resolve),mockDb={objectStoreNames:{contains:()=>true},close(){},transaction(){tx={objectStore(){return {keyPath:'adminId',get(){request={result:record,transaction:tx};notify();return request},delete(){deletes++}}},abort(){aborts++}};return tx}},mock={open(){const r={result:mockDb};queueMicrotask(()=>r.onsuccess());return r}},journal=await openRoundRecoveryJournal({...opts,indexedDB:mock}),result=journal.release(capture);await created;await assert.rejects(watched(result),/Round recovery unavailable/);assert.equal(aborts,1);request.onsuccess();tx.oncomplete();await new Promise(r=>setImmediate(r));assert.equal(deletes,0);journal.close();
});
test('invalid deadline settings fail closed',async()=>{
 for(const timeoutMs of [0,-1,NaN,Infinity,1.5,120001])await assert.rejects(openRoundRecoveryJournal({indexedDB:new IDBFactory(),cryptoApi:webcrypto,timeoutMs}),/Round recovery unavailable/);
});
test('a rejected open tolerates late errors and closes a late database',async()=>{
 let request,closed=0;const opening=openRoundRecoveryJournal({...opts,indexedDB:{open(){request={};return request}}});await assert.rejects(watched(opening),/Round recovery unavailable/);assert.doesNotThrow(()=>request.onerror());request.result={close(){closed++}};request.onsuccess();assert.equal(closed,1);
});
test('closing while a digest is pending rejects promptly without starting storage',async()=>{
 let finish,count=0;const base=new IDBFactory(),idb={open(...args){count++;return base.open(...args)}},cryptoApi={randomUUID:()=>webcrypto.randomUUID(),subtle:{digest:()=>new Promise(resolve=>finish=resolve)}},journal=await openRoundRecoveryJournal({indexedDB:idb,cryptoApi,timeoutMs:1000}),pending=journal.reserve(draft);while(!finish)await new Promise(resolve=>setImmediate(resolve));journal.close();await assert.rejects(watched(pending),/Round recovery unavailable/);finish(new Uint8Array(32).buffer);await new Promise(resolve=>setImmediate(resolve));assert.equal(count,1);
});
