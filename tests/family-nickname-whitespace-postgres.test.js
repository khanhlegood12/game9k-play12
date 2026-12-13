'use strict';
// Optional disposable socket-only PostgreSQL, never a real Supabase project.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const {normalizeProgressNickname}=require('../lib/progress-nickname');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111';
test('socket PostgreSQL rejects blank Unicode family nicknames through SQL and direct table writes',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'family-name-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);
  await c.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);await c.query(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await c.query('insert into auth.users values($1)',[owner]);await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  const {consent_version:version}=(await c.query('select * from public.game9k_prepare_progress_consent($1)',[owner])).rows[0],values=['\u00a0','\u1680','\u200b','\u2007','\u202f','\u3000','\ufeff'];
  // U+200B zero-width space is NOT ECMAScript whitespace and remains an
  // explicitly documented gap; the other values are rejected at both layers.
  for(const name of values.filter(v=>v!=='\u200b')){assert.equal(normalizeProgressNickname(name),null);await assert.rejects(c.query('select public.game9k_enable_progress(true,$1,$2,$3)',[name,owner,version]),/Invalid nickname/)}
  await c.query('select public.game9k_enable_progress(true,$1,$2,$3)',['😀'.repeat(40),owner,version]);const before=(await c.query('select * from public.game9k_progress_profiles')).rows[0];assert.equal(before.nickname,'😀'.repeat(40));await assert.rejects(c.query('select public.game9k_set_progress_nickname($1,$2,$3,$4)',['\u00a0',owner,before.progress_epoch,before.nickname_revision]),/Invalid nickname/);const after=(await c.query('select * from public.game9k_progress_profiles')).rows[0];assert.equal(after.nickname,before.nickname);assert.equal(after.nickname_revision,before.nickname_revision);
  await c.query('reset role');await assert.rejects(c.query('update public.game9k_progress_profiles set nickname=$1 where user_id=$2',['\ufeff',owner]),/check constraint/);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
