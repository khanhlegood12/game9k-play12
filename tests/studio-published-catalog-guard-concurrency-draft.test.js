'use strict';
// Disposable socket-only PostgreSQL, fictional data, no GitHub or Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('local catalog rebuild and category review serialize in both orders',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-catalog-guard-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};
  const rootClient=await connect(),writer=await connect(),reviewer=await connect(),builder=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await rootClient.query(fs.readFileSync('supabase/migrations/'+f,'utf8'));for(const f of ['studio_submission_details.sql','studio_published_catalog_guard.sql'])await rootClient.query(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  await rootClient.query('insert into auth.users values($1),($2)',[owner,admin]);await rootClient.query('insert into public.game9k_admins values($1)',[admin]);await rootClient.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await rootClient.query("insert into public.game9k_published_catalog_snapshot_draft values(true,$1,1,'building')",['a'.repeat(40)]);await rootClient.query("insert into public.game9k_published_categories_draft values('puzzle','puzzle',array['puzzle'])");
  for(const lang of ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'])await rootClient.query("insert into public.game9k_published_category_labels_draft values('puzzle',$1,$2)",[lang,'Existing '+lang]);await rootClient.query("update public.game9k_published_catalog_snapshot_draft set state='ready'");
  for(const [c,id] of [[writer,owner],[reviewer,admin]]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await c.query("set statement_timeout='8s'")}
  async function submission(){const id=(await writer.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','vi','Local',null,'Words') id",[owner])).rows[0].id;return {id,revision:(await writer.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision}}
  async function blocked(c){const end=Date.now()+5000;while(Date.now()<end){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n)return;await new Promise(r=>setTimeout(r,10))}assert.fail('Expected database lock wait')}
  const review=(s,key,name)=>reviewer.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[s.id,s.revision,key,name,admin]);
  const unsupported=await submission();await reviewer.query('begin isolation level repeatable read');await assert.rejects(review(unsupported,'rr-new','New repeatable read'),/Unsupported transaction isolation/);await reviewer.query('rollback');

  let s=await submission();await reviewer.query('begin');await review(s,'first-new','Fresh name');const rebuild=builder.query("update public.game9k_published_catalog_snapshot_draft set state='building'");rebuild.catch(()=>{});await blocked(builder);await reviewer.query('commit');await rebuild;
  assert.equal((await rootClient.query('select state from public.game9k_published_catalog_snapshot_draft')).rows[0].state,'building');await rootClient.query("update public.game9k_published_catalog_snapshot_draft set state='ready'");
  s=await submission();await builder.query('begin');await builder.query("update public.game9k_published_catalog_snapshot_draft set state='building'");await builder.query("update public.game9k_published_category_labels_draft set label='Collision name' where category_key='puzzle' and language='en'");await builder.query("update public.game9k_published_catalog_snapshot_draft set state='ready',source_sha=$1",['b'.repeat(40)]);
  const racing=review(s,'second-new','Collision name');racing.catch(()=>{});await blocked(reviewer);await builder.query('commit');await assert.rejects(racing,/Published category collision/);
  assert.equal((await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[s.id])).rows[0].category_reviewed,false);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_category_reservations_draft where submission_id=$1',[s.id])).rows[0].n,0);
  // A rolled-back fixture rebuild must not make its uncommitted labels block a review.
  s=await submission();await builder.query('begin');await builder.query("update public.game9k_published_catalog_snapshot_draft set state='building'");await builder.query("update public.game9k_published_category_labels_draft set label='Transient label' where category_key='puzzle' and language='en'");await builder.query("update public.game9k_published_catalog_snapshot_draft set state='ready'");
  const afterRollback=review(s,'third-new','Transient label');afterRollback.catch(()=>{});await blocked(reviewer);await builder.query('rollback');await afterRollback;
  assert.equal((await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[s.id])).rows[0].category_reviewed,true);

 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
