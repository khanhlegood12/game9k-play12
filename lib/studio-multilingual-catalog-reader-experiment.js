'use strict';
// READ-ONLY UNWIRED EXPERIMENT. `get` must be a separately reviewed trusted,
// bounded GitHub API GET transport. A SHA observed here isn't a publication
// permission, a DB import authorization, or a lock on GitHub main.
const crypto=require('node:crypto');
const {TextDecoder}=require('node:util');
const {buildMultilingualCatalogFixtureExperiment:build}=require('./studio-multilingual-catalog-fixture-experiment');
const base='/repos/khanhlegood2/giochi-playcombo',sha=/^[0-9a-f]{40}$/;
const paths=['data/categories.json','data/translations.json'];
const limits={'data/categories.json':200000,'data/translations.json':2000000};
const fail=()=>{throw Error('Catalog evidence unavailable; manual review required')};
function mainSha(ref){if(ref?.ref!=='refs/heads/main'||ref.object?.type!=='commit'||typeof ref.object.sha!=='string'||!sha.test(ref.object.sha))fail();return ref.object.sha}
function entries(tree,treeSha){
 if(!tree||tree.sha!==treeSha||tree.truncated!==false||!Array.isArray(tree.tree)||tree.tree.length>100000)fail();
 const map=new Map();for(const item of tree.tree){if(!item||typeof item.path!=='string'||!item.path||map.has(item.path))fail();map.set(item.path,item)}return map;
}
async function readBlob(get,map,path){
 const entry=map.get(path),max=limits[path];
 if(!entry||entry.type!=='blob'||entry.mode!=='100644'||typeof entry.sha!=='string'||!sha.test(entry.sha))fail();
 const blob=await get(`${base}/git/blobs/${entry.sha}`);
 if(!blob||blob.sha!==entry.sha||blob.encoding!=='base64'||blob.truncated===true||!Number.isSafeInteger(blob.size)||blob.size<0||blob.size>max||typeof blob.content!=='string'||blob.content.length>Math.ceil(max*4/3)+100000)fail();
 const encoded=blob.content.replace(/[\r\n]/g,'');if(encoded.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))fail();
 const bytes=Buffer.from(encoded,'base64');if(bytes.length!==blob.size||bytes.toString('base64')!==encoded||crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')!==entry.sha)fail();
 let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{fail()};if(text.includes('\0'))fail();return text;
}
async function readMultilingualCatalogEvidenceExperiment({get}={}){
 try{
  if(typeof get!=='function')fail();
  const commitSha=mainSha(await get(`${base}/git/ref/heads/main`));
  const commit=await get(`${base}/git/commits/${commitSha}`);
  if(commit?.sha!==commitSha||typeof commit.tree?.sha!=='string'||!sha.test(commit.tree.sha))fail();
  const tree=entries(await get(`${base}/git/trees/${commit.tree.sha}?recursive=1`),commit.tree.sha);
  const categoriesText=await readBlob(get,tree,paths[0]),translationsText=await readBlob(get,tree,paths[1]);
  const fixture=build({sourceSha:commitSha,categoriesText,translationsText});
  if(mainSha(await get(`${base}/git/ref/heads/main`))!==commitSha)fail();
  return {commitSha,treeSha:commit.tree.sha,blobShas:Object.fromEntries(paths.map(path=>[path,tree.get(path).sha])),fixture};
 }catch{fail()}
}
module.exports={readMultilingualCatalogEvidenceExperiment};
