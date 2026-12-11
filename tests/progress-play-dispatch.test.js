const {test}=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto');
const {startGameAndTrack}=require('../lib/progress-play-dispatch');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333';
const gameUrl='https://example.invalid/game?variant=1';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function harness() {
 let context={enabled:true,userId:user,epoch,revision:1}, listener, removed=0; const sent=[]; let launches=0;
 const opts={gameUrl,cryptoApi:webcrypto,launch:()=>{launches++;return true},getContext:()=>context,
  subscribe:fn=>{listener=fn;return ()=>{removed++;listener=null}},send:async args=>{sent.push(args);return true}};
 return {opts,sent,get launches(){return launches},get removed(){return removed},setContext(value,notify=true){context=value;if(notify)listener?.()}};
}
test('game launch is immediate; optional result contains only hashed game identity',{timeout:5000},async()=>{
 const h=harness();const wait=deferred(),seen=deferred();h.opts.send=async args=>{h.sent.push(args);seen.resolve();return wait.promise};
 const {launchResult,tracking}=startGameAndTrack(h.opts);
 assert.equal(launchResult,true);assert.equal(h.launches,1);assert.equal(h.sent.length,0);
 await seen.promise;
 assert.equal(h.sent.length,1);const req=h.sent[0];
 assert.equal(req.gameKey,createHash('sha256').update(gameUrl).digest('hex'));
 assert.equal(req.expectedUserId,user);assert.equal(req.epoch,epoch);assert.ok(req.signal instanceof AbortSignal);
 assert.ok(!JSON.stringify(req).includes(gameUrl));wait.resolve(true);assert.equal(await tracking,'recorded');assert.equal(h.removed,1);
});
test('opt-out and missing context skip tracking and never block launch',async()=>{
 for(const c of [null,{enabled:false,userId:user,epoch,revision:1},{enabled:true,userId:user,epoch:'',revision:1}]) {
  const h=harness();h.setContext(c);const result=startGameAndTrack(h.opts);assert.equal(result.launchResult,true);assert.equal(await result.tracking,'skipped');assert.equal(h.sent.length,0);
 }
 const h=harness();h.opts.getContext=()=>{throw Error('bad session')};const r=startGameAndTrack(h.opts);assert.equal(r.launchResult,true);assert.equal(await r.tracking,'skipped');
});
test('session switches or opt-out before or during hashing prevent the send',async()=>{
 const h=harness(); const hashWait=deferred(),hashStarted=deferred();h.opts.cryptoApi={subtle:{digest:()=>{hashStarted.resolve();return hashWait.promise}}};
 const pending=startGameAndTrack(h.opts);await hashStarted.promise;
 h.setContext({enabled:true,userId:other,epoch,revision:2});hashWait.resolve(new Uint8Array(32).buffer);
 assert.equal(await pending.tracking,'cancelled');assert.equal(h.sent.length,0);assert.equal(h.removed,1);
 const h2=harness();const pending2=startGameAndTrack(h2.opts);h2.setContext({enabled:true,userId:user,epoch,revision:3},false);
 assert.equal(await pending2.tracking,'cancelled');assert.equal(h2.sent.length,0);
});
test('in-flight account change aborts request and suppresses a success result',{timeout:5000},async()=>{
 const h=harness();const wait=deferred(),seen=deferred();h.opts.send=async args=>{h.sent.push(args);seen.resolve();return wait.promise};
 const r=startGameAndTrack(h.opts);await seen.promise;
 h.setContext({enabled:false,userId:user,epoch,revision:2});assert.equal(h.sent[0].signal.aborted,true);wait.resolve(true);
 assert.equal(await r.tracking,'cancelled');assert.equal(h.removed,1);
});
test('recording, hashing and subscription failures are private and never stop play',async()=>{
 for(const modify of [h=>h.opts.send=async()=>{throw Error('sensitive')},h=>h.opts.cryptoApi={},h=>h.opts.subscribe=()=>{throw Error('sensitive')},h=>h.opts.subscribe=()=>null]) {
  const h=harness();modify(h);const r=startGameAndTrack(h.opts);assert.equal(r.launchResult,true);assert.equal(await r.tracking,'unavailable');
 }
 const h=harness();h.opts.send=async()=>false;assert.equal(await startGameAndTrack(h.opts).tracking,'not-awarded');
 const bad=harness();bad.opts.launch=()=>{throw Error('launch failed')};assert.throws(()=>startGameAndTrack(bad.opts),/launch failed/);assert.equal(bad.sent.length,0);
});

test('invalidation stops waiting on hashing or sending even when it ignores abort',{timeout:3000},async()=>{
 const h=harness(),hash=deferred(),hashStarted=deferred();h.opts.cryptoApi={subtle:{digest:()=>{hashStarted.resolve();return hash.promise}}};
 const started=startGameAndTrack(h.opts);await hashStarted.promise;h.setContext(null);
 assert.equal(await started.tracking,'cancelled');assert.equal(h.removed,1);assert.equal(h.sent.length,0);
 hash.resolve(new Uint8Array(32).buffer);await new Promise(r=>setImmediate(r));assert.equal(h.sent.length,0);
 const otherH=harness(),sent=deferred(),seen=deferred();otherH.opts.send=args=>{otherH.sent.push(args);seen.resolve();return sent.promise};
 const running=startGameAndTrack(otherH.opts);await seen.promise;otherH.setContext(null);
 assert.equal(await running.tracking,'cancelled');assert.equal(otherH.removed,1);assert.equal(otherH.sent[0].signal.aborted,true);
 sent.resolve(true);await new Promise(r=>setImmediate(r));assert.equal(otherH.sent.length,1);
});
test('context is rechecked immediately before the deferred send',async()=>{
 const h=harness();let reads=0;const original=h.opts.getContext;
 h.opts.getContext=()=>{reads++;if(reads===4)h.setContext({enabled:true,userId:other,epoch,revision:2},false);return original()};
 const result=await startGameAndTrack(h.opts).tracking;assert.equal(result,'cancelled');assert.equal(h.sent.length,0);
});

test('only an explicit synchronous launch signal permits participation bookkeeping',async()=>{
 for(const value of [false,undefined,null,0,1,'opened',{},Promise.resolve(true)]){
  const h=harness();let subscriptions=0,hashes=0;h.opts.launch=()=>value;h.opts.subscribe=()=>{subscriptions++;return ()=>{}};h.opts.cryptoApi={subtle:{digest:()=>{hashes++;return new Uint8Array(32).buffer}}};
  const result=startGameAndTrack(h.opts);assert.equal(result.launchResult,value);assert.equal(await result.tracking,'skipped');assert.equal(subscriptions,0);assert.equal(hashes,0);assert.equal(h.sent.length,0);
 }
 const h=harness(),rejected=Promise.reject(Error('fictional launch failure'));rejected.catch(()=>{});h.opts.launch=()=>rejected;const result=startGameAndTrack(h.opts);assert.equal(await result.tracking,'skipped');await assert.rejects(result.launchResult,/fictional launch failure/);assert.equal(h.sent.length,0);
});

test('malformed game identity or a broken digest does not dispatch a participation request',async()=>{
 for(const configure of [h=>{h.opts.gameUrl='https://example.invalid/a\nb'},h=>{h.opts.cryptoApi={subtle:{digest:async()=>new ArrayBuffer(31)}}}]){
  const h=harness();configure(h);assert.equal(await startGameAndTrack(h.opts).tracking,'unavailable');assert.equal(h.sent.length,0);
 }
});

test('context snapshots validate primitive values actually captured for tracking',async()=>{
 for(const patch of [{userId:{toString:()=>user}},{epoch:{toString:()=>epoch}},{revision:'1'}]){
  const h=harness();h.setContext({enabled:true,userId:user,epoch,revision:1,...patch});const run=startGameAndTrack(h.opts);assert.equal(run.launchResult,true);assert.equal(await run.tracking,'skipped');assert.equal(h.sent.length,0);
 }
 // A getter that changes on subsequent reads must not replace a validated ID
 // with a different value in the captured snapshot.
 const h=harness();let idReads=0;h.opts.getContext=()=>({enabled:true,get userId(){idReads++;return idReads===1?user:other},epoch,revision:1});
 const run=startGameAndTrack(h.opts);assert.equal(await run.tracking,'cancelled');assert.equal(h.sent.length,0);
 // If a getter throws, gameplay remains available and tracking is skipped.
 const broken=harness();broken.opts.getContext=()=>({enabled:true,get userId(){throw Error('private')},epoch,revision:1});
 const result=startGameAndTrack(broken.opts);assert.equal(result.launchResult,true);assert.equal(await result.tracking,'skipped');assert.equal(broken.sent.length,0);
});
