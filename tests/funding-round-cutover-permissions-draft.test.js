'use strict';
// Migration/cutover experiment only: disposable PGlite, no real Supabase.
// Revoking INSERT here is deliberately test-local and is NOT a deployment plan.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{PGlite}=require('@electric-sql/pglite'),{Client}=require('pg');
const admin='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',key='33333333-3333-4333-8333-333333333333';
const direct="insert into public.game9k_funding_rounds(studio_name,game_title,version,description,status) values('Fictional Studio','Fictional Game','v1','Fictional description','open') returning id";
const rpc='select public.game9k_create_funding_round_once($1,$2,$3,$4,$5,$6,$7) id',args=[admin,key,'Fictional Studio','Fictional Game','v1','Fictional description','open'];
async function exercise(db){
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(fs.readFileSync('supabase/drafts/funding_round_idempotency.sql','utf8'));
  await db.query('insert into auth.users values($1),($2)',[admin,owner]);await db.query('insert into public.game9k_admins(user_id) values($1)',[admin]);
  const game=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,'Fictional Studio','Fictional Game','https://example.invalid/g','https://example.invalid/i','Fictional description','puzzle') returning id`,[owner])).rows[0].id;
  const as=async id=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
  await as(owner);await assert.rejects(db.query(direct),/row-level security/);const proposal=(await db.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4) id',[game,owner,'v1','Fictional description'])).rows[0].id;
  await as(admin);assert.ok((await db.query(direct)).rows[0].id);
  // Only this disposable fixture is changed: real deployments may include
  // inherited, PUBLIC, column, service or differently owned privileges.
  await db.exec('reset role;revoke insert on public.game9k_funding_rounds from authenticated');await as(admin);
  await assert.rejects(db.query(direct),/permission denied/); // existing UI path breaks
  const created=(await db.query(rpc,args)).rows[0].id;assert.equal((await db.query(rpc,args)).rows[0].id,created);
  await db.query('select public.game9k_review_funding_proposal($1,$2,true,null)',[proposal,admin]);
  const reviewed=(await db.query('select status,round_id from public.game9k_funding_proposals where id=$1',[proposal])).rows[0];assert.equal(reviewed.status,'approved');assert.notEqual(reviewed.round_id,created);
  // Proposal creation uses a separate definer function and does not create
  // one of the new direct-round receipts.
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_funding_round_requests')).rows[0].n,1);assert.equal((await db.query('select count(*)::int n from public.game9k_funding_rounds')).rows[0].n,3);
  // A foreign-key failure must roll back the deletion trigger's redaction.
  await as(owner);await db.query("insert into public.game9k_funding_interest(round_id,user_id,contact,message) values($1,$2,'fake@example.invalid','Fictional')",[created,owner]);await db.exec('reset role');await assert.rejects(db.query('delete from public.game9k_funding_rounds where id=$1',[created]),/foreign key/);const intact=(await db.query('select payload,round_id from public.game9k_funding_round_requests where admin_id=$1 and request_id=$2',[admin,key])).rows[0];assert.ok(intact.payload);assert.equal(intact.round_id,created);
  // Other existing flows remain viable in this local fixture.
  await as(admin);assert.equal((await db.query(rpc,args)).rows[0].id,created);await db.query('select public.game9k_close_funding_round($1,$2)',[created,admin]);assert.equal((await db.query('select status from public.game9k_funding_rounds where id=$1',[created])).rows[0].status,'closed');
  await db.exec('reset role;set role anon');assert.equal((await db.query('select count(*)::int n from public.game9k_funding_rounds')).rows[0].n,3);
  // Table-level REVOKE does not remove pre-existing column grants.
  await db.exec('reset role;grant insert(studio_name,game_title,version,description,status) on public.game9k_funding_rounds to authenticated');await as(admin);assert.ok((await db.query(direct)).rows[0].id);
  await db.exec('reset role;revoke insert(studio_name,game_title,version,description,status) on public.game9k_funding_rounds from authenticated');await as(admin);await assert.rejects(db.query(direct),/permission denied/);
  // Nor does it remove inherited privileges held through another role.
  await db.exec('reset role;create role fictional_writer;grant insert on public.game9k_funding_rounds to fictional_writer;grant fictional_writer to authenticated;revoke insert on public.game9k_funding_rounds from authenticated');await as(admin);assert.ok((await db.query(direct)).rows[0].id);
  await db.exec('reset role;revoke fictional_writer from authenticated');await as(admin);await assert.rejects(db.query(direct),/permission denied/);
  // A direct grant to PUBLIC is another independent privilege source.
  await db.exec('reset role;grant insert on public.game9k_funding_rounds to public');await as(admin);assert.ok((await db.query(direct)).rows[0].id);await as(owner);await assert.rejects(db.query(direct),/row-level security/);await db.exec('reset role;set role anon');await assert.rejects(db.query(direct),/row-level security/);await db.exec('reset role;revoke insert on public.game9k_funding_rounds from public');await as(admin);await assert.rejects(db.query(direct),/permission denied/);
  // Simulate restoring the grant in this fixture only; it reopens the bypass.
  await db.exec('reset role;grant insert on public.game9k_funding_rounds to authenticated');await as(admin);assert.ok((await db.query(direct)).rows[0].id);assert.equal((await db.query(rpc,args)).rows[0].id,created);
}
test('PGlite direct-insert cutover shows compatibility and privilege traps',{timeout:30000},async()=>{
 const db=new PGlite();try{await exercise(db)}finally{await db.close()}
});
test('PostgreSQL direct-insert cutover shows compatibility and privilege traps',{skip:!process.env.FAMILY_TEST_PG_BIN,timeout:120000},async()=>{
 const bin=process.env.FAMILY_TEST_PG_BIN,root=fs.mkdtempSync(path.join(os.tmpdir(),'round-cutover-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);const run=(name,args)=>execFileSync(path.join(bin,name),args,{stdio:'pipe'});let started=false,client;
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  client=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await client.connect();await exercise({query:(...args)=>client.query(...args),exec:sql=>client.query(sql)});
 }finally{await client?.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
