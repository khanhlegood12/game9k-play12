'use strict';
// Disposable PGlite only. Tests temporarily grant the otherwise disabled RPC.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';
const signature='public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text)',call='select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id';
async function setup(){const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));await db.query('insert into auth.users values($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio'),($2,'Other')",[owner,other]);return db}
const as=async(db,id)=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
const setStatus=async(db,status)=>db.query(`update public.game9k_studio_profiles set status=$1,submitted_at=case when $1='draft' then null else now() end,reviewed_at=case when $1 in ('approved','rejected','suspended') then now() else null end,reviewed_by=case when $1 in ('approved','rejected','suspended') then $3::uuid else null end,reason=case when $1 in ('rejected','suspended') then 'Fictional reason' else null end where user_id=$2`,[status,owner,admin]);
const args=(id=owner)=>[id,randomUUID(),id===owner?'Studio':'Other','Game','https://example.invalid/game','https://example.invalid/image',' English ','fr',' Français ','puzzle',null];
test('disabled RPC has no public grants; fictional activation enforces owner, language and exact retry',async()=>{
 const db=await setup();try{
  for(const role of ['public','anon','authenticated','service_role'])assert.equal((await db.query('select has_function_privilege($1,$2,$3) granted',[role,signature,'EXECUTE'])).rows[0].granted,false,role);
  await as(db,owner);await assert.rejects(db.query(call,args()),/permission denied/);await db.exec('reset role');
  // This GRANT exists only inside this disposable DB, never in the migration.
  await db.exec(`grant execute on function ${signature} to authenticated`);await as(db,owner);
  const input=args(),id=(await db.query(call,input)).rows[0].id;assert.equal((await db.query(call,input)).rows[0].id,id);const changed=[...input];changed[8]='Other';await assert.rejects(db.query(call,changed),/Request key conflict/);
  await assert.rejects(db.query(call,args(other)),/Not authorized/);await assert.rejects(db.query('select * from public.game9k_submission_multilingual'),/permission denied/);await assert.rejects(db.query('select * from public.game9k_multilingual_requests'),/permission denied/);
  await db.exec('reset role');let details=(await db.query('select * from public.game9k_submission_multilingual where submission_id=$1',[id])).rows[0];assert.equal(details.language,'fr');assert.equal(details.local_description,'Français');assert.equal(details.proposed_category,null);const row=(await db.query('select categoria,"desc",studio_profile_id from public.game9k_submissions where id=$1',[id])).rows[0];assert.equal(row.desc,'English');assert.equal(row.categoria,'puzzle');assert.ok(row.studio_profile_id);
  const digest=(await db.query("select encode(payload_digest,'hex') digest from public.game9k_multilingual_requests where submission_id=$1",[id])).rows[0].digest;assert.match(digest,/^[0-9a-f]{64}$/);assert.ok(!digest.includes('Français'));
  await as(db,admin);await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[id]),/Multilingual publication unavailable/);await db.exec('reset role');
  await setStatus(db,'suspended');await as(db,owner);assert.equal((await db.query(call,input)).rows[0].id,id);await assert.rejects(db.query(call,args()),/Studio profile unavailable/);await db.exec('reset role');await setStatus(db,'draft');
  const proposal=args();proposal[7]='en';proposal[8]=null;proposal[9]=null;proposal[10]=' New words ';await as(db,owner);const proposalId=(await db.query(call,proposal)).rows[0].id;await db.exec('reset role');details=(await db.query('select * from public.game9k_submission_multilingual where submission_id=$1',[proposalId])).rows[0];assert.equal(details.language,'en');assert.equal(details.local_description,null);assert.equal(details.proposed_category,'New words');assert.equal((await db.query('select categoria from public.game9k_submissions where id=$1',[proposalId])).rows[0].categoria,'puzzle');await as(db,admin);await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[proposalId]),/Multilingual publication unavailable/);await db.exec('reset role');
  await db.query('delete from public.game9k_submissions where id=$1',[id]);assert.deepEqual((await db.query('select payload_digest,submission_id from public.game9k_multilingual_requests where request_id=$1',[input[1]])).rows,[{payload_digest:null,submission_id:null}]);await as(db,owner);await assert.rejects(db.query(call,input),/Submission no longer available/);await db.exec('reset role');
 }finally{await db.close()}
});
test('profile states, bounds, category choice and failed transactions remain safe in fictional activation',async()=>{
 const db=await setup();try{
  await db.exec(`grant execute on function ${signature} to authenticated`);
  for(const status of ['draft','pending','approved','rejected','suspended']){await setStatus(db,status);await as(db,owner);const p=args();if(status==='suspended')await assert.rejects(db.query(call,p),/Studio profile unavailable/);else assert.ok((await db.query(call,p)).rows[0].id);await db.exec('reset role')}
  await setStatus(db,'draft');await as(db,owner);
  for(const [index,value] of [[6,' '],[6,'😀'.repeat(1500)+'x'],[7,'xx'],[8,'\u00a0\t'],[4,'https://user:pass@example.invalid/a'],[4,'https://example.invalid\\@evil.invalid/a'],[5,'http://example.invalid/x'],[9,'fictional-new']]){const p=args();p[index]=value;await assert.rejects(db.query(call,p))}
  const wrongStudio=args();wrongStudio[2]='Other';await assert.rejects(db.query(call,wrongStudio),/Studio profile unavailable/);
  for(const patch of [[null,null],['puzzle','Proposal'],[null,'  ']]){const p=args();p[9]=patch[0];p[10]=patch[1];await assert.rejects(db.query(call,p))}
  const p=args();p[7]='en';p[8]='Duplicate';await assert.rejects(db.query(call,p),/Invalid submission text/);
  await db.exec('begin isolation level repeatable read');await assert.rejects(db.query(call,args()),/Unsupported transaction isolation/);await db.exec('rollback');await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_requests')).rows[0].n,4);
 }finally{await db.close()}
});

test('fictional activation serializes a bounded daily quota while exact retries still work',async()=>{
 const db=await setup();try{
  await db.exec(`grant execute on function ${signature} to authenticated`);await as(db,owner);let firstInput,firstId;
  for(let i=0;i<20;i++){const p=args();if(i===0)firstInput=p;const id=(await db.query(call,p)).rows[0].id;if(i===0)firstId=id}
  await assert.rejects(db.query(call,args()),/Submission limit reached/);assert.equal((await db.query(call,firstInput)).rows[0].id,firstId);await db.exec('reset role');
  await as(db,other);assert.ok((await db.query(call,args(other))).rows[0].id);await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_requests where owner_id=$1',[owner])).rows[0].n,20);
  await assert.rejects(db.query('insert into public.game9k_multilingual_requests(owner_id,request_id,payload_digest,submission_id) values($1,$2,null,$3)',[owner,randomUUID(),firstId]),/check constraint/);
  await assert.rejects(db.query('insert into public.game9k_multilingual_requests(owner_id,request_id,payload_digest,submission_id) values($1,$2,$3,null)',[owner,randomUUID(),Buffer.alloc(32)]),/check constraint/);
 }finally{await db.close()}
});
