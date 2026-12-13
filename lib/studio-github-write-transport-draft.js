'use strict';
// UNWIRED EXPERIMENT. Only fictional tests may call this adapter. Caller must
// authenticate the admin, verify the DB claim, supply a least-privilege token,
// enforce an overall deadline and reconcile ambiguous responses. It never
// merges or closes a PR. Do not connect it to live GitHub without review.
const {TextDecoder}=require('node:util');
const {bodyFor}=require('./studio-github-create-pr-draft');
const prefix='/repos/khanhlegood2/giochi-playcombo',uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',hash=/^[0-9a-f]{40}$/;
const branch=new RegExp(`^studio/submission-(${uuid})$`),ref=new RegExp(`^refs/heads/studio/submission-${uuid}$`),message=new RegExp(`^Add studio game ${uuid} at review ${uuid}$`);
const allowed=new Set(['index.html','data/categories.json','data/translations.json','data/descriptions-en.json','data/descriptions-vi.json','data/descriptions-multilingual.json']);
const fail=()=>{throw Error('GitHub write outcome unavailable')};
function object(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null)}
function keys(x,expected){return object(x)&&JSON.stringify(Object.keys(x).sort())===JSON.stringify([...expected].sort())}
function validText(x,max){if(typeof x!=='string'||x.includes('\0'))return false;const b=Buffer.from(x,'utf8');return b.length<=max&&b.toString('utf8')===x}
function validateBody(text,id){
 if(typeof text!=='string'||text.length>64000)fail();
 const begin=/^## Studio submission\n\n(`{3,})json\n/.exec(text);if(!begin)fail();
 const ending=`\n${begin[1]}\n\nReview the full catalog changes before merging. Only publication makes the game and category public.`;
 if(!text.endsWith(ending))fail();let data;try{data=JSON.parse(text.slice(begin[0].length,-ending.length))}catch{fail()}
 const expected=['submission_id','review_revision','admin_id','studio_name','title','url','image','english','language','local_description','category_key','reviewed_category_name'];
 if(!keys(data,expected)||data.submission_id!==id)fail();
 const submission={id:data.submission_id,studio_name:data.studio_name,titolo:data.title,url:data.url,img:data.image,desc:data.english,categoria:data.category_key},details={review_revision:data.review_revision,language:data.language,local_description:data.local_description,reviewed_category_name:data.reviewed_category_name};
 if(bodyFor(submission,details,data.admin_id)!==text)fail();
}
function validate(path,payload){
 if(path===`${prefix}/git/trees`){
  if(!keys(payload,['base_tree','tree'])||!hash.test(payload.base_tree||'')||!Array.isArray(payload.tree)||payload.tree.length<2||payload.tree.length>5)fail();
  const seen=new Set();for(const e of payload.tree){if(!keys(e,['path','mode','type','content'])||!allowed.has(e.path)||seen.has(e.path)||e.mode!=='100644'||e.type!=='blob'||!validText(e.content,25*1024*1024))fail();seen.add(e.path)}
  if(!seen.has('index.html')||!seen.has('data/descriptions-en.json')||seen.has('data/categories.json')!==seen.has('data/translations.json')||(seen.has('data/descriptions-vi.json')&&seen.has('data/descriptions-multilingual.json')))fail();
 }else if(path===`${prefix}/git/commits`){
  if(!keys(payload,['message','tree','parents'])||typeof payload.message!=='string'||!message.test(payload.message)||!hash.test(payload.tree||'')||!Array.isArray(payload.parents)||payload.parents.length!==1||!hash.test(payload.parents[0]||''))fail();
 }else if(path===`${prefix}/git/refs`){
  if(!keys(payload,['ref','sha'])||typeof payload.ref!=='string'||!ref.test(payload.ref)||!hash.test(payload.sha||''))fail();
 }else if(path===`${prefix}/pulls`){
  if(!keys(payload,['title','head','base','body'])||typeof payload.head!=='string'||payload.base!=='main')fail();const match=branch.exec(payload.head);if(!match||payload.title!==`Game submission ${match[1]}`)fail();validateBody(payload.body,match[1]);
 }else fail();
}
function createGitHubWriteTransportDraft({token,fetchImpl,timeoutMs=20000,signal}={}){
 if(typeof token!=='string'||!token||token.length>4096||!/^[\x21-\x7e]+$/.test(token)||(typeof fetchImpl!=='function'||fetchImpl===globalThis.fetch)||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>20000||(signal!==undefined&&!(signal instanceof AbortSignal)))fail();
 return async function post(path,payload){
  if(signal?.aborted)fail();let encoded,stable;try{encoded=JSON.stringify(payload);if(typeof encoded!=='string'||Buffer.byteLength(encoded)>36*1024*1024)fail();stable=JSON.parse(encoded)}catch{fail()}try{validate(path,stable)}catch{fail()}
  const url='https://api.github.com'+path,controller=new AbortController();let response,reader,timer,abortListener;
  const cancel=()=>{try{if(reader&&typeof reader.cancel==='function')Promise.resolve(reader.cancel()).catch(()=>{});else if(response?.body&&!response.body.locked&&typeof response.body.cancel==='function')Promise.resolve(response.body.cancel()).catch(()=>{})}catch{}};
  const work=async()=>{try{
   if(controller.signal.aborted)fail();response=await fetchImpl(url,{method:'POST',headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${token}`,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:encoded,redirect:'error',signal:controller.signal});
   if(controller.signal.aborted||!response||response.status!==201||response.redirected!==false||response.url!==url||!response.body||typeof response.body.getReader!=='function')fail();
   if(!/^application\/(?:json|vnd\.github\+json)(?:\s*;|$)/i.test(response.headers?.get('content-type')||''))fail();
   const length=response.headers.get('content-length');if(length!==null&&(!/^[0-9]+$/.test(length)||Number(length)>1024*1024))fail();
   reader=response.body.getReader();const chunks=[];let count=0;for(;;){const item=await reader.read();if(controller.signal.aborted)fail();if(item.done)break;if(!(item.value instanceof Uint8Array))fail();count+=item.value.byteLength;if(count>1024*1024)fail();chunks.push(item.value)}
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks.map(x=>Buffer.from(x)),count)));
  }catch(error){cancel();throw error}finally{if(reader)try{reader.releaseLock()}catch{}}};
  try{const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();cancel();reject(Error('Timed out'))},timeoutMs)});const cancelled=signal&&new Promise((_,reject)=>{abortListener=()=>{controller.abort();cancel();reject(Error('Cancelled'))};signal.addEventListener('abort',abortListener,{once:true});if(signal.aborted)abortListener()});return await Promise.race(cancelled?[work(),deadline,cancelled]:[work(),deadline])}
  catch{controller.abort();cancel();fail()}finally{clearTimeout(timer);if(abortListener)signal.removeEventListener('abort',abortListener)}
 };
}
module.exports={createGitHubWriteTransportDraft};
