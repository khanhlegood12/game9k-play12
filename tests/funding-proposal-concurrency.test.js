'use strict';
// Optional isolated PostgreSQL instance, fictional identities only.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('concurrent proposal submissions and reviews serialize in isolated PostgreSQL',{skip:!bin,timeout:120000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'funding-proposal-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);const run=(name,args)=>execFileSync(path.join(bin,name),args,{stdio:'pipe'});let started=false;const clients=[];
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootDb=await connect(),a=await connect(),b=await connect(),c=await connect();
  await rootDb.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await rootDb.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await rootDb.query('insert into auth.users values($1),($2)',[owner,admin]);await rootDb.query('insert into public.game9k_admins(user_id) values($1)',[admin]);
  await rootDb.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  const game=(await rootDb.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,'Studio','Game','https://example.invalid/g','https://example.invalid/i','Description','puzzle') returning id`,[owner])).rows[0].id;
  for(const [session,id] of [[a,owner],[b,owner],[c,admin]]){await session.query('set role authenticated');await session.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
  const waitBlocked=async session=>{const end=Date.now()+5000;while(Date.now()<end){if((await rootDb.query('select cardinality(pg_blocking_pids($1)) n',[session.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected transaction lock wait')};
  const submit=(session,version)=>session.query('select public.game9k_submit_funding_proposal($1,$2,$3,$4) id',[game,owner,version,'Fictional description']);
  const review=(session,id,approve)=>session.query('select public.game9k_review_funding_proposal($1,$2,$3,$4)',[id,admin,approve,approve?null:'No']);
  await a.query('begin');const first=(await submit(a,' V1 ')).rows[0].id;const duplicate=submit(b,'v1');duplicate.catch(()=>{});await waitBlocked(b);await a.query('commit');await assert.rejects(duplicate,e=>e.code==='23505');
  // A rolled-back insertion does not prevent the waiting equivalent version.
  await a.query('begin');await submit(a,'v2');const retry=submit(b,'V2');retry.catch(()=>{});await waitBlocked(b);await a.query('rollback');const second=(await retry).rows[0].id;
  // Competing admin decisions lock the proposal; only one round can result.
  await a.query('reset role');await a.query('set role authenticated');await a.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);await a.query('begin');await review(a,first,true);const rival=review(c,first,false);rival.catch(()=>{});await waitBlocked(c);await a.query('commit');await assert.rejects(rival);let rows=(await rootDb.query('select status,round_id from public.game9k_funding_proposals where id=$1',[first])).rows;assert.equal(rows[0].status,'approved');assert.ok(rows[0].round_id);assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_rounds')).rows[0].n,1);
  // If the first review rolls back, a waiting decision can take effect without
  // retaining its rolled-back round.
  await a.query('begin');await review(a,second,true);const afterRollback=review(c,second,false);afterRollback.catch(()=>{});await waitBlocked(c);await a.query('rollback');await afterRollback;rows=(await rootDb.query('select status,round_id from public.game9k_funding_proposals where id=$1',[second])).rows;assert.deepEqual(rows[0],{status:'rejected',round_id:null});assert.equal((await rootDb.query('select count(*)::int n from public.game9k_funding_rounds')).rows[0].n,1);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)run('pg_ctl',['-D',data,'-m','immediate','-w','stop']);fs.rmSync(root,{recursive:true,force:true})}
});
