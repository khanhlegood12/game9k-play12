'use strict';
// Optional disposable socket-only PostgreSQL concurrency experiment. Never use
// an existing database. Granting EXECUTE is test-only, not part of the draft.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,user='11111111-1111-4111-8111-111111111111',game='22222222-2222-4222-8222-222222222222',game2='33333333-3333-4333-8333-333333333333';
test('profile/review writes reject stale races, while a plain read cannot settle an in-flight write',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'gamehub-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c},admin=await connect(),a=await connect(),b=await connect();
  await admin.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);await admin.query(fs.readFileSync('supabase/drafts/gamehub_profiles_reviews.sql','utf8'));
  await admin.query('insert into auth.users values($1)',[user]);await admin.query('insert into public.game9k_hub_catalog_draft(id,source_key) values($1,$3),($2,$4)',[game,game2,'a'.repeat(64),'b'.repeat(64)]);
  await admin.query(`grant execute on function public.game9k_hub_save_profile_draft(uuid,uuid,text,text,text,text,boolean,boolean,boolean),public.game9k_hub_own_profile_draft(uuid),public.game9k_hub_save_review_draft(uuid,uuid,uuid,uuid,integer,text,boolean),public.game9k_hub_own_review_draft(uuid,uuid),public.game9k_hub_public_profile_draft(text) to authenticated`);
  for(const c of [a,b]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[user])}
  const saveProfile=(c,rev,name)=>c.query("select public.game9k_hub_save_profile_draft($1,$2,'test-user',$3,'','player',true,true,true) value",[user,rev,name]);const saveReview=(c,id,content)=>c.query(`select public.game9k_hub_save_review_draft($1,$2,(public.game9k_hub_own_profile_draft(auth.uid())->>'revision')::uuid,null,5,$3,true) value`,[user,id,content]);
  const blocked=async c=>{const until=Date.now()+5000;while(Date.now()<until){if((await admin.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n>0)return;await new Promise(r=>setTimeout(r,10))}throw Error('Expected lock wait')};
  for(const bad of ['\u00a0','\u00a0Visible','Bad\u0085Name','Bad\u202eName'])await assert.rejects(saveProfile(a,null,bad),/Profile unavailable/);
  const initial=(await saveProfile(a,null,'First')).rows[0].value;await a.query('begin');await saveProfile(a,initial,'Winner');let pending=saveProfile(b,initial,'Stale');pending.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(pending,/Profile unavailable/);assert.equal((await b.query('select public.game9k_hub_own_profile_draft($1) value',[user])).rows[0].value.name,'Winner');
  // An already-open REPEATABLE READ snapshot can still expose a formerly
  // public profile after privacy changes. This documents a release blocker,
  // not delivery-time revocation safety.
  await b.query('begin isolation level repeatable read');assert.equal((await b.query("select public.game9k_hub_public_profile_draft('test-user') v")).rows[0].v.name,'Winner');
  let visibleRevision=(await a.query('select public.game9k_hub_own_profile_draft($1) v',[user])).rows[0].v.revision;
  const privateRevision=(await a.query("select public.game9k_hub_save_profile_draft($1,$2,'test-user','Winner','','player',false,true,true) v",[user,visibleRevision])).rows[0].v;
  assert.equal((await b.query("select public.game9k_hub_public_profile_draft('test-user') v")).rows[0].v.name,'Winner');await b.query('commit');assert.equal((await b.query("select public.game9k_hub_public_profile_draft('test-user') v")).rows[0].v,null);
  await saveProfile(a,privateRevision,'Winner');
  // A review confirmed against the previous public/private profile cannot
  // race past a profile update that commits while the review is waiting.
  const profileRevision=(await b.query('select public.game9k_hub_own_profile_draft($1) value',[user])).rows[0].value.revision;
  await a.query('begin');await a.query("select public.game9k_hub_save_profile_draft($1,$2,'test-user','Winner','','player',false,true,true)",[user,profileRevision]);
  pending=saveReview(b,game2,'Old privacy setting');pending.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(pending,/Review unavailable/);
  // The first request may have been dispatched even if its response is lost.
  // A concurrent plain read sees no row before that transaction commits.
  await a.query('begin');await saveReview(a,game,'First');assert.equal((await b.query('select public.game9k_hub_own_review_draft($1,$2) value',[user,game])).rows[0].value,null);pending=saveReview(b,game,'Duplicate');pending.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(pending,/Review unavailable/);assert.equal((await b.query('select public.game9k_hub_own_review_draft($1,$2) value',[user,game])).rows[0].value.content,'First');
  // Withdrawal and saving lock the same game row; the waiting writer must
  // recheck active after the withdrawal commits (READ COMMITTED).
  await admin.query('begin');await admin.query('update public.game9k_hub_catalog_draft set active=false where id=$1',[game2]);pending=saveReview(b,game2,'Withdrawn');pending.catch(()=>{});await blocked(b);await admin.query('commit');await assert.rejects(pending,/Review unavailable/);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
