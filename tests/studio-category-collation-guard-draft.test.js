'use strict';
// Fictional PGlite only; never connected to Supabase.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('collation drift blocks new reservations and rolls back edits without blocking deletion',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.exec(fs.readFileSync('supabase/drafts/studio_submission_details.sql','utf8'));
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  const snap=(await db.query('select * from public.game9k_category_collation_snapshot_draft')).rows[0];assert.ok(snap.icu_version);assert.ok(snap.server_version);
  const as=async(id)=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
  const submit=async()=>{await as(owner);const id=(await db.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','vi','Local',null,'Words') id",[owner])).rows[0].id;const revision=(await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision;return {id,revision}};
  const first=await submit(),second=await submit(),review='select public.game9k_review_category_draft($1,$2,$3,$4,$5) revision';await as(admin);
  await assert.rejects(db.query('select * from public.game9k_category_collation_snapshot_draft'),/permission denied/);
  const existing=(await db.query(review,[first.id,first.revision,'word-games','Words',admin])).rows[0].revision;
  const restore=async()=>{await db.exec('reset role');await db.query('insert into public.game9k_category_collation_snapshot_draft(id,icu_version,server_version) values(true,$1,$2) on conflict(id) do update set icu_version=excluded.icu_version,server_version=excluded.server_version',[snap.icu_version,snap.server_version])};
  for(const fault of ['icu','server','missing']){
   await db.exec('reset role');if(fault==='missing')await db.exec('delete from public.game9k_category_collation_snapshot_draft');else await db.query(`update public.game9k_category_collation_snapshot_draft set ${fault==='icu'?'icu_version':'server_version'}=$1`,['fictional-changed-version']);
   await as(admin);await assert.rejects(db.query(review,[first.id,existing,'different-key','Revised name',admin]),/Category collation unavailable/);await assert.rejects(db.query(review,[second.id,second.revision,'second-key','Other name',admin]),/Category collation unavailable/);
   await db.exec('reset role');assert.deepEqual((await db.query('select category_key,category_name from public.game9k_category_reservations_draft where submission_id=$1',[first.id])).rows,[{category_key:'word-games',category_name:'Words'}]);
   assert.equal((await db.query('select count(*)::int n from public.game9k_category_review_history_draft where submission_id=$1',[first.id])).rows[0].n,1);assert.equal((await db.query('select category_reviewed from public.game9k_submission_details_draft where submission_id=$1',[second.id])).rows[0].category_reviewed,false);
   await restore();
  }
  await as(admin);await db.query(review,[second.id,second.revision,'second-key','Other name',admin]);
  // The fail-closed fence does not retain user data or reservations after rejection.
  await db.exec("reset role;update public.game9k_category_collation_snapshot_draft set icu_version='fictional-changed-version'");await as(admin);await db.query("select public.game9k_reject_submission($1,'Fictional reason')",[first.id]);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_category_reservations_draft where submission_id=$1',[first.id])).rows[0].n,0);
  await restore();
 }finally{await db.close()}
});
