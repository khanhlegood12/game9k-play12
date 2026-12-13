'use strict';
// Contract experiment only: no network, live migration, permissions or writes.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const {isMultilingualUrlContractExperiment:validate}=require('../lib/studio-multilingual-url-contract-experiment'),{isStudioInputUrl}=require('../lib/submission-url');
const positives=['https://example.invalid','https://example.invalid/','https://example.invalid/path?q=a%20b#section','https://A-b.Example.COM:443/a','https://x.example.com:00001/?x=y','https://example.invalid:65535','https://example.invalid/'+ 'x'.repeat(2024)];
const negatives=['','http://example.com','https://','https://example','https://localhost','https://127.0.0.1','https://[::1]/','https://exa_mple.com','https://user:password@example.com','https://example.com@evil.test','https://-x.example','https://x-.example','https://a..example','https://example.123','https://example.c','https://example.example.','https://example.com:','https://example.com:0','https://example.com:65536','https://example.com:123456','https://example.com:abc','https://example.com:80:90','https://example.com\\@evil.test','https://xn--a.com','https://XN--HELLO.com','https://例子.中国/','https://example.com/é','https://example.com/x y','https://example.com/\n','https://example.com/\u00a0','https://'+ 'x'.repeat(64)+'.com','https://example.com/'+ 'x'.repeat(2049)];
test('restrictive candidate rejects ambiguous authority and URL syntax without changing production policy',()=>{
 for(const v of positives){assert.equal(validate(v),true,v);assert.equal(isStudioInputUrl(v),true,v)}for(const v of negatives)assert.equal(validate(v),false,v);
 for(const v of [null,undefined,0,{},[],true])assert.equal(validate(v),false);
 // Deliberate differences, to be reviewed before considering any rollout.
 for(const v of ['https://例子.中国/','https://127.0.0.1','https://example.com/é']){assert.equal(isStudioInputUrl(v),true,v);assert.equal(validate(v),false,v)}
});
test('SQL and JS candidate agree over adversarial and deterministic generated URLs',async()=>{
 const db=new PGlite();try{
  await db.exec('create role anon;create role authenticated;create role service_role;');await db.exec(fs.readFileSync('supabase/drafts/studio_multilingual_url_contract_experiment.sql','utf8'));
  for(const role of ['public','anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,'public.game9k_multilingual_url_contract_experiment(text)','EXECUTE') ok",[role])).rows[0].ok,false,role);
  let seed=0x4b1d;const chars='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_:@%/?#\\ []\n\té';const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed};const games=require('../scripts/catalog-maintenance').extractGames(fs.readFileSync('index.html','utf8'));const samples=[...positives,...negatives,...games.flatMap(g=>[g.url,g.img])];
  for(let i=0;i<3000;i++){let s=i%3===0?'https://example.com/':'https://';const n=random()%70;for(let j=0;j<n;j++)s+=chars[random()%chars.length];samples.push(s)}
  const hostparts=['xn--a','XN--abc','xn--hello','x','a--b','127','0x7f','example','-bad','bad-','x'.repeat(63),'x'.repeat(64)];for(const sub of hostparts)for(const tld of ['com','123','a','invalid','xn--fiqs8s'])samples.push(`https://${sub}.${tld}/x`);
  for(let i=1;i<128;i++){const c=String.fromCharCode(i);samples.push(`https://ex${c}ample.com/`, `https://example.com/${c}x`, `https://example.com:${c}80/`)}
  const rows=(await db.query('select value,public.game9k_multilingual_url_contract_experiment(value) ok from unnest($1::text[]) value',[samples])).rows;assert.equal(rows.length,samples.length);
  for(let i=0;i<rows.length;i++){assert.equal(rows[i].ok,validate(samples[i]),JSON.stringify(samples[i]));if(rows[i].ok)assert.equal(isStudioInputUrl(samples[i]),true,JSON.stringify(samples[i]))}
 }finally{await db.close()}
});

test('existing disabled submission RPC can accept URL strings the publisher rejects',async()=>{
 const db=new PGlite(),{randomUUID}=require('node:crypto'),owner='11111111-1111-4111-8111-111111111111';try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));await db.query('insert into auth.users values($1)',[owner]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);await db.exec('grant execute on function public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text) to authenticated;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  for(const bad of ['https://example.com:abc','https://example.com:65536','https://[broken]/']){
   assert.equal(isStudioInputUrl(bad),false,bad);assert.equal(validate(bad),false,bad);
   const args=[owner,randomUUID(),'Studio','Fictional game',bad,'https://example.invalid/image','English','en',null,'puzzle',null];assert.ok((await db.query('select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',args)).rows[0].id,bad);
  }
  // This deliberately demonstrates a blocker, not approval to grant the RPC.
 }finally{await db.close()}
});
