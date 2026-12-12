'use strict';
// Optional isolated PostgreSQL test; never accesses the production database.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,admin='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
test('interest insertion and admin closure serialize on the same round',{skip:!bin,timeout:120000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'funding-close-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);const run=(name,args)=>execFileSync(path.join(bin,name),args,{stdio:'pipe'});let started=false;const clients=[];
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootDb=await connect(),a=await connect(),b=await connect(),c=await connect();
  await rootDb.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await rootDb.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await rootDb.query('insert into auth.users values($1),($2),($3)',[admin,user,other]);await rootDb.query('insert into public.game9k_admins values($1)',[admin]);
  const make=async()=>(await rootDb.query("insert into public.game9k_funding_rounds(studio_name,game_title,version,description,status) values('S','G','v1','D','open') returning id")).rows[0].id;
  for(const [session,id] of [[a,admin],[b,user],[c,user]]){await session.query('set role authenticated');await session.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
  const waitBlocked=async c=>{const end=Date.now()+5000;while(Date.now()<end){if((await rootDb.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected row lock wait')};
  const close=(c,id)=>c.query('select public.game9k_close_funding_round($1,$2)',[id,admin]);
  const insert=(c,id,who=user)=>c.query("insert into public.game9k_funding_interest(round_id,user_id,contact) values($1,$2,'fictional@example.invalid')",[id,who]);
  const first=await make();await a.query('begin');await close(a,first);const late=insert(b,first);late.catch(()=>{});await waitBlocked(b);await a.query('commit');await assert.rejects(late);assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_interest where round_id=$1',[first])).rows[0].n,0);
  const second=await make();await b.query('begin');await insert(b,second);const closing=close(a,second);closing.catch(()=>{});await waitBlocked(a);await b.query('commit');await closing;assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_interest where round_id=$1',[second])).rows[0].n,1);
  const third=await make();await a.query('begin');await close(a,third);const afterRollback=insert(b,third);afterRollback.catch(()=>{});await waitBlocked(b);await a.query('rollback');await afterRollback;assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_interest where round_id=$1',[third])).rows[0].n,1);
  await assert.rejects(insert(b,third,other));await assert.rejects(b.query('select public.game9k_fence_funding_interest_insert()'));
  // Identical user/round requests serialize; only one persists after commit.
  const fourth=await make();await b.query('begin');await insert(b,fourth);const duplicate=insert(c,fourth);duplicate.catch(()=>{});await waitBlocked(c);await b.query('commit');await assert.rejects(duplicate,e=>e.code==='23505');assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_interest where round_id=$1',[fourth])).rows[0].n,1);
  // If the first insertion rolls back, the waiter may insert instead; a lock
  // on one round must not block another independent round.
  const fifth=await make(),sixth=await make();await b.query('begin');await insert(b,fifth);await insert(c,sixth);const afterInsertRollback=insert(c,fifth);afterInsertRollback.catch(()=>{});await waitBlocked(c);await b.query('rollback');await afterInsertRollback;assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_interest where round_id in ($1,$2)',[fifth,sixth])).rows[0].n,2);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)run('pg_ctl',['-D',data,'-m','immediate','-w','stop']);fs.rmSync(root,{recursive:true,force:true})}
});
