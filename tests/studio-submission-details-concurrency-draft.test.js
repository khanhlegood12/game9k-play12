'use strict';
// Disposable, socket-only PostgreSQL, with fictional data; never live Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',admin2='33333333-3333-4333-8333-333333333333';
test('draft category decisions serialize with competing reviewers and PR claims',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-category-pg-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;
 const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c};const rootClient=await connect(),writer=await connect(),a=await connect(),b=await connect();
  await rootClient.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await rootClient.query(fs.readFileSync('supabase/migrations/'+file,'utf8'));await rootClient.query(fs.readFileSync('supabase/drafts/studio_submission_details.sql','utf8'));
  await rootClient.query('insert into auth.users values($1),($2),($3)',[owner,admin,admin2]);await rootClient.query('insert into public.game9k_admins values($1),($2)',[admin,admin2]);await rootClient.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  for(const [c,id] of [[writer,owner],[a,admin],[b,admin2]]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
  async function submission(){const r=await writer.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/i','English','vi','Việt',null,'Word games') id",[owner]);const id=r.rows[0].id,revision=(await writer.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision;return {id,revision}}
  async function blocked(c){const until=Date.now()+5000;while(Date.now()<until){if((await rootClient.query('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n)return;await new Promise(r=>setTimeout(r,10))}assert.fail('Expected database lock wait')}
  const review='select public.game9k_review_category_draft($1,$2,$3,$4,$5)';const reviewBy=(client,args)=>client.query(review,[...args,client===a?admin:admin2]);let s=await submission();
  await a.query('begin');await reviewBy(a,[s.id,s.revision,'word-games','Word games']);const competing=reviewBy(b,[s.id,s.revision,'arcade',null]);competing.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(competing,/Category review stale/);
  let row=(await rootClient.query('select categoria,status from public.game9k_submissions where id=$1',[s.id])).rows[0];assert.equal(row.categoria,'word-games');assert.equal(row.status,'pending');
  // Different submissions can race to reserve the same proposed category.
  const first=await submission(),second=await submission();await a.query('begin');await reviewBy(a,[first.id,first.revision,'number-games','Number games']);
  const duplicate=reviewBy(b,[second.id,second.revision,'different-key','\u00a0Ｎｕｍｂｅｒ　ｇａｍｅｓ\ufeff']);duplicate.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(duplicate,/Category reservation conflict/);
  const unchanged=(await rootClient.query('select categoria,status from public.game9k_submissions where id=$1',[second.id])).rows[0];assert.equal(unchanged.categoria,'puzzle');assert.equal(unchanged.status,'pending');
  const secondDetail=(await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[second.id])).rows[0];assert.equal(secondDetail.category_reviewed,false);
  await assert.rejects(reviewBy(b,[second.id,second.revision,'other-key','NUMBER GAMES']),/Category reservation conflict/);
  await reviewBy(b,[second.id,second.revision,'arcade',null]);
  // The database default is C here: neutral ICU lowercasing must still make
  // a Cyrillic uppercase/lowercase race conflict on distinct route keys.
  assert.equal((await rootClient.query(`select lower('МОСКВА' collate pg_catalog."C") result`)).rows[0].result,'МОСКВА');
  const ru1=await submission(),ru2=await submission();await a.query('begin');await reviewBy(a,[ru1.id,ru1.revision,'moscow-one','МОСКВА']);
  const ruRace=reviewBy(b,[ru2.id,ru2.revision,'moscow-two','москва']);ruRace.catch(()=>{});await blocked(b);await a.query('commit');await assert.rejects(ruRace,/Category reservation conflict/);
  assert.equal((await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[ru2.id])).rows[0].category_reviewed,false);
  const ruRollback=await submission(),ruAfter=await submission();await a.query('begin');await reviewBy(a,[ruRollback.id,ruRollback.revision,'petersburg-one','ПЕТЕРБУРГ']);
  const ruWait=reviewBy(b,[ruAfter.id,ruAfter.revision,'petersburg-two','петербург']);ruWait.catch(()=>{});await blocked(b);await a.query('rollback');await ruWait;
  assert.equal((await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[ruRollback.id])).rows[0].category_reviewed,false);

  const corpus=['МОСКВА','İ','ΟΣ','STRAẞE','CAFÉ','ＡＢＣ','\u00a0Ｗｏｒｄｓ\ufeff',...Object.values(require('../data/translations.json')).flatMap(v=>require('../data/categories.json').map(g=>v[13][g.index].toUpperCase()))];
  const actual=(await rootClient.query(`select value, pg_catalog.lower(pg_catalog.normalize(public.game9k_trim_description_draft(value),'NFKC') collate pg_catalog."und-x-icu") collate pg_catalog."C" result from unnest($1::text[]) value`,[corpus])).rows;
  for(const row of actual)assert.equal(row.result,row.value.trim().normalize('NFKC').toLowerCase(),row.value);
  // Simulate an ICU version drift using only the disposable cluster. Refreshing
  // collation metadata alone must not alter the separately pinned snapshot.
  const guarded=await submission(),priorRevision=(await reviewBy(a,[guarded.id,guarded.revision,'guarded-key','Guarded name'])).rows[0].game9k_review_category_draft;
  const pinned=(await rootClient.query('select * from public.game9k_category_collation_snapshot_draft')).rows[0];
  await rootClient.query("update public.game9k_category_collation_snapshot_draft set icu_version='fictional-old-version'");
  await rootClient.query('alter collation pg_catalog."und-x-icu" refresh version');
  await assert.rejects(reviewBy(a,[guarded.id,priorRevision,'different-guard','Different name']),/Category collation unavailable/);
  assert.deepEqual((await rootClient.query('select category_key,category_name from public.game9k_category_reservations_draft where submission_id=$1',[guarded.id])).rows,[{category_key:'guarded-key',category_name:'Guarded name'}]);
  await b.query("select public.game9k_reject_submission($1,'Fictional reason')",[guarded.id]);assert.equal((await rootClient.query('select count(*)::int n from public.game9k_category_reservations_draft where submission_id=$1',[guarded.id])).rows[0].n,0);
  await rootClient.query('update public.game9k_category_collation_snapshot_draft set icu_version=$1,server_version=$2',[pinned.icu_version,pinned.server_version]);


  // Rolling back the winning review must release the tentative reservation.
  const roll=await submission(),after=await submission();await a.query('begin');await reviewBy(a,[roll.id,roll.revision,'logic-games','Logic games']);
  const afterRollback=reviewBy(b,[after.id,after.revision,'logic-games','Logic games']);afterRollback.catch(()=>{});await blocked(b);await a.query('rollback');await afterRollback;
  assert.equal((await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[roll.id])).rows[0].category_reviewed,false);
  assert.equal((await rootClient.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[after.id])).rows[0].category_reviewed,true);
  s=await submission();await a.query('begin');await reviewBy(a,[s.id,s.revision,'arcade',null]);const claim=b.query('select (public.game9k_claim_submission_pr($1)).*',[s.id]);claim.catch(()=>{});await blocked(b);await a.query('commit');const claimed=(await claim).rows[0];assert.equal(claimed.status,'pr_creating');assert.equal(claimed.categoria,'arcade');
  s=await submission();await assert.rejects(b.query('select public.game9k_claim_submission_pr($1)',[s.id]),/Category review required/);row=(await rootClient.query('select categoria,status from public.game9k_submissions where id=$1',[s.id])).rows[0];assert.equal(row.status,'pending');assert.equal(row.categoria,'puzzle');
  s=await submission();await a.query('begin');await reviewBy(a,[s.id,s.revision,'arcade',null]);const reject=b.query("select public.game9k_reject_submission($1,'Reason')",[s.id]);reject.catch(()=>{});await blocked(b);await a.query('rollback');await reject;row=(await rootClient.query('select categoria,status from public.game9k_submissions where id=$1',[s.id])).rows[0];assert.equal(row.status,'rejected');assert.equal(row.categoria,'puzzle');await assert.rejects(reviewBy(a,[s.id,s.revision,'arcade',null]),/Submission unavailable/);
  // Reviews of two submissions that try to swap reserved keys acquire the
  // same guard before any row/reservation mutation. Both get a clean conflict,
  // rather than each holding one deleted reservation and deadlocking.
  const left=await submission(),right=await submission();await reviewBy(a,[left.id,left.revision,'left-games','Left games']);await reviewBy(b,[right.id,right.revision,'right-games','Right games']);
  const latestLeft=(await rootClient.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[left.id])).rows[0].review_revision;
  const latestRight=(await rootClient.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[right.id])).rows[0].review_revision;
  await a.query('reset role;begin');await a.query('select id from public.game9k_category_decision_guard_draft where id=true for update');await a.query('set role authenticated');
  const rightSwap=reviewBy(b,[right.id,latestRight,'left-games','Left games']);rightSwap.catch(()=>{});await blocked(b);
  await assert.rejects(reviewBy(a,[left.id,latestLeft,'right-games','Right games']),/Category reservation conflict/);await a.query('rollback');await assert.rejects(rightSwap,/Category reservation conflict/);
  const finalRows=(await rootClient.query('select categoria from public.game9k_submissions where id in ($1,$2) order by categoria',[left.id,right.id])).rows.map(x=>x.categoria);assert.deepEqual(finalRows,['left-games','right-games']);
  // A transaction with a snapshot taken before another decision must not
  // overwrite that later decision; serialization failure is acceptable.
  const stale=await submission();await b.query('begin isolation level repeatable read');await b.query('select * from public.game9k_submission_details_draft where submission_id=$1',[stale.id]);
  await reviewBy(a,[stale.id,stale.revision,'arcade',null]);await assert.rejects(reviewBy(b,[stale.id,stale.revision,'racing',null]),error=>error.code==='40001'||/stale/.test(error.message));await b.query('rollback');
  assert.equal((await rootClient.query('select categoria from public.game9k_submissions where id=$1',[stale.id])).rows[0].categoria,'arcade');


 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
