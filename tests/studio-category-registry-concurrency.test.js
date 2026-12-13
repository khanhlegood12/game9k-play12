'use strict';
// Optional disposable socket-only PostgreSQL; no Supabase/GitHub access.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111';
test('schema preparation waits for an old client insert and preserves it',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-category-registry-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const control=await connect(),writer=await connect(),migrator=await connect();
  await control.query(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort().filter(x=>x<'20261218000000'))await control.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await control.query('insert into auth.users values($1)',[owner]);await control.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);await writer.query('set role authenticated');await writer.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await writer.query("set statement_timeout='10s'");await migrator.query("set statement_timeout='10s'");
  const insert="insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,\"desc\",categoria) values($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','Description',$2) returning id";
  await writer.query('begin');const id=(await writer.query(insert,[owner,'puzzle'])).rows[0].id;
  const pending=migrator.query(fs.readFileSync('supabase/migrations/20261218000000_stage_category_registry.sql','utf8'));pending.catch(()=>{});const end=Date.now()+5000;let blocked=false;
  while(Date.now()<end){if((await control.query('select cardinality(pg_blocking_pids($1)) n',[migrator.processID])).rows[0].n){blocked=true;break}await new Promise(r=>setTimeout(r,10))}assert.equal(blocked,true);await writer.query('commit');await pending;
  assert.equal((await control.query('select categoria from public.game9k_submissions where id=$1',[id])).rows[0].categoria,'puzzle');await writer.query(insert,[owner,'arcade']);await assert.rejects(writer.query(insert,[owner,'fictional-new']),/check constraint/);
  assert.equal((await control.query("select count(*)::int n from pg_constraint where conrelid='public.game9k_submissions'::regclass and conname in ('game9k_submissions_categoria_check','game9k_submissions_category_registry_fkey') and convalidated")).rows[0].n,2);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
