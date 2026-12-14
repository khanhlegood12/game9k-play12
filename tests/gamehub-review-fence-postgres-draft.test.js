'use strict';
// Local disposable PostgreSQL only; no live database or PostgREST.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,user='11111111-1111-4111-8111-111111111111',game='22222222-2222-4222-8222-222222222222';
test('review preparation fences both transaction orderings across PostgreSQL sessions',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'gamehub-fence-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c},admin=await connect(),a=await connect(),b=await connect();
  await admin.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);await admin.query(fs.readFileSync('supabase/drafts/gamehub_profiles_reviews.sql','utf8'));await admin.query(fs.readFileSync('supabase/drafts/gamehub_review_fence.sql','utf8'));await admin.query('insert into auth.users values($1)',[user]);await admin.query('insert into public.game9k_hub_catalog_draft(id,source_key) values($1,$2)',[game,'a'.repeat(64)]);
  await admin.query(`grant execute on function public.game9k_hub_save_profile_draft(uuid,uuid,text,text,text,text,boolean,boolean,boolean),public.game9k_hub_own_review_draft(uuid,uuid),public.game9k_hub_prepare_review_draft(uuid,uuid),public.game9k_hub_fenced_save_review_draft(uuid,uuid,uuid,uuid,uuid,integer,text,boolean) to authenticated`);
  for(const c of [a,b]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[user])}
  const profile=(await a.query("select public.game9k_hub_save_profile_draft($1,null,'sample-user','Sample','','player',true,true,true) v",[user])).rows[0].v;
  const prepare=c=>c.query('select public.game9k_hub_prepare_review_draft($1,$2) v',[user,game]);const save=(c,token,rev,content)=>c.query('select public.game9k_hub_fenced_save_review_draft($1,$2,$3,$4,$5,5,$6,true) v',[user,game,profile,token,rev,content]);const read=c=>c.query('select public.game9k_hub_own_review_draft($1,$2) v',[user,game]);
  const blocked=async c=>{const until=Date.now()+5000;while(Date.now()<until){if((await admin.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected lock wait')};
  // Recovery wins: the old acceptance waits, then cannot write.
  const old=(await prepare(a)).rows[0].v;await a.query('begin');await prepare(a);let pending=save(b,old,null,'Too late');pending.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(pending,/Review unavailable/);assert.equal((await read(b)).rows[0].v,null);
  // Write wins: a later recovery waits for it, then a fresh read sees the row.
  const next=(await prepare(a)).rows[0].v;await a.query('begin');const saved=(await save(a,next,null,'Committed')).rows[0].v;pending=prepare(b);await blocked(b);await a.query('commit');const recovered=(await pending).rows[0].v;assert.equal((await read(b)).rows[0].v.content,'Committed');await assert.rejects(save(b,next,saved,'Replay'),/Review unavailable/);
  // A stale REPEATABLE READ snapshot does not silently accept an older token.
  await b.query('begin isolation level repeatable read');await read(b);await prepare(a);await assert.rejects(save(b,recovered,saved,'Stale snapshot'),e=>e.code==='40001');await b.query('rollback');
  // Counterexample: a mistakenly enabled unfenced writer ignores the slot.
  // It must never coexist with the fenced protocol at activation.
  await admin.query('grant execute on function public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean) to authenticated');await prepare(a);
  const bypass=(await a.query('select public.game9k_hub_save_review_draft($1,$2,$3,$4,5,$5,true) v',[user,game,profile,saved,'Unfenced write'])).rows[0].v;assert.notEqual(bypass,saved);assert.equal((await read(a)).rows[0].v.content,'Unfenced write');
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
