'use strict';
const crypto=require('node:crypto');
const {fictionalRouteFiles}=require('./fictional-route-files');
const {prepareClaimedPublicationDraft}=require('../../lib/studio-publication-bridge-draft');
const id='11111111-1111-4111-8111-111111111111',revision='22222222-2222-4222-8222-222222222222';
const parent='a'.repeat(40),head='b'.repeat(40),main='c'.repeat(40),baseTreeSha='d'.repeat(40),headTreeSha='e'.repeat(40),repo='khanhlegood2/giochi-playcombo';
const blob=value=>{const b=Buffer.from(value);return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')};
function tree(files){
  const entries=Object.entries(files).map(([path,content])=>({path,mode:'100644',type:'blob',sha:blob(content)})),directories=new Set();
  for(const {path} of entries){const parts=path.split('/');parts.pop();for(let i=1;i<=parts.length;i++)directories.add(parts.slice(0,i).join('/'))}
  return [...entries,...[...directories].map(path=>({path,mode:'040000',type:'tree',sha:'f'.repeat(40)}))];
}

function fixture({newCategory=true,language='vi'}={}){
 const submission={id,studio_user_id:'66666666-6666-4666-8666-666666666666',studio_profile_id:'77777777-7777-4777-8777-777777777777',status:'pr_creating',studio_name:'Studio',titolo:'Game',url:'https://example.invalid/game',img:'https://example.invalid/image',desc:'English',categoria:newCategory?'word-games':'puzzle'};
 const details={submission_id:id,review_revision:revision,category_reviewed:true,reviewed_category_name:newCategory?'Word games':null,proposed_category:newCategory?'Words':null,language,local_description:language==='en'?null:'Local'};
 const reservedSlugs=['account','admin','api','studio','studios','about','family','funding','whitepaper'];
 const baseFiles={'index.html':'<script>const listaGiochi = [{"id":"old","titolo":"Old","url":"https://example.invalid/old","img":"https://example.invalid/old.png","desc":"Old","categoria":"puzzle"}];</script>',
  'data/categories.json':JSON.stringify(require('../../data/categories.json'))+'\n','data/translations.json':JSON.stringify(require('../../data/translations.json'))+'\n','data/descriptions-en.json':'{}\n','data/descriptions-vi.json':'{}\n','data/descriptions-multilingual.json':'{}\n','other.txt':'Unchanged\n',...fictionalRouteFiles()};
 const expected=prepareClaimedPublicationDraft({submission,details,reservedSlugs,html:baseFiles['index.html'],categories:JSON.parse(baseFiles['data/categories.json']),translations:JSON.parse(baseFiles['data/translations.json']),descriptions:{en:{},vi:{},multilingual:{}}});
 const branchFiles={...baseFiles,...expected};
 const baseTree={sha:baseTreeSha,truncated:false,tree:tree(baseFiles)},headTree={sha:headTreeSha,truncated:false,tree:tree(branchFiles)};
 const changed=Object.keys(expected).map(filename=>({filename,status:'modified',sha:blob(expected[filename])}));
 return {submission,details,reservedSlugs,expectedReviewRevision:revision,baseFiles,headFiles:branchFiles,baseTree,headTree,
  headCommit:{sha:head,parents:[{sha:parent}],tree:{sha:headTreeSha}},baseCommit:{sha:parent,tree:{sha:baseTreeSha}},mainRef:{ref:'refs/heads/main',object:{sha:parent,type:'commit'}},
  mainComparison:{requestedBaseSha:parent,requestedHeadSha:parent,status:'identical',total_commits:0,base_commit:{sha:parent},merge_base_commit:{sha:parent}},
  branchComparison:{requestedBaseSha:parent,requestedHeadSha:head,status:'ahead',total_commits:1,base_commit:{sha:parent},merge_base_commit:{sha:parent},commits:[{sha:head}],files:changed},
  pull:{html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/123',state:'open',merged_at:null,base:{repo:{full_name:repo},ref:'main',sha:parent},head:{repo:{full_name:repo},ref:`studio/submission-${id}`,sha:head}}};
}
module.exports={fixture,tree,blob,id,revision,parent,head,main,baseTreeSha,headTreeSha,repo};
