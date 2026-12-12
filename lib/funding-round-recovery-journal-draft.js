'use strict';
// Isolated experiment only: not connected to the app, auth, dispatch or SQL.
const {captureRoundRequest}=require('./funding-round-once-draft');
const DB='game9k-funding-round-recovery-draft-v1',STORE='pending';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DIGEST=/^[0-9a-f]{64}$/;
const invalid=()=>Error('Round recovery unavailable');
function adminKey(value){if(typeof value!=='string'||!UUID.test(value.toLowerCase()))throw invalid();return value.toLowerCase()}
function parse(row,adminId){
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='adminId,digest,requestId,schema'||row.schema!==1||row.adminId!==adminId||typeof row.requestId!=='string'||!UUID.test(row.requestId)||typeof row.digest!=='string'||!DIGEST.test(row.digest))throw invalid();
 return Object.freeze({schema:1,adminId:row.adminId,requestId:row.requestId,digest:row.digest});
}
function same(a,b){return !!a&&!!b&&a.adminId===b.adminId&&a.requestId===b.requestId&&a.digest===b.digest&&a.schema===b.schema}
// Hash the exact serialized tuple, salted with its random request ID. This is
// not encryption: someone with storage access can still guess content offline.
async function fingerprint(cryptoApi,c){
 const tuple=['funding-round-request-v1',c.adminId,c.requestId,c.studioName,c.gameTitle,c.version,c.description,c.status];
 const hash=await cryptoApi.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(tuple)));
 const bytes=new Uint8Array(hash);if(bytes.length!==32)throw invalid();
 return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
}
/**
 * One pending request per admin in same-origin IndexedDB; no auth tokens or
 * payload text are stored. Not secure against XSS, storage tampering, offline
 * guessing, eviction, profile deletion, other browsers or database restore.
 * It cannot atomically coordinate local storage and an RPC; the host must
 * authenticate, enforce identity epochs, serialize dispatch, obtain consent,
 * and avoid clearing a request that could still commit. Never auto-retry.
 */
function openRoundRecoveryJournal({indexedDB=globalThis.indexedDB,cryptoApi=globalThis.crypto,timeoutMs=10000}={}){
 return new Promise((resolve,reject)=>{
  try{if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000||!indexedDB||typeof indexedDB.open!=='function'||!cryptoApi||typeof cryptoApi.randomUUID!=='function'||!cryptoApi.subtle||typeof cryptoApi.subtle.digest!=='function'||typeof TextEncoder!=='function')throw invalid()}catch{reject(invalid());return}
  let open,settled=false,openTimer;const fail=()=>{if(!settled){settled=true;clearTimeout(openTimer);reject(invalid())}};
  try{open=indexedDB.open(DB,1);openTimer=setTimeout(fail,timeoutMs)}catch{fail();return}
  open.onupgradeneeded=()=>{if(settled){try{open.transaction.abort()}catch{};return}try{const db=open.result;if(db.objectStoreNames.contains(STORE))throw invalid();db.createObjectStore(STORE,{keyPath:'adminId'})}catch{try{open.transaction.abort()}catch{};fail()}};
  open.onerror=fail;open.onblocked=fail;
  open.onsuccess=()=>{
   const db=open.result;if(settled){try{db.close()}catch{};return}settled=true;clearTimeout(openTimer);
   try{if(!db.objectStoreNames.contains(STORE))throw invalid()}catch{try{db.close()}catch{};reject(invalid());return}
   let closed=false;const active=new Set();
   function close(){if(!closed){closed=true;for(const cancel of [...active])cancel();db.close()}}
   db.onversionchange=close;
   // A late digest must not continue on to an IndexedDB transaction.
   function boundedFingerprint(c){return new Promise((done,no)=>{
    if(closed){no(invalid());return}let finished=false,timer;
    function finish(ok,value){if(finished)return;finished=true;clearTimeout(timer);active.delete(cancel);if(ok&&!closed)done(value);else no(invalid())}
    function cancel(){finish(false)}
    active.add(cancel);timer=setTimeout(cancel,timeoutMs);
    Promise.resolve().then(()=>{if(!finished)return fingerprint(cryptoApi,c)}).then(value=>finish(true,value),()=>finish(false));
   })}
   function transact(mode,work){return new Promise((done,no)=>{
    if(closed){no(invalid());return}let tx,result,finished=false,timer;
    function finish(ok){if(finished)return;finished=true;clearTimeout(timer);active.delete(cancel);if(ok&&!closed)done(result);else no(invalid())}
    function cancel(){try{tx?.abort()}catch{};finish(false)}
    active.add(cancel);timer=setTimeout(cancel,timeoutMs);
    try{tx=db.transaction(STORE,mode);const store=tx.objectStore(STORE);if(store.keyPath!=='adminId')throw invalid();work(store,v=>{result=v},()=>!finished&&!closed)}catch{cancel();return}
    tx.oncomplete=()=>finish(true);tx.onabort=()=>finish(false);tx.onerror=()=>{};
   })}
   async function readRaw(adminId){return transact('readonly',(store,set,live)=>{const request=store.get(adminId);request.onsuccess=()=>{if(!live())return;try{set(request.result===undefined?null:parse(request.result,adminId))}catch{try{request.transaction.abort()}catch{}}}})}
   resolve(Object.freeze({
    async reserve(value){try{
     const requestId=cryptoApi.randomUUID(),capture=captureRoundRequest({...value,requestId}),digest=await boundedFingerprint(capture);
     const record={schema:1,adminId:capture.adminId,requestId:capture.requestId,digest};
     await transact('readwrite',store=>{store.add(record)});return capture;
    }catch{throw invalid()}},
    async inspect(adminId){try{const id=adminKey(adminId),row=await readRaw(id);return row?Object.freeze({adminId:row.adminId,requestId:row.requestId}):null}catch{throw invalid()}},
    async match(value){try{
     const id=adminKey(value?.adminId),first=await readRaw(id);if(!first)return {status:'missing'};
     const capture=captureRoundRequest({...value,adminId:id,requestId:first.requestId}),digest=await boundedFingerprint(capture);
     const latest=await readRaw(id);if(!same(first,latest))return {status:'changed'};
     return digest===first.digest?{status:'matched',capture}:{status:'mismatch'};
    }catch{throw invalid()}},
    // The host must decide when release is safe; a local observation cannot
    // prove that an earlier dispatched write won't complete after release.
    async release(value){try{
     const capture=captureRoundRequest(value),digest=await boundedFingerprint(capture);
     return await transact('readwrite',(store,set,live)=>{const request=store.get(capture.adminId);request.onsuccess=()=>{if(!live())return;try{if(request.result===undefined){set(false);return}const actual=parse(request.result,capture.adminId);if(actual.requestId!==capture.requestId||actual.digest!==digest){set(false);return}store.delete(capture.adminId);set(true)}catch{try{request.transaction.abort()}catch{}}}});
    }catch{throw invalid()}},
    close
   }));
  };
 });
}
module.exports={openRoundRecoveryJournal};
