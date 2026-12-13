'use strict';
// Disposable socket-only PostgreSQL. No network service or production data.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg'),{randomUUID}=require('node:crypto');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('local restrictive legacy policy fences concurrent registration and old clients',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-legacy-guard-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const operator=await connect(),writer=await connect(),reader=await connect();
  await operator.query(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await operator.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));await operator.query('insert into auth.users values($1),($2)',[owner,admin]);await operator.query('insert into public.game9k_admins values($1)',[admin]);await operator.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await operator.query(fs.readFileSync('supabase/drafts/studio_category_registry_cutover_experiment.sql','utf8'));await operator.query(fs.readFileSync('supabase/drafts/studio_legacy_category_insert_guard_experiment.sql','utf8'));await operator.query('grant execute on function public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text) to authenticated');
  await writer.query('set role authenticated');await writer.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await writer.query("set statement_timeout='10s'");await operator.query("set statement_timeout='10s'");
  const old="insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,\"desc\",categoria) values($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English',$2) returning id",submit='select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',args=[owner,randomUUID(),'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','en',null,'fictional-new',null];
  await operator.query('begin');await operator.query("insert into public.game9k_category_registry values('fictional-new')");
  // Neither a privileged uncommitted registry insert nor a permissive policy
  // makes the key available to a direct legacy insert.
  await assert.rejects(writer.query(old,[owner,'fictional-new']),/row-level security/);await assert.rejects(writer.query(submit,args),/Category unavailable/);await operator.query('commit');
  await assert.rejects(writer.query(old,[owner,'fictional-new']),/row-level security/);const id=(await writer.query(submit,args)).rows[0].id;assert.equal((await writer.query(submit,args)).rows[0].id,id);
  await writer.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);await assert.rejects(writer.query('select public.game9k_claim_submission_pr($1)',[id]),/Multilingual publication unavailable/);
  assert.equal((await reader.query('select count(*)::int n from public.game9k_submission_multilingual where submission_id=$1',[id])).rows[0].n,1);
  // Future rollback/removal is not solved by the RLS policy.
  await assert.rejects(operator.query("delete from public.game9k_category_registry where category_key='fictional-new'"),/foreign key constraint/);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
