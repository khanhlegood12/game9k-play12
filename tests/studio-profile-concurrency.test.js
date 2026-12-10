'use strict';
// Optional socket-only disposable PostgreSQL cluster. Never uses production.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('admin cannot approve an outdated profile while an edit commits',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootClient=await connect(),a=await connect(),b=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await rootClient.query(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await rootClient.query('insert into auth.users values($1),($2)',[owner,admin]);await rootClient.query('insert into public.game9k_admins values($1)',[admin]);
  for(const [client,id] of [[a,owner],[b,admin]]){await client.query('set role authenticated');await client.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
  const id=(await a.query("select public.game9k_save_studio_profile($1,null,'Studio','Original',null) id",[owner])).rows[0].id;
  let p=(await a.query('select * from public.game9k_studio_profiles')).rows[0];await a.query('select public.game9k_submit_studio_profile($1,$2)',[owner,p.revision]);p=(await a.query('select * from public.game9k_studio_profiles')).rows[0];
  await a.query('begin');await a.query("select public.game9k_save_studio_profile($1,$2,'Studio','Changed',null)",[owner,p.revision]);
  const pending=b.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,admin,p.revision]);pending.catch(()=>{});const pid=b.processID,until=Date.now()+5000;let waiting=false;
  while(Date.now()<until){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[pid])).rows[0].n){waiting=true;break}await new Promise(r=>setTimeout(r,10))}assert.equal(waiting,true);
  await a.query('commit');await assert.rejects(pending,/Profile changed/);p=(await a.query('select * from public.game9k_studio_profiles')).rows[0];assert.equal(p.status,'pending');assert.equal(p.description,'Changed');
  await b.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,admin,p.revision]);assert.equal((await a.query('select status from public.game9k_studio_profiles')).rows[0].status,'approved');
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
