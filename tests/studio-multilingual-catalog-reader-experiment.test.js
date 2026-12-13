'use strict';
// Entirely fictional GitHub API objects; no HTTP or credentials are used.
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const {readMultilingualCatalogEvidenceExperiment:read}=require('../lib/studio-multilingual-catalog-reader-experiment');
const {createGitHubReadTransportDraft}=require('../lib/studio-github-read-transport-draft');
const base='/repos/khanhlegood2/giochi-playcombo',main='a'.repeat(40),root='b'.repeat(40);
const files={'data/categories.json':fs.readFileSync('data/categories.json','utf8'),'data/translations.json':fs.readFileSync('data/translations.json','utf8')};
function make(){const values=new Map(),calls=[],blob=(value)=>{const bytes=Buffer.from(value);return {sha:crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),encoding:'base64',content:bytes.toString('base64'),size:bytes.length}};const ref={ref:'refs/heads/main',object:{sha:main,type:'commit'}};values.set(`${base}/git/ref/heads/main`,ref);values.set(`${base}/git/commits/${main}`,{sha:main,tree:{sha:root}});const tree={sha:root,truncated:false,tree:[]};for(const [path,text] of Object.entries(files)){const b=blob(text);tree.tree.push({path,type:'blob',mode:'100644',sha:b.sha});values.set(`${base}/git/blobs/${b.sha}`,b)}values.set(`${base}/git/trees/${root}?recursive=1`,tree);return {values,calls,tree,blob,get:async path=>{calls.push(path);if(!values.has(path))throw Error('unknown path');return structuredClone(values.get(path))}}}
const firstBlob=x=>x.values.get(`${base}/git/blobs/${x.tree.tree[0].sha}`),treePath=`${base}/git/trees/${root}?recursive=1`;
test('reads a consistent main commit and verifies bounded regular UTF-8 blobs without writing',async()=>{
 const m=make(),result=await read({get:m.get});assert.equal(result.commitSha,main);assert.equal(result.treeSha,root);assert.equal(result.fixture.source_sha,main);assert.equal(result.fixture.expected_category_count,14);assert.equal(result.blobShas['data/categories.json'],m.tree.tree[0].sha);assert.deepEqual(m.calls,[`${base}/git/ref/heads/main`,`${base}/git/commits/${main}`,treePath,...m.tree.tree.map(x=>`${base}/git/blobs/${x.sha}`),`${base}/git/ref/heads/main`]);
 // Exercise the existing restricted GET adapter with a fictional transport.
 const calls=[];const get=createGitHubReadTransportDraft({token:'fictional-token',fetchImpl:async(url,options)=>{calls.push({url,method:options.method});const u=new URL(url);assert.equal(u.origin,'https://api.github.com');const path=u.pathname+u.search;const value=m.values.get(path);assert.ok(value);const bytes=Buffer.from(JSON.stringify(value));return {status:200,redirected:false,url,headers:new Headers({'content-type':'application/json'}),body:new ReadableStream({start(c){c.enqueue(bytes);c.close()}})}}});const viaTransport=await read({get});assert.deepEqual(viaTransport,result);assert.equal(calls.length,6);assert.ok(calls.every(x=>x.method==='GET'));
});
test('fails closed on inconsistent refs, tree, content and malformed catalog',async()=>{
 const cases=[
  m=>m.values.set(`${base}/git/ref/heads/main`,{ref:'refs/heads/other',object:{type:'commit',sha:main}}),
  m=>m.values.set(`${base}/git/commits/${main}`,{sha:'c'.repeat(40),tree:{sha:root}}),
  m=>m.values.get(treePath).truncated=true,
  m=>m.values.get(treePath).tree.push({...m.tree.tree[0]}),
  m=>m.values.get(treePath).tree[0].mode='120000',
  m=>m.values.get(treePath).tree[0].type='tree',
  m=>m.values.get(treePath).tree.shift(),
  m=>firstBlob(m).sha='c'.repeat(40),
  m=>firstBlob(m).size+=1,
  m=>firstBlob(m).encoding='utf-8',
  m=>firstBlob(m).content='!bad',
  m=>firstBlob(m).content=Buffer.from('wrong').toString('base64'),
  m=>firstBlob(m).size=200001,
  m=>{const b=m.blob(Buffer.from([0xff,0xfe]));m.tree.tree[0].sha=b.sha;m.values.set(`${base}/git/blobs/${b.sha}`,b)},
  m=>{const b=m.blob('{bad JSON');m.tree.tree[0].sha=b.sha;m.values.set(`${base}/git/blobs/${b.sha}`,b)},
  m=>{const b=m.blob(Buffer.from([0,123,125]));m.tree.tree[0].sha=b.sha;m.values.set(`${base}/git/blobs/${b.sha}`,b)}
 ];
 for(const [i,mutate] of cases.entries()){const m=make();mutate(m);await assert.rejects(read({get:m.get}),/Catalog evidence unavailable/,`case ${i}`)}
 await assert.rejects(read(),/Catalog evidence unavailable/);
 const moving=make();let refs=0;const get=async path=>{const value=await moving.get(path);if(path===`${base}/git/ref/heads/main`&&++refs===2)value.object.sha='c'.repeat(40);return value};await assert.rejects(read({get}),/Catalog evidence unavailable/);
 const thrown=make();await assert.rejects(read({get:async()=>{throw Error('sensitive upstream detail')}}),e=>e.message==='Catalog evidence unavailable; manual review required');
});
test('does not accept ambiguous category identities from verified blob bytes',async()=>{
 const m=make(),categories=JSON.parse(files['data/categories.json']);categories[1].slug=categories[0].keys[1];const b=m.blob(JSON.stringify(categories));m.tree.tree[0].sha=b.sha;m.values.set(`${base}/git/blobs/${b.sha}`,b);await assert.rejects(read({get:m.get}),/Catalog evidence unavailable/);
});
test('fictional immutable reads can populate only a disposable local SQL fixture',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),{randomUUID}=crypto,db=new PGlite(),m=make(),owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';try{
  const evidence=await read({get:m.get});await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));for(const f of ['studio_multilingual_reservation_experiment.sql','studio_multilingual_catalog_guard_experiment.sql','studio_multilingual_reservation_recheck_experiment.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  // This fixture loader exists only in the test. It is NOT an importer or
  // authorization mechanism; m.get returned purely invented API responses.
  await db.query("insert into public.game9k_multilingual_catalog_snapshot_experiment values(true,$1,$2,'building')",[evidence.fixture.source_sha,evidence.fixture.expected_category_count]);for(const c of evidence.fixture.categories){await db.query('insert into public.game9k_multilingual_catalog_categories_experiment values($1,$2,$3)',[c.category_key,c.slug,c.aliases]);for(const [lang,label] of Object.entries(c.labels))await db.query('insert into public.game9k_multilingual_catalog_labels_experiment values($1,$2,$3)',[c.category_key,lang,label])}await db.exec("update public.game9k_multilingual_catalog_snapshot_experiment set state='ready'");
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);await db.exec('grant execute on function public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text),public.game9k_multilingual_review_reserved_experiment(uuid,uuid,uuid,uuid,text,text,text),public.game9k_multilingual_reservation_recheck_experiment(uuid,uuid,uuid,text) to authenticated;set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
  const id=(await db.query('select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',[owner,randomUUID(),'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','en',null,null,'Words'])).rows[0].id;await db.exec('reset role');const rev=(await db.query('select review_revision from public.game9k_submission_multilingual where submission_id=$1',[id])).rows[0].review_revision;await db.exec('set role authenticated');await as(admin);const sql='select public.game9k_multilingual_review_reserved_experiment($1,$2,$3,$4,$5,$6,$7) revision';await assert.rejects(db.query(sql,[admin,randomUUID(),id,rev,'new','different-key',evidence.fixture.categories[0].labels.vi]),/Published category collision/);const next=(await db.query(sql,[admin,randomUUID(),id,rev,'new','fresh-words','Fresh words'])).rows[0].revision;
  const check='select public.game9k_multilingual_reservation_recheck_experiment($1,$2,$3,$4) ok';assert.equal((await db.query(check,[admin,id,next,evidence.commitSha])).rows[0].ok,true);await assert.rejects(db.query(check,[admin,id,next,'c'.repeat(40)]),/fixture unavailable/);await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[id]),/Multilingual publication unavailable/);
 }finally{await db.close()}
});
