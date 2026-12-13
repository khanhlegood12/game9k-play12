'use strict';
// Disposable socket-only PostgreSQL, no services or production roles.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const {isMultilingualUrlContractExperiment:validate}=require('../lib/studio-multilingual-url-contract-experiment'),{isStudioInputUrl}=require('../lib/submission-url'),bin=process.env.FAMILY_TEST_PG_BIN;
test('SQL candidate matches JavaScript on socket-only PostgreSQL',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-url-contract-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);let started=false,client;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  client=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await client.connect();await client.query('create role anon;create role authenticated;create role service_role;');await client.query(fs.readFileSync('supabase/drafts/studio_multilingual_url_contract_experiment.sql','utf8'));
  const games=require('../scripts/catalog-maintenance').extractGames(fs.readFileSync('index.html','utf8')),samples=games.flatMap(g=>[g.url,g.img]);
  samples.push('https://example.com:abc','https://[::1]','https://xn--a.com','https://xn--hello.com','https://example.com:65535','https://example.com:65536','https://example.com/é','https://例子.中国/');
  for(let i=1;i<128;i++){const c=String.fromCharCode(i);samples.push(`https://ex${c}ample.com/`,`https://example.com/${c}x`,`https://example.com:${c}80/`)}
  const rows=(await client.query('select value,public.game9k_multilingual_url_contract_experiment(value) ok from unnest($1::text[]) value',[samples])).rows;
  assert.equal(rows.length,samples.length);for(let i=0;i<rows.length;i++){assert.equal(rows[i].ok,validate(samples[i]),JSON.stringify(samples[i]));if(rows[i].ok)assert.equal(isStudioInputUrl(samples[i]),true,JSON.stringify(samples[i]))}
 }finally{if(client)await client.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
