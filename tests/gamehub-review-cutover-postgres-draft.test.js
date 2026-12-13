'use strict';
// Exploratory concurrency test. Applies drafts only to a private socket cluster.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,user='11111111-1111-4111-8111-111111111111',game='22222222-2222-4222-8222-222222222222';
test('cutover and a previously dispatched unfenced write across PostgreSQL sessions',{skip:!bin,timeout:60000},async(t)=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hub-cutover-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c},admin=await connect(),old=await connect(),ddl=await connect();
  await admin.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);await admin.query(fs.readFileSync('supabase/drafts/gamehub_profiles_reviews.sql','utf8'));await admin.query(fs.readFileSync('supabase/drafts/gamehub_review_fence.sql','utf8'));
  await admin.query('insert into auth.users values($1)',[user]);await admin.query("insert into public.game9k_hub_profiles_draft(user_id,username,display_name,declared_role) values($1,'sample-user','Sample','player')",[user]);await admin.query('insert into public.game9k_hub_catalog_draft(id,source_key) values($1,$2)',[game,'a'.repeat(64)]);const rev=(await admin.query('select revision from public.game9k_hub_profiles_draft where user_id=$1',[user])).rows[0].revision;
  await admin.query('grant execute on function public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean) to authenticated');await old.query('set role authenticated');await old.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await ddl.query("set statement_timeout='8s'");
  await admin.query('begin');await admin.query('select 1 from public.game9k_hub_profiles_draft where user_id=$1 for update',[user]);
  const pending=old.query("select public.game9k_hub_save_review_draft($1,$2,$3,null,5,'Pending',true) v",[user,game,rev]);pending.catch(()=>{});
  const blocked=async c=>{const until=Date.now()+5000;while(Date.now()<until){if((await admin.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected lock wait')};await blocked(old);
  const change=ddl.query(fs.readFileSync('supabase/drafts/gamehub_review_fenced_cutover_experiment.sql','utf8'));change.catch(()=>{});let outcome=await Promise.race([change.then(()=> 'cutover-completed',e=>`cutover-error:${e.code}`),new Promise(resolve=>setTimeout(()=>resolve('cutover-waited'),500))]);
  t.diagnostic(`Cutover behavior while old RPC waits: ${outcome}`);await admin.query('commit');const result=await pending.then(()=> 'old-write-committed',e=>`old-write-error:${e.code}`);await change;
  t.diagnostic(`Old RPC after row lock release: ${result}`);assert.equal((await admin.query("select to_regprocedure('public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean)') v")).rows[0].v,null);
  if(outcome==='cutover-completed')assert.equal(result,'old-write-committed');
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
