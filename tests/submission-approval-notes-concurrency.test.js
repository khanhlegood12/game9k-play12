'use strict';
// Optional isolated PostgreSQL integration: FAMILY_TEST_PG_BIN points to local binaries.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',admin2='33333333-3333-4333-8333-333333333333',url='https://github.com/khanhlegood2/giochi-playcombo/pull/88';
test('approval note retries serialize on submission row with exact deduplication',{skip:!bin,timeout:120000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-notes-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket');fs.mkdirSync(socket);const run=(name,args)=>execFileSync(path.join(bin,name),args,{stdio:'pipe'});let started=false;const clients=[];
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootDb=await connect(),a=await connect(),b=await connect();
  await rootDb.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await rootDb.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await rootDb.query('insert into auth.users values($1),($2),($3)',[owner,admin,admin2]);await rootDb.query('insert into public.game9k_admins values($1),($2)',[admin,admin2]);
  await rootDb.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  const id=(await rootDb.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,pr_url) values ($1,'Studio','Game','https://example.invalid/a','https://example.invalid/b','Desc','puzzle','pr_open',$2) returning id`,[owner,url])).rows[0].id;
  for(const c of [a,b]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[admin])}
  const sync=(c,n)=>c.query('select public.game9k_sync_submission_pr_with_note($1,$2,$3,$4,$5)',[id,url,'pr_merged',null,n]);
  const waitBlocked=async c=>{const end=Date.now()+5000;while(Date.now()<end){if((await rootDb.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected row lock wait')};
  const pair=async(first,second,commit=true)=>{await a.query('begin');await sync(a,first);const pending=sync(b,second);pending.catch(()=>{});await waitBlocked(b);await a.query(commit?'commit':'rollback');await pending};
  await pair('Same','Same');assert.equal((await rootDb.query("select count(*)::int n from public.game9k_submission_history where event_type='approval_note' and note='Same'")).rows[0].n,1);
  await pair('First','Second');await pair('Rolled back','After rollback',false);
  await b.query("select set_config('request.jwt.claim.sub',$1,false)",[admin2]);await pair('Shared','Shared');
  const rows=(await rootDb.query("select note,actor_id from public.game9k_submission_history where event_type='approval_note' order by id")).rows;assert.deepEqual(rows.map(x=>x.note),['Same','First','Second','After rollback','Shared','Shared']);assert.deepEqual(rows.slice(-2).map(x=>x.actor_id),[admin,admin2]);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)run('pg_ctl',['-D',data,'-m','immediate','-w','stop']);fs.rmSync(root,{recursive:true,force:true})}
});
