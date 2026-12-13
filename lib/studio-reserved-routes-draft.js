'use strict';
// ISOLATED EXPERIMENT. This only inspects one trusted, complete Git tree and a
// deliberately pinned configuration. It cannot see Vercel dashboard rewrites,
// custom domains, external proxies or deployment-time changes. Do not treat it
// as sufficient authorization to publish a category or enable production.
const crypto=require('node:crypto');
const approved=Object.freeze({
 'next.config.mjs':'1baac7798be03ce7ae75ca5443406bdec36c397667dde7f2d5a2bf91299e014d',
 'vercel.json':'fceb71bd02fc3e075d6eeabc43c8abb43ad06356fa49852ff4215a1830693940',
 'package.json':'bb5a555d08475d7c8c4cfd766676443a8b04e59db2e03faaf6caa77563875361',
 'package-lock.json':'eb05b0bc7f861b6ee5762e524e775a999dffb3f1c9a4a61dd192a9ce6830acab',
 'scripts/catalog-maintenance.js':'4b8204cd7625bc890c9d18a7680be34ec5edabd8a967ff4aad2afda0aea0729d',
 'scripts/prepare-next.js':'5a92e93412f4fe2ef6ef3af64f55cc538a41e0c029cb96a5db65d5531a3b770f'
});
const key=/^[a-z0-9]+(?:-[a-z0-9]+)*$/,sha=/^[0-9a-f]{40}$/;
const fail=()=>{throw Error('Route inventory requires manual review')};
function candidate(value){const s=value.normalize('NFKC').toLowerCase();return key.test(s)?s:null}
function firstAppSegment(path){
 const parts=path.slice(4).split('/');
 for(const segment of parts){
  // Route groups and slots do not appear in the URL. Unsupported intercepting
  // routes or unconventional syntax are rejected rather than guessed.
  if(segment.startsWith('(')){if(!/^\([A-Za-z0-9_-]+\)$/.test(segment))fail();continue}
  if(segment.startsWith('@')){if(!/^@[A-Za-z0-9_-]+$/.test(segment))fail();continue}
  if(segment.startsWith('[')){if(path.startsWith('app/[category]/')||path==='app/[category]')return null;fail()}
  if(segment.startsWith('_'))return null;
  const stem=segment.includes('.')?segment.slice(0,segment.indexOf('.')):segment;const found=candidate(stem);if(!found)fail();return found;
 }
 return null;
}
// `tree` and `files` must be from the same authenticated immutable commit;
// the caller must also prove the tree response itself corresponds to that SHA.
function deriveReservedRoutesDraft({tree,files}={}){
 if(!tree||!sha.test(tree.sha||'')||tree.truncated!==false||!Array.isArray(tree.tree)||tree.tree.length>100000||!files||typeof files!=='object'||Array.isArray(files))fail();
 const entries=new Map(),reserved=new Set(['api']);let categoryPage=false;
 for(const e of tree.tree){
  if(!e||typeof e.path!=='string'||e.path.length>4096||!e.path||e.path.startsWith('/')||e.path.includes('\\')||/[\u0000-\u001f\u007f]/.test(e.path)||e.path.split('/').some(p=>!p||p==='.'||p==='..')||entries.has(e.path))fail();
  entries.set(e.path,e);
  if(/^(?:src\/)?(?:middleware|proxy)\.(?:js|jsx|mjs|cjs|ts|tsx)$/.test(e.path)||/^(?:pages|src\/pages|src\/app)(?:\/|$)/.test(e.path)||/^(?:next\.config\.(?:js|cjs|ts)|now\.json|_redirects|public\/_redirects)$/.test(e.path))fail();
  if(e.path.startsWith('app/')||e.path.startsWith('public/')){
   if(!((e.type==='blob'&&['100644','100755'].includes(e.mode))||(e.type==='tree'&&e.mode==='040000')))fail();
   if(e.path==='app/[category]/page.js'&&e.type==='blob'&&e.mode==='100644')categoryPage=true;
   let found;if(e.path.startsWith('app/'))found=firstAppSegment(e.path);else{const segment=e.path.split('/')[1];if(segment.startsWith('.')||segment.startsWith('_'))found=null;else{found=candidate(segment.includes('.')?segment.slice(0,segment.indexOf('.')):segment);if(!found)fail()}}if(found)reserved.add(found);
  }
 }
 if(!categoryPage)fail();
 for(const [path,digest] of Object.entries(approved)){
  const entry=entries.get(path),text=Object.hasOwn(files,path)?files[path]:null;
  if(!entry||entry.type!=='blob'||entry.mode!=='100644'||!sha.test(entry.sha||'')||typeof text!=='string')fail();
  const b=Buffer.from(text,'utf8');if(b.toString('utf8')!==text||crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')!==entry.sha||crypto.createHash('sha256').update(b).digest('hex')!==digest)fail();
 }
 return [...reserved].sort();
}
module.exports={deriveReservedRoutesDraft};
