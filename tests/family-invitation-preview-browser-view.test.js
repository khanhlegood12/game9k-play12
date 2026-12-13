'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createFamilyInvitationPreviewBrowserView}=require('../lib/family-invitation-preview-browser-view');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',version='33333333-3333-4333-8333-333333333333',nickVersion='44444444-4444-4444-8444-444444444444',code='a'.repeat(64);
function target(){const events=new Map();return {addEventListener(type,fn){if(!events.has(type))events.set(type,new Set());events.get(type).add(fn)},removeEventListener(type,fn){events.get(type)?.delete(fn)},emit(type){for(const fn of [...(events.get(type)||[])])fn()},count(){return [...events.values()].reduce((n,s)=>n+s.size,0)}}}
function setup(){
 const win=target(),doc=Object.assign(target(),{visibilityState:'visible'}),nav={onLine:true};let reads=0,requests=0,stops=0;
 const context={getContext:()=>({enabled:true,userId:user,epoch,revision:1}),subscribe:()=>()=>stops++};
 const h={read:null};const client={from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({abortSignal:async()=>{reads++;return {data:{user_id:user,progress_epoch:epoch,invitation_version:version}}}})})})}),rpc:()=>({abortSignal:signal=>{requests++;return h.read?h.read(signal):Promise.resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}]})}})};
 return Object.assign(h,{win,doc,nav,options:{window:win,document:doc,navigator:nav,client,context},counts:()=>({reads,requests,stops})});
}
async function show(view){assert.equal(await view.preview(code),true);assert.equal(view.getSnapshot().nickname,'Sample')}
test('lifecycle transitions hide preview and returning never automatically fetches or displays it',async()=>{
 for(const [obj,hide,restore] of [['doc','visibilitychange','visibilitychange'],['doc','freeze','resume'],['win','pagehide','pageshow'],['win','offline','online']]){
  const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);await show(v);let notices=0;v.subscribe(()=>notices++);
  if(hide==='visibilitychange')h.doc.visibilityState='hidden';if(hide==='offline')h.nav.onLine=false;h[obj].emit(hide);
  assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.equal(await v.preview(code),false);assert.ok(notices>0);
  if(restore==='visibilitychange')h.doc.visibilityState='visible';if(restore==='online')h.nav.onLine=true;h[obj].emit(restore);
  assert.deepEqual(v.getSnapshot(),{status:'hidden'});assert.equal(h.counts().requests,1);await show(v);assert.equal(h.counts().requests,2);
  v.dispose();assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);assert.equal(h.counts().stops,1);assert.deepEqual(v.getSnapshot(),{status:'hidden'});
 }
});
test('pagehide discards late data even if RPC ignores abort',async()=>{
 const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);let resolve,signal;h.read=s=>{signal=s;return new Promise(r=>resolve=r)};
 const pending=v.preview(code);await new Promise(r=>setImmediate(r));h.win.emit('pagehide');assert.equal(signal.aborted,true);h.win.emit('pageshow');resolve({data:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nickVersion,expires_at:'2030-01-01T00:00:00Z'}]});assert.equal(await pending,false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
});
test('silent hidden/offline states and lifecycle transition reentrancy fail closed',async()=>{
 const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);await show(v);h.doc.visibilityState='hidden';assert.deepEqual(v.getSnapshot(),{status:'hidden'});h.doc.visibilityState='visible';assert.deepEqual(v.getSnapshot(),{status:'hidden'});
 h.nav.onLine=false;assert.equal(await v.preview(code),false);h.nav.onLine=true;await show(v);
 let attempt;v.subscribe(()=>{attempt=v.preview(code)});h.win.emit('pageshow');assert.equal(await attempt,false);assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
});
test('failed event registration removes prior listeners and unsubscribes context',()=>{
 const h=setup(),add=h.win.addEventListener;h.win.addEventListener=function(type,fn){if(type==='offline')throw Error('private');return add.call(this,type,fn)};
 assert.throws(()=>createFamilyInvitationPreviewBrowserView(h.options),/unavailable/);assert.equal(h.win.count(),0);assert.equal(h.doc.count(),0);assert.equal(h.counts().stops,1);assert.throws(()=>createFamilyInvitationPreviewBrowserView({}),/unavailable/);
});

test('confirmation is blocked while hidden and lifecycle interruption yields unknown',async()=>{
 const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);await show(v);let signal,resolve;h.read=s=>{signal=s;return new Promise(r=>resolve=r)};
 const pending=v.confirm(true);await new Promise(r=>setImmediate(r));h.win.emit('pagehide');assert.equal(signal.aborted,true);assert.deepEqual(await v.confirm(true),{status:'unavailable'});h.win.emit('pageshow');resolve({data:'66666666-6666-4666-8666-666666666666'});assert.deepEqual(await pending,{status:'unknown'});assert.deepEqual(v.getSnapshot(),{status:'hidden'});v.dispose();
});

test('silent hidden state at confirmation response preserves unknown marker until explicit fence',async()=>{
 const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);await show(v);let resolve;h.read=()=>new Promise(r=>resolve=r);const pending=v.confirm(true);await new Promise(r=>setImmediate(r));h.doc.visibilityState='hidden';resolve({data:'66666666-6666-4666-8666-666666666666'});assert.deepEqual(await pending,{status:'unknown'});assert.equal(v.hasUnknown(),false);assert.deepEqual(await v.reconcile(true),{status:'unavailable'});
 h.doc.visibilityState='visible';assert.equal(v.hasUnknown(),true);assert.equal(await v.preview(code),false);assert.deepEqual(await v.reconcile(false),{status:'unavailable'});h.read=()=>Promise.resolve({data:0});assert.deepEqual(await v.reconcile(true),{status:'fenced'});assert.equal(v.hasUnknown(),false);h.read=null;await show(v);v.dispose();
});
test('silent hidden state while fencing retains marker even when server response succeeds',async()=>{
 const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);await show(v);h.read=()=>Promise.resolve({error:{message:'lost'}});assert.deepEqual(await v.confirm(true),{status:'unknown'});assert.equal(v.hasUnknown(),true);
 let resolve;h.read=()=>new Promise(r=>resolve=r);const pending=v.reconcile(true);await new Promise(r=>setImmediate(r));h.doc.visibilityState='hidden';resolve({data:0});assert.deepEqual(await pending,{status:'unknown'});h.doc.visibilityState='visible';assert.equal(v.hasUnknown(),true);v.dispose();
});

test('manual fence after reload requires consent and foreground, and interruption is unknown',async()=>{
 const h=setup(),v=createFamilyInvitationPreviewBrowserView(h.options);h.read=()=>Promise.resolve({data:0});assert.deepEqual(await v.fencePrior(false),{status:'unavailable'});assert.equal(h.counts().requests,0);
 h.doc.visibilityState='hidden';assert.deepEqual(await v.fencePrior(true),{status:'unavailable'});assert.equal(h.counts().requests,0);h.doc.visibilityState='visible';
 let resolve;h.read=()=>new Promise(r=>resolve=r);const pending=v.fencePrior(true);h.win.emit('pagehide');resolve({data:0});assert.deepEqual(await pending,{status:'unknown'});h.win.emit('pageshow');assert.equal(v.hasUnknown(),true);h.read=()=>Promise.resolve({data:0});assert.deepEqual(await v.fencePrior(true),{status:'fenced'});assert.equal(v.hasUnknown(),false);v.dispose();
});
