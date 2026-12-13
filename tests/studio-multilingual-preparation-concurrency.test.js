'use strict';
// Fictional socket-only PostgreSQL, never the live service.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('multilingual metadata and legacy PR claim serialize in both orders and on rollback',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-multilingual-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const control=await connect(),writer=await connect(),reviewer=await connect();
  await control.query(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await control.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await control.query('insert into auth.users values($1),($2)',[owner,admin]);await control.query('insert into public.game9k_admins values($1)',[admin]);await control.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await reviewer.query('set role authenticated');await reviewer.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);for(const c of [writer,reviewer])await c.query("set statement_timeout='10s'");
  const submission=async()=>(await control.query("insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,\"desc\",categoria) values($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','puzzle') returning id",[owner])).rows[0].id;
  const blocked=async c=>{const end=Date.now()+5000;while(Date.now()<end){if((await control.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n)return;await new Promise(r=>setTimeout(r,10))}assert.fail('Expected database lock wait')};
  const insert=id=>writer.query("insert into public.game9k_submission_multilingual values($1,'fr','Français')",[id]),claim=id=>reviewer.query('select public.game9k_claim_submission_pr($1)',[id]);
  let id=await submission();await writer.query('begin');await insert(id);let waiting=claim(id);waiting.catch(()=>{});await blocked(reviewer);await writer.query('commit');await assert.rejects(waiting,/Multilingual publication unavailable/);assert.equal((await control.query('select status from public.game9k_submissions where id=$1',[id])).rows[0].status,'pending');
  id=await submission();await reviewer.query('begin');await claim(id);waiting=insert(id);waiting.catch(()=>{});await blocked(writer);await reviewer.query('commit');await assert.rejects(waiting,/Submission unavailable/);assert.equal((await control.query('select count(*)::int n from public.game9k_submission_multilingual where submission_id=$1',[id])).rows[0].n,0);
  id=await submission();await writer.query('begin');await insert(id);waiting=claim(id);waiting.catch(()=>{});await blocked(reviewer);await writer.query('rollback');await waiting;assert.equal((await control.query('select status from public.game9k_submissions where id=$1',[id])).rows[0].status,'pr_creating');
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
