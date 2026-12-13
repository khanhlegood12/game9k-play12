const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, verify } = require('node:crypto');
const { configFromEnv, appJwt, createSubmissionPR } = require('../lib/github-app-pr');
const keys = generateKeyPairSync('rsa', {modulusLength:2048});
const config = {appId:'123', installationId:'456', key:keys.privateKey.export({type:'pkcs8',format:'pem'})};
const adminId = 'e6f31c37-a500-42c7-9d7a-d55fe6cd3310';
const submission = {studio_name:'Test Studio',id:'1fc7e244-83b1-4008-a81f-88ef9f62abb1',titolo:'New game',url:'https://example.com/game',img:'https://example.com/img',desc:'Description',categoria:'arcade'};
const categorySnapshot=JSON.stringify(require('../data/categories.json'));
const categoryLabels=JSON.stringify(require('../data/translations.json'));
const {baseTreeSha,headTreeSha,tree:fictionalTree}=require('./helpers/fictional-studio-merge-trees');
const original = '<script>var listaGiochi = [{"titolo":"Old","url":"https://example.com/old","img":"https://example.com/old.png","desc":"Old","categoria":"arcade","id":"old"}];</script>';
const answer = (obj,status=200) => {
 if(obj?.encoding==='base64'&&typeof obj.content==='string'&&!Object.hasOwn(obj,'size')){const bytes=Buffer.from(obj.content,'base64');obj={...obj,size:bytes.length,sha:require('node:crypto').createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')}}
 return new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json'}});
};
// Fictional merge guard reads for tests unrelated to category validation.
function mergeGuardResponse(path,u){
 const parent='e'.repeat(40),match=/\/git\/commits\/([0-9a-f]{40})$/.exec(path);
 if(match)return answer({sha:match[1],parents:[{sha:parent}],tree:{sha:match[1]===parent?baseTreeSha:headTreeSha}});
 if(path.endsWith('/git/trees/'+baseTreeSha))return answer(fictionalTree(baseTreeSha,original,'{}'));
 if(path.endsWith('/git/trees/'+headTreeSha))return answer(fictionalTree(headTreeSha,require('../lib/submission-catalog').addSubmissionToCatalog(original,submission),JSON.stringify({[submission.url]:{source:submission.desc,vi:submission.desc}},null,2)+'\n'));
 if(path.endsWith('/git/ref/heads/main'))return answer({object:{sha:parent}});
 if(path.endsWith(`/compare/${parent}...${parent}`))return answer({status:'identical'});
 if(new RegExp(`/compare/${parent}\.\.\.[0-9a-f]{40}$`).test(path))return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
 if(path.endsWith('/contents/index.html')){const html=u.searchParams.get('ref')===parent?original:require('../lib/submission-catalog').addSubmissionToCatalog(original,submission);return answer({encoding:'base64',content:Buffer.from(html).toString('base64')})}
 if(path.endsWith('/contents/data/descriptions-vi.json')){const text=u.searchParams.get('ref')===parent?'{}':JSON.stringify({[submission.url]:{source:submission.desc,vi:submission.desc}},null,2)+'\n';return answer({encoding:'base64',content:Buffer.from(text).toString('base64')})}
 if(path.endsWith('/contents/data/categories.json'))return answer({encoding:'base64',content:Buffer.from(categorySnapshot).toString('base64')});
 if(path.endsWith('/contents/data/translations.json'))return answer({encoding:'base64',content:Buffer.from(categoryLabels).toString('base64')});
 return null;
}


test('GitHub App JWT is signed and configuration is validated', () => {
  assert.throws(() => configFromEnv({}), /not configured/);
  const c = configFromEnv({GITHUB_APP_ID:'123',GITHUB_APP_INSTALLATION_ID:'456',GITHUB_APP_PRIVATE_KEY:config.key.replace(/\n/g,'\\n')});
  const jwt = appJwt(c), [header,body,signature] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(body,'base64url')).iss, '123');
  assert.ok(verify('RSA-SHA256', Buffer.from(`${header}.${body}`), keys.publicKey, Buffer.from(signature,'base64url')));
});

test('creates catalog and translation commits and a review PR, then recovers idempotently', async () => {
  const previous = global.fetch; let branch = false, pr = null, files = {}, writes = 0, createdBody = '', treeFault = '', pullReads = 0, fileFault = '', objectWrites = 0;
  const branchSha='a'.repeat(40),mainSha='b'.repeat(40);
  global.fetch = async (url, options) => {
    const u = new URL(url), path = u.pathname, method = options.method;
    if (path === '/app/installations/456/access_tokens') return answer({token:'installation-token'});
    assert.equal(options.headers.Authorization, 'Bearer installation-token');
    if (path.endsWith('/git/ref/heads/studio/submission-' + submission.id)) return branch ? answer({object:{sha:branchSha}}) : answer({},404);
    if (path.endsWith('/git/ref/heads/main')) return answer({object:{sha:mainSha}});
    if (path.endsWith('/git/commits/'+mainSha)) return answer({sha:mainSha,tree:{sha:baseTreeSha}});
    if (path.endsWith('/git/commits/'+branchSha)) return answer({sha:branchSha,parents:[{sha:mainSha}],tree:{sha:headTreeSha}});
    if (path.endsWith('/git/trees/'+baseTreeSha)) return answer(fictionalTree(baseTreeSha,original,'{}'));
    if (path.endsWith('/git/trees/'+headTreeSha)) { const t=fictionalTree(headTreeSha,files['index.html'],files['data/descriptions-vi.json']);if(treeFault==='extra')t.tree.push({path:'hidden.txt',type:'blob',mode:'100644',sha:'8'.repeat(40)});if(treeFault==='truncated')t.truncated=true;return answer(t); }
    if (path.endsWith(`/compare/${mainSha}...${mainSha}`)) return answer({status:'identical'});
    if (path.endsWith(`/compare/${mainSha}...${branchSha}`)) return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
    if (path.endsWith('/contents/data/categories.json')) {
      if(fileFault==='missing-size')return answer({encoding:'base64',content:'e30=',size:null,sha:'0'.repeat(40)});
      if(fileFault==='digest')return answer({encoding:'base64',content:'e30=',size:2,sha:'0'.repeat(40)});
      if(fileFault==='base64')return answer({encoding:'base64',content:'e30=$'});
      if(fileFault==='utf8')return answer({encoding:'base64',content:'/w=='});
      if(fileFault==='oversize')return new Response('{}',{status:200,headers:{'content-length':String(2*1024*1024+1)}});
      if(fileFault==='badjson')return new Response('{bad',{status:200});
      if(fileFault==='http')return answer({},503);
      return answer({encoding:'base64',content:Buffer.from(categorySnapshot).toString('base64')});
    }
    if(path.endsWith('/contents/data/translations.json'))return answer({encoding:'base64',content:Buffer.from(categoryLabels).toString('base64')});
    if (path.endsWith('/contents/index.html')) return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref') === mainSha ? original : files['index.html']).toString('base64')});
    if (path.endsWith('/contents/data/descriptions-vi.json')) return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref') === mainSha ? '{}' : files['data/descriptions-vi.json']).toString('base64')});
    if (path.endsWith('/git/trees') && method==='POST') { objectWrites++;const data=JSON.parse(options.body); for (const f of data.tree) files[f.path]=f.content; return answer({sha:'new-tree'}); }
    if (path.endsWith('/git/commits') && method==='POST') return answer({sha:'new-commit'});
    if (path.endsWith('/git/refs') && method==='POST') { branch=true; return answer({},201); }
    if (path.endsWith('/pulls') && method==='GET') {pullReads++;return answer(pr ? [pr] : [])};
    if (path.endsWith('/pulls') && method==='POST') { writes++; createdBody=JSON.parse(options.body).body; pr={html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/999',state:'open',body:createdBody,head:{sha:branchSha,ref:`studio/submission-${submission.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}}; return answer(pr,201); }
    throw new Error(`Unexpected ${method} ${url}`);
  };
  try {
    const url = await createSubmissionPR(submission,config,adminId);
    assert.equal(url, 'https://github.com/khanhlegood2/giochi-playcombo/pull/999');
    assert.deepEqual(JSON.parse(files['data/descriptions-vi.json'])[submission.url], {source:submission.desc, vi:submission.desc});
    assert.equal(await createSubmissionPR(submission,config,adminId), url);
    assert.equal(writes,1);
    assert.match(createdBody, /Test Studio/);
    assert.match(createdBody, new RegExp(adminId));
    assert.ok(createdBody.includes(submission.url));
    // Even when a deterministic branch was just created, an inconsistent
    // tree must stop before finding or opening any PR.
    for(const fault of ['extra','truncated']){branch=false;pr=null;treeFault=fault;const before=pullReads;await assert.rejects(createSubmissionPR(submission,config,adminId),/tree requires manual review/);assert.equal(pullReads,before);assert.equal(writes,1);assert.equal(branch,true)}
    treeFault='';for(const fault of ['missing-size','digest','base64','utf8','oversize','badjson','http']){branch=false;pr=null;fileFault=fault;const before=objectWrites;await assert.rejects(createSubmissionPR(submission,config,adminId),/GitHub file content|GitHub request failed/,fault);assert.equal(branch,false,fault);assert.equal(objectWrites,before,fault);assert.equal(writes,1,fault)}

  } finally { global.fetch = previous; }
});

test('PR management syncs, requires matching reviewed SHA for merge, and closes without merging', async () => {
  const { manageSubmissionPR } = require('../lib/github-app-pr');
  const previous = global.fetch;
  const sha = 'a'.repeat(40), newer = 'b'.repeat(40);
  const s = {...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'};
  let state='open', head=sha, merged=false, writes=[], comments=[];
  const pr = () => ({html_url:s.pr_url,state,merged_at:merged ? '2026-12-06T00:00:00Z':null,head:{sha:head,ref:`studio/submission-${s.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}});
  global.fetch = async (url, options) => {
    const path=new URL(url).pathname;
    if (path === '/app/installations/456/access_tokens') return answer({token:'installation-token'});
    if(options.method==='GET'){const guard=mergeGuardResponse(path,new URL(url));if(guard)return guard;}
    if (path.endsWith('/issues/24/comments') && options.method === 'GET') return answer(comments);
    if (path.endsWith('/issues/24/comments') && options.method === 'POST') { comments.push({user:{login:'game9k-pr[bot]'},body:JSON.parse(options.body).body}); return answer({},201); }
    if (path.endsWith('/pulls/24') && options.method === 'GET') return answer(pr());
    if (path.endsWith('/pulls/24') && options.method === 'PATCH') { writes.push('close'); state='closed'; return answer(pr()); }
    if (path.endsWith('/pulls/24/merge') && options.method === 'PUT') { writes.push(JSON.parse(options.body)); merged=true; state='closed'; return answer({merged:true}); }
    throw new Error('Unexpected request');
  };
  try {
    assert.equal((await manageSubmissionPR(s,config,'sync')).sha,sha);
    head=newer;
    await assert.rejects(manageSubmissionPR(s,config,'merge',sha),/changed/);
    assert.equal(writes.length,0);
    assert.equal((await manageSubmissionPR(s,config,'close',undefined,adminId,'Lý do thử nghiệm')).status,'pr_closed');
    assert.deepEqual(writes,['close']);
    assert.match(comments[0].body, /Lý do thử nghiệm/);
    await manageSubmissionPR(s,config,'close',undefined,adminId,'Lý do thử nghiệm');
    assert.equal(comments.length,1);
    assert.equal((await manageSubmissionPR(s,config,'merge',newer,adminId,'Đã duyệt')).status,'pr_closed');
    state='open'; writes=[];
    assert.equal((await manageSubmissionPR(s,config,'merge',newer,adminId,'Đã duyệt')).status,'pr_merged');
    assert.deepEqual(writes,[{sha:newer,merge_method:'merge'}]);
    assert.match(comments[1].body, /Đã duyệt/);
    assert.match(comments[1].body, new RegExp(adminId));
    assert.equal((await manageSubmissionPR(s,config,'close',undefined,adminId,'Lý do thử nghiệm')).status,'pr_merged');
  } finally { global.fetch=previous; }
});

test('PR management refuses unrelated PRs before mutation', async () => {
  const { manageSubmissionPR } = require('../lib/github-app-pr');
  const previous = global.fetch; let writes=0;
  global.fetch = async (url,options) => {
    if (new URL(url).pathname.startsWith('/app/')) return answer({token:'installation-token'});
    if (options.method!=='GET') writes++;
    return answer({html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24',state:'open',head:{sha:'a'.repeat(40),ref:'wrong',repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}});
  };
  try {
    await assert.rejects(manageSubmissionPR({...submission,pr_url:'https://evil.example/pull/24'},config,'close'),/Invalid PR/);
    await assert.rejects(manageSubmissionPR({...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'},config,'close'),/does not match/);
    assert.equal(writes,0);
  } finally { global.fetch=previous; }
});

test('public PR body includes studio data and verified admin ID within safe fenced JSON', () => {
  const { submissionBody, decisionBody } = require('../lib/github-app-pr');
  const s = {...submission,desc:'Nội dung ```\n@someone <script>'};
  const text = submissionBody(s,adminId);
  assert.match(text, /Test Studio/);
  assert.match(text, /Nội dung/);
  assert.match(text, /````json/);
  assert.match(text, new RegExp(adminId));
  for (const key of ['titolo','url','img','desc','categoria','submission_id']) assert.ok(text.includes('"'+key+'"'));
  assert.match(decisionBody(s.id,adminId,'close','Không phù hợp').toString(), /Không phù hợp/);
});

test('a failed GitHub comment does not hide a completed merge from database synchronization', async () => {
  const { manageSubmissionPR } = require('../lib/github-app-pr');
  const previous = global.fetch; const sha = 'a'.repeat(40);
  const s = {...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'};
  let merged=false;
  global.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    if (path.startsWith('/app/')) return answer({token:'installation-token'});
    if(options.method==='GET'){const guard=mergeGuardResponse(path,new URL(url));if(guard)return guard;}
    if (path.endsWith('/pulls/24/merge')) { merged=true; return answer({merged:true}); }
    if (path.endsWith('/pulls/24')) return answer({html_url:s.pr_url,state:merged?'closed':'open',merged_at:merged?'2026-12-06T00:00:00Z':null,head:{sha,ref:`studio/submission-${s.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}});
    if (path.endsWith('/issues/24/comments')) return answer({message:'unavailable'},503);
    throw new Error('Unexpected request');
  };
  try {
    const result=await manageSubmissionPR(s,config,'merge',sha,adminId,'Approved');
    assert.equal(result.status,'pr_merged');
    assert.equal(result.commentFailed,true);
  } finally { global.fetch=previous; }
});

test('reusing a PR checks pinned catalog, Vietnamese text, canonical body and PR head', async () => {
  const {submissionBody}=require('../lib/github-app-pr'),{addSubmissionToCatalog}=require('../lib/submission-catalog');
  const previous=global.fetch,sha='c'.repeat(40),other='d'.repeat(40),baseSha='b'.repeat(40),branch=`studio/submission-${submission.id}`;
  const originalAdmin=adminId, retryAdmin='0f18c329-9041-4f5c-80bf-f8235f2d12cb';
  let translation=JSON.stringify({[submission.url]:{source:submission.desc,vi:submission.desc}},null,2)+'\n',body=submissionBody(submission,originalAdmin),head=sha,baseRef='main',refs=[],mutations=0;
  let branchUnavailable=false,prAbsent=false,prState='open',treeFault='',pullReads=0;
  let html=addSubmissionToCatalog(original,submission),parentList=[{sha:baseSha}],ancestorStatus='identical',changedFiles=[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}];
  global.fetch=async(url,options)=>{
    const u=new URL(url),path=u.pathname;
    if(path==='/app/installations/456/access_tokens')return answer({token:'mock-token'});
    if(path.endsWith('/git/ref/heads/'+branch))return branchUnavailable?answer({},404):answer({object:{sha}});
    if(path.endsWith('/git/ref/heads/main'))return answer({object:{sha:baseSha}});
    if(path.endsWith('/git/commits/'+sha))return answer({sha,parents:parentList,tree:{sha:treeFault==='head-sha'?'invalid':headTreeSha}});
    if(path.endsWith('/git/commits/'+baseSha))return answer({sha:treeFault==='parent-sha'?other:baseSha,tree:{sha:baseTreeSha}});
    if(path.endsWith('/git/trees/'+baseTreeSha)){const t=fictionalTree(baseTreeSha,original,'{}');if(treeFault==='hidden')t.tree.push({path:'extra.txt',type:'blob',mode:'100644',sha:'1'.repeat(40)});return answer(t)}
    if(path.endsWith('/git/trees/'+headTreeSha)){
      const t=fictionalTree(headTreeSha,html,translation);
      if(treeFault==='hidden')t.tree.push({path:'extra.txt',type:'blob',mode:'100644',sha:'2'.repeat(40)});
      if(treeFault==='extra')t.tree.push({path:'extra.txt',type:'blob',mode:'100644',sha:'2'.repeat(40)});
      if(treeFault==='mode')t.tree.find(e=>e.path==='index.html').mode='100755';
      if(treeFault==='digest')t.tree.find(e=>e.path==='index.html').sha='8'.repeat(40);
      if(treeFault==='truncated')t.truncated=true;
      if(treeFault==='wrong-tree')t.sha='8'.repeat(40);
      if(treeFault==='large')return new Response('{}',{status:200,headers:{'content-length':String(16*1024*1024+1)}});
      if(treeFault==='stream')return new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(16*1024*1024+1));c.close()}}),{status:200});
      return answer(t);
    }
    if(path.endsWith(`/compare/${baseSha}...${baseSha}`))return answer({status:ancestorStatus});
    if(path.endsWith(`/compare/${baseSha}...${sha}`))return answer({status:'ahead',total_commits:1,files:changedFiles});
    if(path.endsWith('/contents/data/categories.json')) return answer({encoding:'base64',content:Buffer.from(categorySnapshot).toString('base64')});
    if(path.endsWith('/contents/data/translations.json'))return answer({encoding:'base64',content:Buffer.from(categoryLabels).toString('base64')});
    if(path.endsWith('/contents/index.html')){refs.push(u.searchParams.get('ref'));return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref')===baseSha?original:html).toString('base64')})}
    if(path.endsWith('/contents/data/descriptions-vi.json')){refs.push(u.searchParams.get('ref'));return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref')===baseSha?'{}':translation).toString('base64')})}
    if(path.endsWith('/pulls')&&options.method==='GET'){pullReads++;return answer(prAbsent?[]:[{html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/99',state:prState,merged_at:prState==='closed'?'2026-12-01T00:00:00Z':null,body,head:{sha:head,ref:branch,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:baseRef,repo:{full_name:'khanhlegood2/giochi-playcombo'}}}])};
    if(options.method!=='GET')mutations++;
    throw Error('Unexpected network request');
  };
  try {
    assert.equal(await createSubmissionPR(submission,config,retryAdmin),'https://github.com/khanhlegood2/giochi-playcombo/pull/99');assert.deepEqual(refs,[baseSha,baseSha,sha,sha]);
    const openClaim={...submission,status:'pr_open',pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/99'};
    assert.equal(await createSubmissionPR(openClaim,config,retryAdmin),openClaim.pr_url);
    await assert.rejects(createSubmissionPR({...openClaim,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/98'},config,retryAdmin),/Existing PR changed/);
    prAbsent=true;await assert.rejects(createSubmissionPR(openClaim,config,retryAdmin),/Existing submission PR unavailable/);prAbsent=false;
    branchUnavailable=true;await assert.rejects(createSubmissionPR(openClaim,config,retryAdmin),/branch unavailable/);branchUnavailable=false;
    prState='closed';await assert.rejects(createSubmissionPR(openClaim,config,retryAdmin),/Existing PR changed/);prState='open';
    assert.equal(mutations,0);
    for(const fault of ['hidden','extra','mode','digest','truncated','wrong-tree','large','stream','head-sha','parent-sha']){
      treeFault=fault;const before=pullReads;await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/tree|history/i,fault);assert.equal(pullReads,before,fault);assert.equal(mutations,0,fault);
    }
    treeFault='';
    html=addSubmissionToCatalog(original,submission)+'<script>unexpected()</script>';await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/branch content changed/);html=addSubmissionToCatalog(original,submission);
    changedFiles=[...changedFiles,{filename:'app/other.js',status:'modified'}];await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/Unexpected submission branch changes/);changedFiles=changedFiles.slice(0,2);
    parentList=[{sha:baseSha},{sha:other}];await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/branch history/);parentList=[{sha:baseSha}];
    ancestorStatus='diverged';await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/not an ancestor/);ancestorStatus='identical';
    translation=JSON.stringify({[submission.url]:{source:submission.desc,vi:'Altered'}});await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/branch content changed/);
    translation='not json';await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/branch content changed/);
    translation=JSON.stringify({[submission.url]:{source:submission.desc,vi:submission.desc}},null,2)+'\n';body+='\nChanged';await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/PR body/);
    body=submissionBody({...submission,studio_name:'Other studio'},originalAdmin);await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/PR body/);
    body=submissionBody(submission,originalAdmin);head=other;await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/PR head/);
    head=sha;baseRef='other';await assert.rejects(createSubmissionPR(submission,config,retryAdmin),/PR head/);assert.equal(mutations,0);
  } finally {global.fetch=previous}
});

test('decision retry reports conflicting or duplicated bot notes rather than silently accepting them',async()=>{
  const {manageSubmissionPR,decisionBody}=require('../lib/github-app-pr'),previous=global.fetch,sha='a'.repeat(40);
  const s={...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'};
  const markerBody=decisionBody(s.id,adminId,'close','Original reason'),updated=decisionBody(s.id,adminId,'close','Updated reason');
  const bot=body=>({user:{login:'game9k-pr[bot]'},body}),other=body=>({user:{login:'someone-else'},body});
  let pages={},posts=[],reads=[];
  global.fetch=async(url,options)=>{const u=new URL(url),path=u.pathname;
    if(path==='/app/installations/456/access_tokens')return answer({token:'fake'});
    if(path.endsWith('/pulls/24'))return answer({html_url:s.pr_url,state:'closed',merged_at:null,head:{sha,ref:`studio/submission-${s.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}});
    if(path.endsWith('/issues/24/comments')&&options.method==='GET'){const page=Number(u.searchParams.get('page'));reads.push(page);return answer(pages[page]||[])}
    if(path.endsWith('/issues/24/comments')&&options.method==='POST'){posts.push(JSON.parse(options.body).body);return answer({},201)}
    throw Error('Unexpected simulated request');
  };
  try{
    pages={1:[bot(markerBody)]};let r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Original reason');assert.equal(r.commentFailed,false);assert.equal(posts.length,0);
    r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Updated reason');assert.equal(r.status,'pr_closed');assert.equal(r.commentFailed,true);assert.equal(posts.length,0);
    pages={1:[other(updated)]};r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Updated reason');assert.equal(r.commentFailed,false);assert.deepEqual(posts,[updated]);posts=[];
    pages={1:[bot(updated),bot(updated)]};r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Updated reason');assert.equal(r.commentFailed,true);assert.equal(posts.length,0);
    pages={1:[bot(updated),...Array.from({length:99},()=>other('unrelated'))],2:[bot(markerBody)]};reads=[];r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Updated reason');assert.deepEqual(reads,[1,2]);assert.equal(r.commentFailed,true);assert.equal(posts.length,0);
    pages=Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,Array.from({length:100},()=>other('unrelated'))]));reads=[];r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Updated reason');assert.equal(reads.length,10);assert.equal(r.commentFailed,true);assert.equal(posts.length,0);
    pages={1:{unexpected:true}};r=await manageSubmissionPR(s,config,'close',undefined,adminId,'Updated reason');assert.equal(r.commentFailed,true);assert.equal(posts.length,0);
  } finally {global.fetch=previous}
});

test('PR management rejects malformed and contradictory state before mutating or reporting status', async () => {
  const {manageSubmissionPR}=require('../lib/github-app-pr'),previous=global.fetch,sha='a'.repeat(40);
  const s={...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'};
  let value,writes=0,reads=0,afterMutation=false;
  global.fetch=async(url,options)=>{
    const path=new URL(url).pathname;
    if(path.startsWith('/app/'))return answer({token:'fictional'});
    if(options.method==='GET'){const guard=mergeGuardResponse(path,new URL(url));if(guard)return guard;}
    if(path.endsWith('/pulls/24')&&options.method==='GET'){
      reads++;return answer({html_url:s.pr_url,head:{sha,ref:`studio/submission-${s.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}},...(afterMutation&&writes===0?{state:'open',merged_at:null}:value)});
    }
    writes++;return answer({merged:true});
  };
  try {
    for(const invalid of [{state:'open'},{state:'closed'},{state:'unknown',merged_at:null},{state:'open',merged_at:'2026-12-06T00:00:00Z'},{state:'closed',merged_at:true},{state:'closed',merged_at:''},{state:'closed',merged_at:'not-a-date'},{state:'closed',merged_at:'2026-02-30T00:00:00Z'}]){
      value=invalid;reads=0;writes=0;
      for(const action of ['sync','close','merge'])await assert.rejects(manageSubmissionPR(s,config,action,sha,adminId,'note'),/Invalid PR state/);
      assert.equal(writes,0);
    }
    // A successful remote mutation does not make an invalid subsequent read trustworthy.
    afterMutation=true;value={state:'closed'};reads=0;writes=0;
    await assert.rejects(manageSubmissionPR(s,config,'merge',sha,adminId,'note'),/Invalid PR state/);assert.equal(writes,1);
  } finally {global.fetch=previous;}
});

test('category registry must match the pinned parent and observed main before branch or PR writes',async()=>{
 const previous=global.fetch,branchSha='a'.repeat(40),baseSha='b'.repeat(40),mainSha='c'.repeat(40),branch=`studio/submission-${submission.id}`;
 const {submissionBody}=require('../lib/github-app-pr'),valid=JSON.parse(categorySnapshot),encoded=x=>({encoding:'base64',content:Buffer.from(x).toString('base64')});
 let branchExists=false,baseRegistry=categorySnapshot,mainRegistry=categorySnapshot,writes=0,reads=[];
 global.fetch=async(url,options)=>{
  const u=new URL(url),p=u.pathname,method=options.method;
  if(p==='/app/installations/456/access_tokens')return answer({token:'fictional'});
  if(method!=='GET'){writes++;throw Error('Unexpected remote write')}
  if(p.endsWith('/git/ref/heads/'+branch))return branchExists?answer({object:{sha:branchSha}}):answer({},404);
  if(p.endsWith('/git/ref/heads/main'))return answer({object:{sha:branchExists?mainSha:baseSha}});
  if(p.endsWith('/git/commits/'+baseSha))return answer({tree:{sha:'tree-sha'}});
  if(p.endsWith('/git/commits/'+branchSha))return answer({sha:branchSha,parents:[{sha:baseSha}]});
  if(p.endsWith(`/compare/${baseSha}...${mainSha}`))return answer({status:'ahead'});
  if(p.endsWith(`/compare/${baseSha}...${branchSha}`))return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
  if(p.endsWith('/contents/data/categories.json')){const ref=u.searchParams.get('ref');reads.push(ref);return answer(encoded(ref===mainSha?mainRegistry:baseRegistry))}
  if(p.endsWith('/contents/data/translations.json'))return answer(encoded(categoryLabels));
  if(p.endsWith('/contents/index.html'))return answer(encoded(original));
  if(p.endsWith('/contents/data/descriptions-vi.json'))return answer(encoded('{}'));
  if(p.endsWith('/pulls'))return answer([{html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/99',state:'open',body:submissionBody(submission,adminId),head:{sha:branchSha,ref:branch,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}}]);
  throw Error('Unexpected simulated read');
 };
 try{
  baseRegistry=JSON.stringify(valid.filter(g=>!g.keys.includes('arcade')));await assert.rejects(createSubmissionPR(submission,config,adminId),/not in published catalog/);assert.deepEqual(reads,[baseSha]);assert.equal(writes,0);
  baseRegistry='{';reads=[];await assert.rejects(createSubmissionPR(submission,config,adminId),/Invalid category registry/);assert.equal(writes,0);
  branchExists=true;baseRegistry=categorySnapshot;mainRegistry=JSON.stringify(valid.filter(g=>!g.keys.includes('arcade')));reads=[];await assert.rejects(createSubmissionPR(submission,config,adminId),/not in published catalog/);assert.deepEqual(reads,[baseSha,mainSha]);assert.equal(writes,0);
  mainRegistry=JSON.stringify(valid.map(g=>g.keys.includes('arcade')?{...g,slug:'different-arcade'}:g));await assert.rejects(createSubmissionPR(submission,config,adminId),/category changed/);assert.equal(writes,0);
  mainRegistry='not json';await assert.rejects(createSubmissionPR(submission,config,adminId),/Invalid category registry/);assert.equal(writes,0);
 }finally{global.fetch=previous}
});

test('main changing after branch creation prevents opening a PR on an unrecognized category',async()=>{
 const previous=global.fetch,baseSha='b'.repeat(40),mainSha='c'.repeat(40),branchSha='a'.repeat(40),branch=`studio/submission-${submission.id}`;
 const valid=JSON.parse(categorySnapshot),missing=JSON.stringify(valid.filter(g=>!g.keys.includes('arcade'))),encoded=x=>({encoding:'base64',content:Buffer.from(x).toString('base64')});
 let branchCreated=false,mainReads=0,pullWrites=0,treeWrites=0;
 global.fetch=async(url,options)=>{
  const u=new URL(url),p=u.pathname,method=options.method;
  if(p==='/app/installations/456/access_tokens')return answer({token:'fictional'});
  if(p.endsWith('/git/ref/heads/'+branch))return branchCreated?answer({object:{sha:branchSha}}):answer({},404);
  if(p.endsWith('/git/ref/heads/main'))return answer({object:{sha:++mainReads===1?baseSha:mainSha}});
  if(p.endsWith('/git/commits/'+baseSha))return answer({tree:{sha:'tree-sha'}});
  if(p.endsWith('/git/commits/'+branchSha))return answer({sha:branchSha,parents:[{sha:baseSha}]});
  if(p.endsWith(`/compare/${baseSha}...${mainSha}`))return answer({status:'ahead'});
  if(p.endsWith(`/compare/${baseSha}...${branchSha}`))return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
  if(p.endsWith('/contents/data/categories.json'))return answer(encoded(u.searchParams.get('ref')===mainSha?missing:categorySnapshot));
  if(p.endsWith('/contents/data/translations.json'))return answer(encoded(categoryLabels));
  if(p.endsWith('/contents/index.html'))return answer(encoded(original));
  if(p.endsWith('/contents/data/descriptions-vi.json'))return answer(encoded('{}'));
  if(p.endsWith('/git/trees')&&method==='POST'){treeWrites++;return answer({sha:'tree'})}
  if(p.endsWith('/git/commits')&&method==='POST')return answer({sha:branchSha});
  if(p.endsWith('/git/refs')&&method==='POST'){branchCreated=true;return answer({},201)}
  if(p.endsWith('/pulls')&&method==='POST')pullWrites++;
  throw Error('Unexpected simulated request');
 };
 try{await assert.rejects(createSubmissionPR(submission,config,adminId),/not in published catalog/);assert.equal(treeWrites,1);assert.equal(branchCreated,true);assert.equal(pullWrites,0)}finally{global.fetch=previous}
});

test('selected category labels must match across pinned parent and observed main before opening a PR',async()=>{
 const previous=global.fetch,baseSha='b'.repeat(40),mainSha='c'.repeat(40),branchSha='a'.repeat(40),branch=`studio/submission-${submission.id}`;
 const encoded=x=>({encoding:'base64',content:Buffer.from(x).toString('base64')}),changed=JSON.parse(categoryLabels),arcade=require('../data/categories.json').find(g=>g.keys.includes('arcade'));
 changed.fr[13][arcade.index]+=' Changed';let labelBase=categoryLabels,labelMain=JSON.stringify(changed),branchCreated=false,mainReads=0,pullWrites=0,treeWrites=0,labelRefs=[],mainRegistry=categorySnapshot;
 global.fetch=async(url,options)=>{const u=new URL(url),p=u.pathname,method=options.method;
  if(p==='/app/installations/456/access_tokens')return answer({token:'fictional'});
  if(p.endsWith('/git/ref/heads/'+branch))return branchCreated?answer({object:{sha:branchSha}}):answer({},404);
  if(p.endsWith('/git/ref/heads/main'))return answer({object:{sha:++mainReads===1?baseSha:mainSha}});
  if(p.endsWith('/git/commits/'+baseSha))return answer({tree:{sha:'tree-sha'}});
  if(p.endsWith('/git/commits/'+branchSha))return answer({sha:branchSha,parents:[{sha:baseSha}]});
  if(p.endsWith(`/compare/${baseSha}...${mainSha}`))return answer({status:'ahead'});
  if(p.endsWith(`/compare/${baseSha}...${branchSha}`))return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
  if(p.endsWith('/contents/data/categories.json'))return answer(encoded(u.searchParams.get('ref')===mainSha?mainRegistry:categorySnapshot));
  if(p.endsWith('/contents/data/translations.json')){const ref=u.searchParams.get('ref');labelRefs.push(ref);return answer(encoded(ref===mainSha?labelMain:labelBase))}
  if(p.endsWith('/contents/index.html'))return answer(encoded(original));
  if(p.endsWith('/contents/data/descriptions-vi.json'))return answer(encoded('{}'));
  if(p.endsWith('/git/trees')&&method==='POST'){treeWrites++;return answer({sha:'tree'})}
  if(p.endsWith('/git/commits')&&method==='POST')return answer({sha:branchSha});
  if(p.endsWith('/git/refs')&&method==='POST'){branchCreated=true;return answer({},201)}
  if(p.endsWith('/pulls')&&method==='POST')pullWrites++;
  throw Error('Unexpected simulated request');
 };
 try{
  labelBase='invalid json';await assert.rejects(createSubmissionPR(submission,config,adminId),/Invalid category translations/);assert.equal(treeWrites,0);assert.equal(branchCreated,false);assert.equal(pullWrites,0);
  const ambiguousBase=JSON.parse(categoryLabels),firstGroup=JSON.parse(categorySnapshot)[0];ambiguousBase.en[13][firstGroup.index]=ambiguousBase.en[13][arcade.index];labelBase=JSON.stringify(ambiguousBase);mainReads=0;await assert.rejects(createSubmissionPR(submission,config,adminId),/label ambiguous/);assert.equal(treeWrites,0);assert.equal(branchCreated,false);assert.equal(pullWrites,0);
  mainReads=0;labelRefs=[];labelBase=categoryLabels;await assert.rejects(createSubmissionPR(submission,config,adminId),/Published category labels changed/);assert.equal(treeWrites,1);assert.equal(branchCreated,true);assert.equal(pullWrites,0);assert.deepEqual(labelRefs,[baseSha,baseSha,mainSha]);
  labelRefs=[];await assert.rejects(createSubmissionPR(submission,config,adminId),/Published category labels changed/);assert.equal(treeWrites,1);assert.equal(pullWrites,0);assert.deepEqual(labelRefs,[baseSha,mainSha]);
  const groups=JSON.parse(categorySnapshot),extended=[...groups,{index:changed.en[13].length,slug:'fictional-new',keys:['fictional-new']}],collision=JSON.parse(categoryLabels);for(const lang of Object.keys(collision))collision[lang][13].push('Fictional unique '+lang);collision.fr[13][extended.at(-1).index]=collision.fr[13][arcade.index];mainRegistry=JSON.stringify(extended);labelMain=JSON.stringify(collision);labelRefs=[];await assert.rejects(createSubmissionPR(submission,config,adminId),/label ambiguous/);assert.equal(pullWrites,0);assert.deepEqual(labelRefs,[baseSha,mainSha]);

 }finally{global.fetch=previous}
});

test('merge rechecks selected category and 12 labels against observed main before mutation',async()=>{
 const {manageSubmissionPR}=require('../lib/github-app-pr'),previous=global.fetch,head='a'.repeat(40),parent='b'.repeat(40),main='c'.repeat(40),s={...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'};
 const encode=x=>({encoding:'base64',content:Buffer.from(x).toString('base64')}),base=JSON.parse(categorySnapshot),arcade=base.find(g=>g.keys.includes('arcade'));
 let baseCat=categorySnapshot,mainCat=categorySnapshot,baseLabels=categoryLabels,mainLabels=categoryLabels,ancestor='ahead',parents=[{sha:parent}],mainReads=0,prReads=0,mainAfter=main,headAfter=head,stateAfter='open',put=0,refs=[],merged=false;
 global.fetch=async(url,options)=>{const u=new URL(url),p=u.pathname;
  if(p==='/app/installations/456/access_tokens')return answer({token:'fictional'});
  if(p.endsWith('/pulls/24')&&options.method==='GET'){prReads++;return answer({html_url:s.pr_url,state:merged?'closed':(prReads>1?stateAfter:'open'),merged_at:merged?'2026-12-06T00:00:00Z':null,head:{sha:prReads>1?headAfter:head,ref:`studio/submission-${s.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}})}
  if(p.endsWith('/git/commits/'+head))return answer({sha:head,parents,tree:{sha:headTreeSha}});
  if(p.endsWith('/git/commits/'+parent))return answer({sha:parent,tree:{sha:baseTreeSha}});
  if(p.endsWith('/git/trees/'+baseTreeSha))return answer(fictionalTree(baseTreeSha,original,'{}'));
  if(p.endsWith('/git/trees/'+headTreeSha))return answer(fictionalTree(headTreeSha,require('../lib/submission-catalog').addSubmissionToCatalog(original,s),JSON.stringify({[s.url]:{source:s.desc,vi:s.desc}},null,2)+'\n'));
  if(p.endsWith('/git/ref/heads/main'))return answer({object:{sha:++mainReads===1?main:mainAfter}});
  if(p.endsWith(`/compare/${parent}...${main}`))return answer({status:ancestor});
  if(p.endsWith(`/compare/${parent}...${head}`))return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
  if(p.endsWith('/contents/index.html'))return answer(encode(u.searchParams.get('ref')===parent?original:require('../lib/submission-catalog').addSubmissionToCatalog(original,submission)));
  if(p.endsWith('/contents/data/descriptions-vi.json'))return answer(encode(u.searchParams.get('ref')===parent?'{}':JSON.stringify({[submission.url]:{source:submission.desc,vi:submission.desc}},null,2)+'\n'));
  if(p.endsWith('/contents/data/categories.json')){const ref=u.searchParams.get('ref');refs.push(['categories',ref]);return answer(encode(ref===parent?baseCat:mainCat))}
  if(p.endsWith('/contents/data/translations.json')){const ref=u.searchParams.get('ref');refs.push(['labels',ref]);return answer(encode(ref===parent?baseLabels:mainLabels))}
  if(p.endsWith('/pulls/24/merge')){put++;merged=true;assert.equal(JSON.parse(options.body).sha,head);return answer({merged:true})}
  if(p.endsWith('/issues/24/comments')&&options.method==='GET')return answer([]);
  if(p.endsWith('/issues/24/comments')&&options.method==='POST')return answer({},201);
  throw Error('Unexpected simulated request '+p);
 };
 const reset=()=>{mainReads=0;prReads=0;refs=[];merged=false;put=0};
 try{
  const labels=JSON.parse(categoryLabels);for(const lang of Object.keys(labels)){const copy=structuredClone(labels);copy[lang][13][arcade.index]+=' changed';mainLabels=JSON.stringify(copy);reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/labels changed/,lang);assert.equal(put,0)}mainLabels=categoryLabels;
  // A different or newly added category can acquire the same display name
  // even while the selected category itself remains unchanged.
  for(const lang of Object.keys(labels)){const copy=structuredClone(labels);copy[lang][13][base[0].index]=labels[lang][13][arcade.index];mainLabels=JSON.stringify(copy);reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/label ambiguous/,lang);assert.equal(put,0)}
  const extended=[...base,{index:labels.en[13].length,slug:'fictional-new',keys:['fictional-new']}],extendedLabels=structuredClone(labels);for(const lang of Object.keys(extendedLabels))extendedLabels[lang][13].push('Fictional unique '+lang);extendedLabels.en[13][extended.at(-1).index]=' ＡＲＣＡＤＥ ';mainCat=JSON.stringify(extended);mainLabels=JSON.stringify(extendedLabels);reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/label ambiguous/);assert.equal(put,0);mainCat=categorySnapshot;mainLabels=categoryLabels;
  mainCat=JSON.stringify(base.filter(x=>!x.keys.includes('arcade')));reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/not in published/);assert.equal(put,0);mainCat=categorySnapshot;
  baseLabels='{}';reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/Invalid category translations/);assert.equal(put,0);baseLabels=categoryLabels;
  ancestor='diverged';reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/not an ancestor/);assert.equal(put,0);ancestor='ahead';
  parents=[{sha:parent},{sha:main}];reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/branch history/);assert.equal(put,0);parents=[{sha:parent}];
  mainAfter='d'.repeat(40);reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/Main changed/);assert.equal(put,0);mainAfter=main;
  headAfter='d'.repeat(40);reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/PR changed/);assert.equal(put,0);headAfter=head;
  stateAfter='closed';reset();await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/PR changed/);assert.equal(put,0);stateAfter='open';
  reset();await assert.rejects(manageSubmissionPR({...s,categoria:null},config,'merge',head,adminId,'note'),/Invalid category registry/);assert.equal(put,0);
  const unrelated=JSON.parse(categoryLabels);unrelated.en[13][base[0].index]+=' unrelated';mainLabels=JSON.stringify(unrelated);reset();assert.equal((await manageSubmissionPR(s,config,'merge',head,adminId,'note')).status,'pr_merged');assert.equal(put,1);assert.deepEqual(refs,[['categories',parent],['categories',main],['labels',parent],['labels',main]]);
 }finally{global.fetch=previous}
});

test('merge rejects modified PR content or mismatched server submission before a GitHub write',async()=>{
 const {manageSubmissionPR}=require('../lib/github-app-pr'),{addSubmissionToCatalog}=require('../lib/submission-catalog'),previous=global.fetch,head='a'.repeat(40),parent='e'.repeat(40),s={...submission,pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/24'};
 const encode=x=>({encoding:'base64',content:Buffer.from(x).toString('base64')}),goodChanges={status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]};
 let changes=structuredClone(goodChanges),baseHtml=original,branchHtml=addSubmissionToCatalog(original,s),baseDescriptions='{}',branchDescriptions=JSON.stringify({[s.url]:{source:s.desc,vi:s.desc}},null,2)+'\n',writes=0,merged=false,paths=[],treeFault='',fileFault='';
 global.fetch=async(url,options)=>{const u=new URL(url),p=u.pathname;
  if(p==='/app/installations/456/access_tokens')return answer({token:'fictional'});
  if(p.endsWith('/pulls/24')&&options.method==='GET')return answer({html_url:s.pr_url,state:merged?'closed':'open',merged_at:merged?'2026-12-06T00:00:00Z':null,head:{sha:head,ref:`studio/submission-${s.id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}});
  if(p.endsWith('/git/commits/'+head))return answer({sha:head,parents:[{sha:parent}],tree:{sha:headTreeSha}});
  if(p.endsWith('/git/commits/'+parent))return answer({sha:parent,tree:{sha:baseTreeSha}});
  if(p.endsWith('/git/trees/'+baseTreeSha))return answer(fictionalTree(baseTreeSha,baseHtml,baseDescriptions));
  if(p.endsWith('/git/trees/'+headTreeSha)){
   const tree=fictionalTree(headTreeSha,branchHtml,branchDescriptions);
   if(treeFault==='truncated')tree.truncated=true;
   if(treeFault==='extra')tree.tree.push({path:'hidden',mode:'100644',type:'blob',sha:'8'.repeat(40)});
   if(treeFault==='mode')tree.tree.find(e=>e.path==='index.html').mode='100755';
   if(treeFault==='digest')tree.tree.find(e=>e.path==='index.html').sha='8'.repeat(40);
   if(treeFault==='large')return new Response('{}',{status:200,headers:{'content-length':String(16*1024*1024+1)}});
   if(treeFault==='stream')return new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(16*1024*1024+1));c.close()}}),{status:200});
   return answer(tree);
  }
  if(p.endsWith('/git/ref/heads/main'))return answer({object:{sha:parent}});
  if(p.endsWith(`/compare/${parent}...${parent}`))return answer({status:'identical'});
  if(p.endsWith(`/compare/${parent}...${head}`))return answer(changes);
  if(p.endsWith('/contents/data/categories.json'))return answer(encode(categorySnapshot));
  if(p.endsWith('/contents/data/translations.json'))return answer(encode(categoryLabels));
  if(p.endsWith('/contents/index.html')){const ref=u.searchParams.get('ref');paths.push(['index',ref]);if(ref===head&&fileFault==='digest')return answer({encoding:'base64',content:Buffer.from(branchHtml).toString('base64'),size:Buffer.byteLength(branchHtml),sha:'0'.repeat(40)});if(ref===head&&fileFault==='utf8')return answer({encoding:'base64',content:'/w=='});if(ref===head&&fileFault==='oversize')return new Response('{}',{status:200,headers:{'content-length':String(2*1024*1024+1)}});return answer(encode(ref===parent?baseHtml:branchHtml))}
  if(p.endsWith('/contents/data/descriptions-vi.json')){paths.push(['desc',u.searchParams.get('ref')]);return answer(encode(u.searchParams.get('ref')===parent?baseDescriptions:branchDescriptions))}
  if(p.endsWith('/pulls/24/merge')){writes++;merged=true;return answer({merged:true})}
  if(p.endsWith('/issues/24/comments')&&options.method==='GET')return answer([]);
  if(p.endsWith('/issues/24/comments')&&options.method==='POST')return answer({},201);
  throw Error('Unexpected simulated request '+p);
 };
 try{
  for(const mutate of [c=>c.files.push({filename:'evil.js',status:'added'}),c=>c.files[0].status='renamed',c=>c.files[0].previous_filename='old',c=>c.total_commits=2,c=>c.files[1]=c.files[0],c=>delete c.files]){changes=structuredClone(goodChanges);mutate(changes);await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/Unexpected submission branch changes/);assert.equal(writes,0)}changes=structuredClone(goodChanges);
  branchHtml+='<!-- unexpected -->';await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/branch content changed/);branchHtml=addSubmissionToCatalog(original,s);
  branchDescriptions=JSON.stringify({[s.url]:{source:s.desc,vi:'altered'}});await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/branch content changed/);branchDescriptions=JSON.stringify({[s.url]:{source:s.desc,vi:s.desc}},null,2)+'\n';
  baseDescriptions=JSON.stringify({[s.url]:{source:s.desc,vi:s.desc}});await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/duplicate base translation/);baseDescriptions='{}';
  for(const patch of [{titolo:'Changed title'},{url:'https://example.invalid/changed'},{img:'https://example.invalid/image'},{desc:'Changed description'},{categoria:'puzzle'}]){await assert.rejects(manageSubmissionPR({...s,...patch},config,'merge',head,adminId,'note'),/branch content changed/);assert.equal(writes,0)}
  for(const fault of ['digest','utf8','oversize']){fileFault=fault;await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/Invalid GitHub file content/,fault);assert.equal(writes,0)}fileFault='';
  for(const fault of ['truncated','extra','mode','digest','large','stream']){treeFault=fault;await assert.rejects(manageSubmissionPR(s,config,'merge',head,adminId,'note'),/tree requires manual review|tree too large/,fault);assert.equal(writes,0)}treeFault='';
  paths=[];assert.equal((await manageSubmissionPR(s,config,'merge',head,adminId,'note')).status,'pr_merged');assert.equal(writes,1);assert.deepEqual(paths,[['index',parent],['desc',parent],['index',head],['desc',head]]);
 }finally{global.fetch=previous}
});

test('PR creation detects main or branch movement before lookup, before write, and after write',async()=>{
 const {submissionBody}=require('../lib/github-app-pr'),{addSubmissionToCatalog}=require('../lib/submission-catalog');
 const previous=global.fetch,head='a'.repeat(40),parent='b'.repeat(40),other='c'.repeat(40),branch=`studio/submission-${submission.id}`;
 const html=addSubmissionToCatalog(original,submission),translation=JSON.stringify({[submission.url]:{source:submission.desc,vi:submission.desc}},null,2)+'\n',encode=x=>({encoding:'base64',content:Buffer.from(x).toString('base64')});
 let phase='',changed='',headRef=head,mainRef=parent,reads=0,writes=0,pr=null,conflict=false;
 const trigger=at=>{if(phase===at){if(changed==='branch')headRef=other;else if(changed==='branch-missing')headRef=null;else if(changed==='main')mainRef=other;else if(changed==='invalid')mainRef=null}};
 global.fetch=async(url,options)=>{const u=new URL(url),p=u.pathname,method=options.method;
  if(p==='/app/installations/456/access_tokens')return answer({token:'fictional'});
  if(p.endsWith('/git/ref/heads/'+branch))return headRef===null?answer({},404):answer({object:{sha:headRef}});
  if(p.endsWith('/git/ref/heads/main'))return answer({object:{sha:mainRef}});
  if(p.endsWith('/git/commits/'+head))return answer({sha:head,parents:[{sha:parent}],tree:{sha:headTreeSha}});
  if(p.endsWith('/git/commits/'+parent))return answer({sha:parent,tree:{sha:baseTreeSha}});
  if(p.endsWith('/git/trees/'+baseTreeSha))return answer(fictionalTree(baseTreeSha,original,'{}'));
  if(p.endsWith('/git/trees/'+headTreeSha)){trigger('after-tree');return answer(fictionalTree(headTreeSha,html,translation))}
  if(p.endsWith(`/compare/${parent}...${parent}`))return answer({status:'identical'});
  if(p.endsWith(`/compare/${parent}...${head}`))return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
  if(p.endsWith('/contents/data/categories.json'))return answer(encode(categorySnapshot));
  if(p.endsWith('/contents/data/translations.json'))return answer(encode(categoryLabels));
  if(p.endsWith('/contents/index.html'))return answer(encode(u.searchParams.get('ref')===parent?original:html));
  if(p.endsWith('/contents/data/descriptions-vi.json'))return answer(encode(u.searchParams.get('ref')===parent?'{}':translation));
  if(p.endsWith('/pulls')&&method==='GET'){reads++;trigger('after-find');return answer(pr?[pr]:[])}
  if(p.endsWith('/pulls')&&method==='POST'){writes++;pr={html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/777',state:'open',merged_at:null,body:submissionBody(submission,adminId),head:{sha:head,ref:branch,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}};trigger('after-write');return conflict?answer({message:'already exists'},422):answer(pr,201)}
  throw Error('Unexpected mock request '+p);
 };
 try{
  for(const at of ['after-tree','after-find','after-write'])for(const kind of ['main','branch','branch-missing','invalid']){
   phase=at;changed=kind;headRef=head;mainRef=parent;reads=0;writes=0;pr=null;
   await assert.rejects(createSubmissionPR(submission,config,adminId),kind==='branch'?/Submission branch changed/:kind==='branch-missing'?/GitHub request failed \(404\)/:/Main changed/,`${at}:${kind}`);
   assert.equal(reads,at==='after-tree'?0:1,`${at}:${kind}`);assert.equal(writes,at==='after-write'?1:0,`${at}:${kind}`);
   if(at==='after-write'){
    // A failed final check can follow a completed PR creation. Once the refs
    // are restored, recovery must reuse that PR rather than create another.
    phase='';headRef=head;mainRef=parent;assert.equal(await createSubmissionPR(submission,config,adminId),pr.html_url);assert.equal(writes,1);
   }
  }
  // A competing PR create may return 422. Discover it and recheck refs; a
  // changed ref is still uncertain even though a PR may already exist.
  for(const kind of ['none','main','branch']){
   phase=kind==='none'?'':'after-write';changed=kind;conflict=true;headRef=head;mainRef=parent;reads=0;writes=0;pr=null;
   if(kind==='none')assert.equal(await createSubmissionPR(submission,config,adminId),'https://github.com/khanhlegood2/giochi-playcombo/pull/777');
   else await assert.rejects(createSubmissionPR(submission,config,adminId),kind==='main'?/Main changed/:/Submission branch changed/);
   assert.equal(writes,1);assert.equal(reads,2);
  }
 }finally{global.fetch=previous}
});
