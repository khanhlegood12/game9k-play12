'use strict';
// Actual Git objects in a disposable repository; no network or real PR.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {fixture}=require('./helpers/fictional-github-evidence');
const {verifyGitHubPublicationDraft:verify}=require('../lib/studio-github-publication-verifier-draft');
function makeGitTree(root,files){
 for(const [name,text] of Object.entries(files)){const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text)}
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',env:{...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});
 git('add','-A');const sha=git('write-tree').trim(),raw=git('ls-tree','-r','-t','-z',sha),tree=raw.split('\0').filter(Boolean).map(line=>{const tab=line.indexOf('\t'),[mode,type,sha]=line.slice(0,tab).split(' ');return {path:line.slice(tab+1),mode,type,sha}});
 return {sha,truncated:false,tree};
}
test('real Git recursive trees verify exact fictional multilingual catalog changes',{timeout:30000},()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-tree-real-'));try{
  execFileSync('git',['init','-q'],{cwd:root,env:{...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});
  for(const newCategory of [true,false])for(const language of ['en','vi','fr']){
   const input=fixture({newCategory,language});
   // Restore base files every time; fixture paths are identical in each case.
   input.baseTree=makeGitTree(root,input.baseFiles);input.headTree=makeGitTree(root,input.headFiles);
   input.baseCommit.tree.sha=input.baseTree.sha;input.headCommit.tree.sha=input.headTree.sha;
   assert.notEqual(input.baseTree.sha,input.headTree.sha);assert.ok(input.baseTree.tree.some(e=>e.path==='data'&&e.type==='tree'));
   assert.equal(verify(input).headSha,input.headCommit.sha);
   const extra=path.join(root,'unrelated.txt');fs.writeFileSync(extra,'unexpected');execFileSync('git',['add','unrelated.txt'],{cwd:root});input.headTree=makeGitTree(root,{});input.headCommit.tree.sha=input.headTree.sha;
   assert.throws(()=>verify(input),/manual review/);fs.unlinkSync(extra);execFileSync('git',['rm','--cached','-q','unrelated.txt'],{cwd:root});
  }
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
