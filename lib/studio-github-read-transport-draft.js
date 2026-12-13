'use strict';
// UNWIRED EXPERIMENT. Only fictional test callers use this read-only adapter.
// The caller must supply a short-lived installation token with appropriate
// permissions, authenticate/authorize the admin, fence the session and bound
// the whole operation separately. No GitHub object is created or changed.
const {TextDecoder}=require('node:util');
const maxResponse=36*1024*1024;
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',sha='[0-9a-f]{40}';
const prefix='/repos/khanhlegood2/giochi-playcombo';
const branchPattern=new RegExp(`^studio/submission-${uuid}$`);
const shaPattern=new RegExp(`^${sha}$`);
const route=new RegExp(`^${prefix}/(?:pulls/[1-9][0-9]{0,14}|git/ref/heads/main|git/ref/heads/studio/submission-${uuid}|git/commits/${sha}|compare/${sha}\\.\\.\\.${sha}|git/trees/${sha}\\?recursive=1|git/blobs/${sha})$`);
const listRoute=new RegExp(`^${prefix}/pulls\\?state=all&head=khanhlegood2:studio%2Fsubmission-${uuid}&base=main&per_page=100&page=1$`);
const fail=()=>{throw Error('GitHub evidence unavailable')};
function createGitHubReadTransportDraft({token,fetchImpl,timeoutMs=20000,maxBytes=maxResponse,signal}={}){
 if(typeof token!=='string'||!token||token.length>4096||!/^[\x21-\x7e]+$/.test(token)||(typeof fetchImpl!=='function'||fetchImpl===globalThis.fetch)||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>20000||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>maxResponse||(signal!==undefined&&!(signal instanceof AbortSignal)))fail();
 async function request(path,{allow404=false}={}){
  if(typeof path!=='string'||path.length>512||(!route.test(path)&&!listRoute.test(path))||signal?.aborted)fail();
  const url='https://api.github.com'+path,controller=new AbortController();let response,reader,timer;
  const cancel=()=>{try{if(reader&&typeof reader.cancel==='function')Promise.resolve(reader.cancel()).catch(()=>{});else if(response?.body&&!response.body.locked&&typeof response.body.cancel==='function')Promise.resolve(response.body.cancel()).catch(()=>{})}catch{}};
  const work=async()=>{
   try{
    if(controller.signal.aborted)fail();
    response=await fetchImpl(url,{method:'GET',headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${token}`,'X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:controller.signal});
    if(controller.signal.aborted||!response||response.redirected!==false||response.url!==url)fail();
    if(allow404&&response.status===404){cancel();return {missing:true}}
    if(response.status!==200||!response.body||typeof response.body.getReader!=='function')fail();
    const contentType=response.headers?.get('content-type')||'';if(!/^application\/(?:json|vnd\.github\+json)(?:\s*;|$)/i.test(contentType))fail();
    const rawLength=response.headers.get('content-length');if(rawLength!==null&&(!/^[0-9]+$/.test(rawLength)||Number(rawLength)>maxBytes))fail();
    const link=response.headers.get('link');reader=response.body.getReader();const chunks=[];let length=0;
    for(;;){const {done,value}=await reader.read();if(controller.signal.aborted)fail();if(done)break;if(!(value instanceof Uint8Array))fail();length+=value.byteLength;if(length>maxBytes)fail();chunks.push(value)}
    const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks.map(chunk=>Buffer.from(chunk)),length));return {missing:false,data:JSON.parse(text),link};
   }catch(error){cancel();throw error}finally{if(reader)try{reader.releaseLock()}catch{}}
  };
  let abortListener;
  try{
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();cancel();reject(Error('Timed out'))},timeoutMs)});
   const cancellation=signal&&new Promise((_,reject)=>{abortListener=()=>{controller.abort();cancel();reject(Error('Cancelled'))};signal.addEventListener('abort',abortListener,{once:true});if(signal.aborted)abortListener()});
   return await Promise.race(cancellation?[work(),deadline,cancellation]:[work(),deadline]);
  }catch{controller.abort();cancel();fail()}finally{clearTimeout(timer);if(abortListener)signal.removeEventListener('abort',abortListener)}
 }
 const get=async path=>{if(typeof path!=='string'||!route.test(path))fail();return (await request(path)).data};
 // A branch 404 is meaningful only after the same token has just read main.
 // GitHub can still mask authorization/repository errors; callers must treat
 // all later failures as inconclusive and must not assume creation succeeded.
 get.probeBranch=async branch=>{
  if(typeof branch!=='string'||!branchPattern.test(branch))fail();
  const main=await get(`${prefix}/git/ref/heads/main`);if(main?.ref!=='refs/heads/main'||main.object?.type!=='commit'||!shaPattern.test(main.object.sha||''))fail();
  const result=await request(`${prefix}/git/ref/heads/${branch}`,{allow404:true});if(result.missing)return {kind:'missing'};
  const ref=result.data;if(ref?.ref!==`refs/heads/${branch}`||ref.object?.type!=='commit'||!shaPattern.test(ref.object.sha||''))fail();return {kind:'found',ref};
 };
 // More than one PR or any pagination is ambiguous for this workflow. Do not
 // follow Link URLs and do not claim a partial page is a complete listing.
 get.listPulls=async ({branch,base}={})=>{
  if(typeof branch!=='string'||!branchPattern.test(branch)||base!=='main')fail();
  const path=`${prefix}/pulls?state=all&head=khanhlegood2:${encodeURIComponent(branch)}&base=main&per_page=100&page=1`;
  const {data,link}=await request(path);if(!Array.isArray(data)||data.length>100)fail();
  if(link!==null||data.length>1)return {complete:false,pulls:[]};
  return {complete:true,pulls:data};
 };
 return get;
}
module.exports={createGitHubReadTransportDraft};
