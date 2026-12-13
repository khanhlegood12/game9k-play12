'use strict';
// Local fictional data only. This migration intentionally enables no client API.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';
const migration=fs.readFileSync('supabase/migrations/20261219000000_prepare_multilingual_submission.sql','utf8');
async function setup(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
 for(const f of fs.readdirSync('supabase/migrations').sort().filter(x=>x<'20261219000000'))await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
 await db.query('insert into auth.users values($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);await db.exec(migration);return db;
}
async function submission(db){return (await db.query("insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,\"desc\",categoria) values($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','puzzle') returning id",[owner])).rows[0].id}
const setAs=async(db,id)=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
test('preparatory schema keeps metadata private, validates languages, and blocks legacy publication',async()=>{
 const db=await setup();try{
  const legacy=await submission(db),sample=await submission(db);await db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[sample,'fr','Description française']);
  for(const actor of [owner,other,admin]){await setAs(db,actor);await assert.rejects(db.query('select * from public.game9k_submission_multilingual'),/permission denied/);await assert.rejects(db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[legacy,'en',null]),/permission denied/);await db.exec('reset role')}
  for(const role of ['anon','service_role']){await db.exec(`set role ${role}`);await assert.rejects(db.query('select * from public.game9k_submission_multilingual'),/permission denied/);await assert.rejects(db.query('delete from public.game9k_submission_multilingual'),/permission denied/);await db.exec('reset role')}
  await setAs(db,admin);await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[sample]),/Multilingual publication unavailable/);const claimed=(await db.query('select (public.game9k_claim_submission_pr($1)).status status',[legacy])).rows[0].status;assert.equal(claimed,'pr_creating');await db.exec('reset role');
  await assert.rejects(db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[legacy,'en',null]),/Submission unavailable/);assert.equal((await db.query('select status from public.game9k_submissions where id=$1',[sample])).rows[0].status,'pending');
  const second=await submission(db);await assert.rejects(db.query('update public.game9k_submission_multilingual set submission_id=$1 where submission_id=$2',[second,sample]),/identity cannot change/);
  await setAs(db,admin);await db.query("select public.game9k_reject_submission($1,'Fictional reason')",[sample]);await db.exec('reset role');await assert.rejects(db.query('update public.game9k_submission_multilingual set local_description=$1 where submission_id=$2',['Changed',sample]),/Submission unavailable/);
  await db.query('delete from public.game9k_submissions where id=$1',[sample]);assert.equal((await db.query('select count(*)::int n from public.game9k_submission_multilingual where submission_id=$1',[sample])).rows[0].n,0);
  // Fixed-snapshot callers fail closed even for a legacy claim; the current RPC
  // is expected to run at READ COMMITTED, but this is a real compatibility limit.
  const rr=await submission(db);await setAs(db,admin);await db.exec('begin isolation level repeatable read');await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[rr]),/Unsupported transaction isolation/);await db.exec('rollback');await db.exec('reset role');
 }finally{await db.close()}
});
test('English requires no local text; all other supported languages require a bounded nonblank value',async()=>{
 const db=await setup();try{
  for(const lang of ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it']){const id=await submission(db);await db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[id,lang,lang==='en'?null:'Local '+lang])}
  const id=await submission(db);for(const [lang,text] of [['en','Duplicate English'],['fr',null],['fr',' \n\t\u00a0'],['xx','Text'],['fr','😀'.repeat(1500)+'x']])await assert.rejects(db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[id,lang,text]),/check constraint/);
  await db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[id,'ja','😀'.repeat(1500)]);await assert.rejects(db.query('insert into public.game9k_submission_multilingual values($1,$2,$3)',[id,'en',null]),/unique constraint/);
 }finally{await db.close()}
});
