'use strict';
// Experimental lifecycle adapter; not wired to production UI.
const {createFamilyInvitationPreviewView}=require('./family-invitation-preview-view');
const HIDDEN=Object.freeze({status:'hidden'});
function createFamilyInvitationPreviewBrowserView({window:win,document:doc,navigator:nav,...options}={}){
 if(!win||typeof win.addEventListener!=='function'||typeof win.removeEventListener!=='function'||
    !doc||typeof doc.addEventListener!=='function'||typeof doc.removeEventListener!=='function'||
    !nav||typeof nav.onLine!=='boolean')throw Error('Browser invitation view unavailable');
 const registrations=[];
 let disposed=false,pageHidden=false,frozen=false,offline=nav.onLine===false,transitioning=false,announcing=false;
 // These events and navigator.onLine are hints, not proof of connectivity,
 // delivery of revocations or server-side consent.
 function eligible(){try{return !disposed&&!transitioning&&!pageHidden&&!frozen&&!offline&&nav.onLine!==false&&doc.visibilityState==='visible'}catch{return false}}
 const view=createFamilyInvitationPreviewView({...options,canUse:eligible});
 function transition(change){if(disposed)return;transitioning=true;try{change();view.invalidate()}finally{transitioning=false;announcing=true;try{view.notifyObservers()}finally{announcing=false}}}
 function listen(target,type,fn){target.addEventListener(type,fn);registrations.push([target,type,fn])}
 try{
  listen(doc,'visibilitychange',()=>transition(()=>{}));
  listen(doc,'freeze',()=>transition(()=>{frozen=true}));
  listen(doc,'resume',()=>transition(()=>{frozen=false}));
  listen(win,'pagehide',()=>transition(()=>{pageHidden=true}));
  listen(win,'pageshow',()=>transition(()=>{pageHidden=false}));
  listen(win,'offline',()=>transition(()=>{offline=true}));
  listen(win,'online',()=>transition(()=>{offline=false}));
 }catch{
  for(const [target,type,fn] of registrations.reverse())try{target.removeEventListener(type,fn)}catch{}
  view.dispose();throw Error('Browser invitation view unavailable');
 }
 function invalidate(){if(!disposed)view.invalidate()}
 async function preview(code){if(announcing)return false;if(!eligible()){invalidate();return false}const result=await view.preview(code);if(!eligible()){invalidate();return false}return result}
 async function confirm(confirmed){if(announcing)return {status:'unavailable'};if(!eligible())return {status:'unavailable'};const result=await view.confirm(confirmed);if(!eligible()){invalidate();return result.status==='unavailable'?result:{status:'unknown'}}return result}
 function hasUnknown(){return eligible()&&view.hasUnknown()}
 async function reconcile(confirmed){if(announcing)return {status:'unavailable'};if(!eligible())return {status:'unavailable'};const result=await view.reconcile(confirmed);if(!eligible()){invalidate();return result.status==='unavailable'?result:{status:'unknown'}}return result}
 async function fencePrior(confirmed){if(announcing)return {status:'unavailable'};if(!eligible())return {status:'unavailable'};const result=await view.fencePrior(confirmed);if(!eligible()){invalidate();return result.status==='unavailable'?result:{status:'unknown'}}return result}
 function getSnapshot(){if(!eligible()){invalidate();return HIDDEN}return view.getSnapshot()}
 function dispose(){if(disposed)return;disposed=true;for(const [target,type,fn] of registrations.reverse())try{target.removeEventListener(type,fn)}catch{}view.dispose()}
 return {preview,confirm,reconcile,fencePrior,hasUnknown,getSnapshot,subscribe:fn=>view.subscribe(fn),invalidate,dispose};
}
module.exports={createFamilyInvitationPreviewBrowserView};
