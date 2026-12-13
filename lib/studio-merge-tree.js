'use strict';
// Compare complete recursive GitHub tree responses. They still require a
// trusted API transport; this does not recompute commit or tree object IDs.
const crypto=require('node:crypto');
const sha=/^[0-9a-f]{40}$/i;
const allowed=new Map([['tree','040000'],['commit','160000']]);
const changed=['index.html','data/descriptions-vi.json'];
const fail=()=>{throw Error('Submission branch tree requires manual review')};
function index(tree,expected){
 if(!sha.test(expected||'')||!tree||tree.sha!==expected||tree.truncated!==false||!Array.isArray(tree.tree)||tree.tree.length>100000)fail();
 const entries=new Map();
 for(const e of tree.tree){
  if(!e||typeof e.path!=='string'||!e.path||e.path.length>4096||e.path.includes('\\')||e.path.includes('\0')||e.path.split('/').some(p=>!p||p==='.'||p==='..')||entries.has(e.path)||!sha.test(e.sha||''))fail();
  if(e.type==='blob'){if(!['100644','100755','120000'].includes(e.mode))fail()}else if(!allowed.has(e.type)||allowed.get(e.type)!==e.mode)fail();
  entries.set(e.path,e);
 }
 for(const [path] of entries){const parts=path.split('/');parts.pop();for(let i=1;i<=parts.length;i++)if(entries.get(parts.slice(0,i).join('/'))?.type!=='tree')fail()}
 return entries;
}
function gitBlob(text){
 if(typeof text!=='string')fail();const bytes=Buffer.from(text,'utf8');
 if(bytes.length>25*1024*1024||bytes.toString('utf8')!==text)fail();
 return crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}
function verifyStudioMergeTrees({baseTree,headTree,baseTreeSha,headTreeSha,baseFiles,headFiles}){
 const a=index(baseTree,baseTreeSha),b=index(headTree,headTreeSha);
 if(a.size!==b.size)fail();
 for(const [path,left] of a){
  const right=b.get(path);if(!right||right.type!==left.type||right.mode!==left.mode)fail();
  if(changed.includes(path)){
   if(left.type!=='blob'||left.mode!=='100644'||gitBlob(baseFiles?.[path])!==left.sha||gitBlob(headFiles?.[path])!==right.sha)fail();
  }else if(left.type!=='tree'&&left.sha!==right.sha)fail();
 }
 for(const path of changed)if(!a.has(path))fail();
 return true;
}
// Reused by the isolated multilingual evidence experiment; this validates
// structure only and does not authenticate or recompute tree object IDs.
module.exports={verifyStudioMergeTrees,indexStudioGitTree:index};
