'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createFamilyInvitationPreviewView}=require('../lib/family-invitation-preview-view');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',nickVersion='55555555-5555-4555-8555-555555555555',code='a'.repeat(64);
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function harness(){
 let state={enabled:true,userId:user,epoch,revision:1},time=100,id=0,stops=0;const listeners=new Set(),timers=new Map(),calls=[];
 const context={getContext:()=>state,subscribe:fn=>{listeners.add(fn);return ()=>{listeners.delete(fn);stops++}}};
 const h={profile:null,read:null};
 const client={from:table=>{assert.equal(table,'game9k_progress_profiles');return {select:fields=>{assert.equal(fields,'user_id,progress_epoch,invitation_version');return {eq:(key,val)=>{assert.equal(key,'user_id');assert.equal(val,user);return {maybeSingle:()=>({abortSignal:signal=>h.profile?h.profile(signal):Promise.resolve({data:{user_id:user,progress_epoch:epoch,invitation_version:version}})})}}}}}},rpc:(name,args)=>({abortSignal:signal=>{calls.push({name,args,signal});return h.read?h.read(signal):Promise.resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}]})}})};
 return Object.assign(h,{options:{context,client,now:()=>time,setTimer:(fn,ms)=>{const n=++id;timers.set(n,{fn,ms});return n},clearTimer:n=>timers.delete(n)},calls,setState:x=>state=x,emit:()=>{for(const fn of [...listeners])fn()},advance:x=>time+=x,fire:()=>{for(const [id,t] of [...timers]){timers.delete(id);t.fn()}},getStops:()=>stops,timers});
}
test('preview exposes only display fields and expires without retaining bearer code',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);let notifications=0;v.subscribe(()=>notifications++);
 assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.equal(await v.preview(code),true);assert.deepEqual(v.getSnapshot(),{status:'ready',role:'parent',nickname:'Sample',expiresAt:'2030-01-01T00:00:00Z'});
 assert.deepEqual(h.calls[0].args,{p_code:code,p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});assert.equal(JSON.stringify(v.getSnapshot()).includes(code),false);
 h.advance(10000);assert.deepEqual(v.getSnapshot(),{status:'hidden'});h.fire();assert.ok(notifications>1);v.dispose();assert.equal(h.getStops(),1);assert.equal(h.timers.size,0);
});
test('session or lifecycle invalidation discards delayed results even if transport ignores abort',async()=>{
 for(const change of ['auth','manual','dispose']){
  const h=harness(),d=deferred();h.read=()=>d.promise;const v=createFamilyInvitationPreviewView(h.options);const pending=v.preview(code);await new Promise(r=>setImmediate(r));
  if(change==='auth'){h.setState({enabled:true,userId:other,epoch,revision:2});h.emit()}else if(change==='manual')v.invalidate();else v.dispose();
  assert.equal(h.calls[0].signal.aborted,true);assert.deepEqual(v.getSnapshot(),{status:'hidden'});d.resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}]});assert.equal(await pending,false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
 }
});
test('newer previews supersede older ones and malformed profiles never invoke RPC',async()=>{
 const h=harness(),d=deferred();h.read=()=>d.promise;const v=createFamilyInvitationPreviewView(h.options);const first=v.preview(code);await new Promise(r=>setImmediate(r));h.read=null;assert.equal(await v.preview('b'.repeat(64)),true);d.resolve({data:[]});assert.equal(await first,false);assert.equal(v.getSnapshot().status,'ready');
 h.profile=()=>Promise.resolve({data:{user_id:other,progress_epoch:epoch,invitation_version:version}});assert.equal(await v.preview(code),false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.equal(h.calls.length,2);v.dispose();
});
test('silent context changes, elapsed work, invalid inputs and timer failures fail closed',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview('bad'),false);assert.equal(await v.preview(code),true);h.setState({enabled:true,userId:user,epoch,revision:2});assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
 const x=harness(),d=deferred();x.read=()=>d.promise;const w=createFamilyInvitationPreviewView(x.options);const pending=w.preview(code);await new Promise(r=>setImmediate(r));x.advance(10000);d.resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}]});assert.equal(await pending,false);assert.deepEqual(w.getSnapshot(),{status:'hidden'});w.dispose();
 const y=harness();y.options.setTimer=()=>{throw Error('private')};const broken=createFamilyInvitationPreviewView(y.options);assert.equal(await broken.preview(code),false);assert.deepEqual(broken.getSnapshot(),{status:'hidden'});broken.dispose();
});

test('real Supabase builders request only own profile and send captured state in RPC body',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),method:opts.method,body:opts.body&&JSON.parse(opts.body)});if(String(url).includes('/game9k_progress_profiles'))return Response.json({user_id:user,progress_epoch:epoch,invitation_version:version});return Response.json([{creator_role:'player',creator_nickname:'Player',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}])}}});
 const h=harness();h.options.client=client;const v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);
 const profile=new URL(seen[0].url);assert.equal(profile.searchParams.get('select'),'user_id,progress_epoch,invitation_version');assert.equal(profile.searchParams.get('user_id'),`eq.${user}`);assert.equal(new URL(seen[1].url).pathname,'/rest/v1/rpc/game9k_preview_family_invite');assert.equal(seen[1].url.includes(code),false);assert.deepEqual(seen[1].body,{p_code:code,p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});v.dispose();
});

test('invitation expiry bounds local display and delayed responses cannot revive it',async()=>{
 const h=harness();let wall=Date.parse('2029-12-31T23:59:57Z');h.options.wallNow=()=>wall;const v=createFamilyInvitationPreviewView(h.options);
 assert.equal(await v.preview(code),true);assert.equal([...h.timers.values()][0].ms,3000);h.advance(2999);wall+=2999;assert.equal(v.getSnapshot().status,'ready');h.advance(1);wall+=1;assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
 const x=harness();x.options.wallNow=()=>Date.parse('2030-01-01T00:00:00Z');const expired=createFamilyInvitationPreviewView(x.options);assert.equal(await expired.preview(code),false);assert.deepEqual(expired.getSnapshot(),{status:'hidden'});expired.dispose();
 const y=harness(),d=deferred();let clock=Date.parse('2029-12-31T23:59:59Z');y.options.wallNow=()=>clock;y.read=()=>d.promise;const late=createFamilyInvitationPreviewView(y.options);const pending=late.preview(code);await new Promise(r=>setImmediate(r));clock+=1000;d.resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}]});assert.equal(await pending,false);assert.deepEqual(late.getSnapshot(),{status:'hidden'});late.dispose();
});
test('clock errors, rollback and jumps forward hide preview without waiting for timers',async()=>{
 for(const value of [NaN,Infinity,Date.parse('2029-12-31T23:59:58Z'),Date.parse('2030-01-01T00:00:01Z')]){
  const h=harness();let wall=Date.parse('2029-12-31T23:59:59Z');h.options.wallNow=()=>wall;const v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);wall=value;assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
 }
 const h=harness();h.options.wallNow=()=>{throw Error('clock')};const v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
});

test('expiry timer clears visible data and notifies subscribers',async()=>{
 const h=harness();h.options.wallNow=()=>Date.parse('2029-12-31T23:59:59Z');const v=createFamilyInvitationPreviewView(h.options);let notices=0;v.subscribe(()=>notices++);assert.equal(await v.preview(code),true);const before=notices;h.fire();assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.ok(notices>before);v.dispose();
});

test('confirmation consumes the preview and sends only the captured invitation after explicit consent',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.deepEqual(await v.confirm(true),{status:'unavailable'});assert.equal(await v.preview(code),true);assert.deepEqual(await v.confirm(false),{status:'unavailable'});assert.equal(v.getSnapshot().status,'ready');
 h.read=()=>Promise.resolve({data:'66666666-6666-4666-8666-666666666666'});assert.deepEqual(await v.confirm(true),{status:'accepted'});assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.equal(h.calls.length,2);assert.equal(h.calls[1].name,'game9k_accept_family_invite');assert.deepEqual(h.calls[1].args,{p_code:code,p_expected_role:'parent',p_expected_nickname:'Sample',p_confirm_sharing:true,p_expected_user_id:user,p_progress_epoch:epoch,p_expected_nickname_version:nickVersion,p_recipient_invitation_version:version});assert.deepEqual(await v.confirm(true),{status:'unavailable'});v.dispose();
});
test('concurrent confirmations, stale context and lost responses never claim acceptance or retry',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);let resolve;h.read=()=>new Promise(r=>resolve=r);const pending=v.confirm(true);assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.deepEqual(await v.confirm(true),{status:'unavailable'});assert.equal(await v.preview(code),false);
 h.setState({enabled:true,userId:other,epoch,revision:2});h.emit();resolve({data:'66666666-6666-4666-8666-666666666666'});assert.deepEqual(await pending,{status:'unknown'});assert.equal(h.calls.length,2);v.dispose();
 const x=harness(),w=createFamilyInvitationPreviewView(x.options);assert.equal(await w.preview(code),true);x.read=()=>Promise.resolve({data:null,error:{message:'lost'}});assert.deepEqual(await w.confirm(true),{status:'unknown'});assert.deepEqual(w.getSnapshot(),{status:'hidden'});assert.equal(x.calls.length,2);assert.deepEqual(await w.confirm(true),{status:'unavailable'});w.dispose();
});
test('expired preview or reentrant invalidation cannot dispatch confirmation',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);h.advance(10000);assert.deepEqual(await v.confirm(true),{status:'unavailable'});assert.equal(h.calls.length,1);v.dispose();
 const x=harness(),w=createFamilyInvitationPreviewView(x.options);assert.equal(await w.preview(code),true);w.subscribe(()=>{x.setState({enabled:true,userId:other,epoch,revision:2})});assert.deepEqual(await w.confirm(true),{status:'unavailable'});assert.equal(x.calls.length,1);w.dispose();
});

test('preview expiring during reentrant confirmation notification is not dispatched',async()=>{
 const h=harness();let wall=Date.parse('2029-12-31T23:59:59Z');h.options.wallNow=()=>wall;const v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);v.subscribe(()=>{wall+=1000});assert.deepEqual(await v.confirm(true),{status:'unavailable'});assert.equal(h.calls.length,1);v.dispose();
});

test('unknown acceptance blocks new preview until explicit account-scoped fence succeeds',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);h.read=()=>Promise.resolve({data:null,error:{message:'lost'}});assert.deepEqual(await v.confirm(true),{status:'unknown'});assert.equal(v.hasUnknown(),true);assert.equal(await v.preview(code),false);assert.equal(h.calls.length,2);assert.deepEqual(await v.reconcile(false),{status:'unavailable'});
 h.read=()=>Promise.resolve({data:0});assert.deepEqual(await v.reconcile(true),{status:'fenced'});assert.equal(v.hasUnknown(),false);assert.deepEqual(h.calls[2].args,{p_expected_user_id:user,p_progress_epoch:epoch});assert.equal(h.calls[2].name,'game9k_fence_family_invites');h.read=null;assert.equal(await v.preview(code),true);v.dispose();
});
test('fence failure, overlapping calls or changed identity keep the uncertain marker',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);await v.preview(code);h.read=()=>Promise.resolve({data:null,error:{message:'lost'}});await v.confirm(true);h.setState({enabled:true,userId:other,epoch,revision:2});h.emit();assert.equal(v.hasUnknown(),false);assert.deepEqual(await v.reconcile(true),{status:'unavailable'});
 h.setState({enabled:true,userId:user,epoch,revision:3});h.emit();assert.equal(v.hasUnknown(),true);let resolve;h.read=()=>new Promise(r=>resolve=r);const pending=v.reconcile(true);assert.deepEqual(await v.reconcile(true),{status:'unavailable'});h.emit();resolve({data:0});assert.deepEqual(await pending,{status:'unknown'});assert.equal(v.hasUnknown(),true);assert.equal(await v.preview(code),false);
 h.read=()=>Promise.resolve({data:6});assert.deepEqual(await v.reconcile(true),{status:'unknown'});assert.equal(v.hasUnknown(),true);v.dispose();
});

test('dismissing a displayed preview is local only and makes confirmation unavailable',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),true);assert.equal(h.calls.length,1);v.invalidate();assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.deepEqual(await v.confirm(true),{status:'unavailable'});assert.equal(h.calls.length,1);assert.equal(h.timers.size,0);assert.equal(await v.preview(code),true);assert.equal(h.calls.length,2);v.dispose();
});

test('malformed expiration cannot expose a preview or permit confirmation',async()=>{
 const h=harness();h.read=()=>Promise.resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-02-30T00:00:00Z'}]});
 const v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.deepEqual(await v.confirm(true),{status:'unavailable'});assert.equal(h.calls.length,1);v.dispose();
});

test('invitation view does not read or display for a changing account snapshot',async()=>{
 const h=harness();let reads=0;h.options.context.getContext=()=>({enabled:true,get userId(){return ++reads===1?user:other},epoch,revision:1});
 const v=createFamilyInvitationPreviewView(h.options);assert.equal(await v.preview(code),false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.equal(h.calls.length,0);assert.deepEqual(await v.confirm(true),{status:'unavailable'});v.dispose();
});

test('manual recovery fences prior requests after a reload only with explicit consent',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);assert.equal(v.hasUnknown(),false);assert.deepEqual(await v.fencePrior(false),{status:'unavailable'});assert.equal(h.calls.length,0);
 h.read=()=>Promise.resolve({data:0});assert.deepEqual(await v.fencePrior(true),{status:'fenced'});assert.equal(v.hasUnknown(),false);assert.deepEqual(h.calls.map(c=>c.name),['game9k_fence_family_invites']);assert.deepEqual(h.calls[0].args,{p_expected_user_id:user,p_progress_epoch:epoch});v.dispose();
});
test('interrupted or malformed manual fence blocks previews until a later confirmed fence',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options),d=deferred();h.read=()=>d.promise;const pending=v.fencePrior(true);assert.equal(v.hasUnknown(),true);assert.equal(await v.preview(code),false);assert.deepEqual(await v.fencePrior(true),{status:'unavailable'});v.invalidate();d.resolve({data:0});assert.deepEqual(await pending,{status:'unknown'});assert.equal(v.hasUnknown(),true);
 h.read=()=>Promise.resolve({data:'0'});assert.deepEqual(await v.fencePrior(true),{status:'unknown'});assert.equal(v.hasUnknown(),true);h.read=()=>Promise.resolve({data:0});assert.deepEqual(await v.fencePrior(true),{status:'fenced'});assert.equal(v.hasUnknown(),false);v.dispose();
});
test('reentrant context change during manual fence cannot send the request',async()=>{
 const h=harness(),v=createFamilyInvitationPreviewView(h.options);let notices=0;v.subscribe(()=>{if(++notices===2){h.setState({enabled:true,userId:other,epoch,revision:2});h.emit()}});
 assert.deepEqual(await v.fencePrior(true),{status:'unknown'});assert.equal(h.calls.length,0);h.setState({enabled:true,userId:user,epoch,revision:3});h.emit();assert.equal(v.hasUnknown(),true);v.dispose();
});
