'use strict';
// Local-only integration: fictional storage and transport, no external requests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const {observeStudioSession}=require('../lib/studio-auth-observer');
const user={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'fictional@example.invalid',user_metadata:{name:'Fictional'}};
const token=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
function localClient(){
 const data=new Map();let requests=0,failReads=false;
 const storage={getItem:async key=>{if(failReads)throw Error('fictional storage failure');return data.get(key)??null},setItem:async(key,value)=>{data.set(key,value)},removeItem:async key=>{data.delete(key)}};
 const fetch=async (input,init)=>{requests++;const url=new URL(typeof input==='string'?input:input.url);assert.equal(url.origin,'https://project.invalid');assert.equal(url.pathname,'/auth/v1/token');assert.equal(init.method,'POST');return new Response(JSON.stringify({access_token:token,refresh_token:'fictional-refresh',token_type:'bearer',expires_in:3600,user}),{status:200,headers:{'content-type':'application/json'}})};
 const client=createClient('https://project.invalid','fictional',{auth:{storage,autoRefreshToken:false,detectSessionInUrl:false,persistSession:true},global:{fetch}});
 return {client,setFailReads:value=>{failReads=value},get requests(){return requests}};
}
test('real local Auth SDK null initial session and failed bootstrap recover on later sign-in',async()=>{
 const f=localClient(),sessions=[],errors=[],loads=[];
 // Hold a simulated failed bootstrap until the real SDK has emitted its null initial event.
 let rejectBootstrap,initialResolved,notify;const initial=new Promise(resolve=>{initialResolved=resolve}),errorSeen=new Promise(resolve=>{notify=resolve});
 const auth={onAuthStateChange:callback=>f.client.auth.onAuthStateChange((event,session)=>{callback(event,session);if(event==='INITIAL_SESSION')initialResolved(session)}),getSession:()=>new Promise((_,reject)=>{rejectBootstrap=reject})};
 const stop=observeStudioSession({auth,onSession:user=>sessions.push(user),onError:error=>{errors.push(error.message);notify()},load:user=>loads.push(user),timeoutMs:1000});
 try{
  assert.equal(await initial,null);assert.deepEqual(sessions,[]);rejectBootstrap(Error('fictional bootstrap failure'));await errorSeen;assert.deepEqual(errors,['fictional bootstrap failure']);assert.deepEqual(sessions,[]);
  const result=await f.client.auth.signInWithPassword({email:'fictional@example.invalid',password:'fictional'});assert.equal(result.error,null);assert.equal(result.data.user.id,user.id);
  await new Promise(resolve=>setTimeout(resolve,0));assert.equal(sessions.at(-1).id,user.id);assert.equal(loads.at(-1).id,user.id);assert.equal(f.requests,1);
 }finally{stop()}
});

test('real SDK getSession reports a post-initialization storage read failure',async()=>{
 const f=localClient(),sessions=[],errors=[];let initialResolved,releaseRead,notify;
 const initial=new Promise(resolve=>{initialResolved=resolve}),allowRead=new Promise(resolve=>{releaseRead=resolve}),errorSeen=new Promise(resolve=>{notify=resolve});
 const auth={onAuthStateChange:callback=>f.client.auth.onAuthStateChange((event,session)=>{callback(event,session);if(event==='INITIAL_SESSION')initialResolved(session)}),getSession:async()=>{await allowRead;return f.client.auth.getSession()}};
 const stop=observeStudioSession({auth,onSession:value=>sessions.push(value),onError:error=>{errors.push(error.message);notify()},load:()=>{},timeoutMs:1000});
 try{
  assert.equal(await initial,null);await new Promise(resolve=>setImmediate(resolve));f.setFailReads(true);releaseRead();await errorSeen;
  assert.deepEqual(errors,['fictional storage failure']);assert.deepEqual(sessions,[]);f.setFailReads(false);
  const result=await f.client.auth.signInWithPassword({email:'fictional@example.invalid',password:'fictional'});assert.equal(result.error,null);assert.equal(sessions.at(-1).id,user.id);assert.equal(f.requests,1);
 }finally{f.setFailReads(false);stop()}
});
test('real SDK bootstrap accepts a genuine empty session and later sign-in',async()=>{
 const f=localClient(),sessions=[];let initialDone;const initial=new Promise(resolve=>{initialDone=resolve});
 const stop=observeStudioSession({auth:f.client.auth,onSession:value=>{sessions.push(value);if(value===null)initialDone()},onError:()=>assert.fail('unexpected session error'),load:()=>{},timeoutMs:1000});
 try{
  await initial;assert.deepEqual(sessions,[null]);const result=await f.client.auth.signInWithPassword({email:'fictional@example.invalid',password:'fictional'});assert.equal(result.error,null);assert.equal(sessions.at(-1).id,user.id);assert.equal(f.requests,1);
 }finally{stop()}
});
test('real SDK bootstrap restores a persisted session before a delayed initial event',async()=>{
 const f=localClient();const login=await f.client.auth.signInWithPassword({email:'fictional@example.invalid',password:'fictional'});assert.equal(login.error,null);
 const sessions=[],errors=[],loads=[];let held,initialSeen,resolveSession;
 const initial=new Promise(resolve=>{initialSeen=resolve}),restored=new Promise(resolve=>{resolveSession=resolve});
 const auth={onAuthStateChange:callback=>f.client.auth.onAuthStateChange((event,session)=>{if(event==='INITIAL_SESSION'){held=()=>callback(event,session);initialSeen();return}callback(event,session)}),getSession:()=>f.client.auth.getSession()};
 const stop=observeStudioSession({auth,onSession:value=>{sessions.push(value);resolveSession()},onError:error=>errors.push(error),load:value=>loads.push(value),timeoutMs:1000});
 try{
  await Promise.all([restored,initial]);assert.equal(sessions.length,1);assert.equal(sessions[0].id,user.id);assert.equal(errors.length,0);held();
  await new Promise(resolve=>setTimeout(resolve,0));assert.equal(sessions.length,1);assert.equal(loads.at(-1).id,user.id);assert.equal(f.requests,1);
 }finally{stop()}
});
