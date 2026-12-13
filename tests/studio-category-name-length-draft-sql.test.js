'use strict';
// PGlite only; migrations remain ungranted and undeployed.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PGlite}=require('@electric-sql/pglite');
const {isCategoryNameInput}=require('../lib/studio-submission-content');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('disabled submission and review SQL count raw Unicode code points consistently at the name boundary',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  await db.exec('grant execute on function public.game9k_prepare_multilingual_submission(uuid,uuid,text,text,text,text,text,text,text,text,text),public.game9k_prepare_multilingual_category_review(uuid,uuid,uuid,uuid,text,text,text) to authenticated;set role authenticated');
  const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]),submit='select public.game9k_prepare_multilingual_submission($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id',review='select public.game9k_prepare_multilingual_category_review($1,$2,$3,$4,$5,$6,$7) revision';
  const args=name=>[owner,randomUUID(),'Studio','Fictional game','https://example.invalid/game','https://example.invalid/image','English','en',null,null,name];await as(owner);
  for(const name of ['😀'.repeat(101),'a'.repeat(99)+'e\u0301',' '.repeat(100)+'X']){assert.equal(isCategoryNameInput(name),false);await assert.rejects(db.query(submit,args(name)),/Invalid proposal/)}
  const valid=['😀'.repeat(100),'a'.repeat(50)+'😀'.repeat(50),'a'.repeat(98)+'e\u0301'];const ids=[];
  for(const name of valid){assert.equal(isCategoryNameInput(name),true);ids.push((await db.query(submit,args(name))).rows[0].id)}
  await db.exec('reset role');const row=(await db.query('select review_revision,proposed_category from public.game9k_submission_multilingual where submission_id=$1',[ids[0]])).rows[0];assert.equal(row.proposed_category,valid[0]);await db.exec('set role authenticated');await as(admin);
  for(const name of ['😀'.repeat(101),'a'.repeat(99)+'e\u0301',' '.repeat(100)+'X'])await assert.rejects(db.query(review,[admin,randomUUID(),ids[0],row.review_revision,'new','fictional-key',name]),/Invalid category decision/);
  const next=(await db.query(review,[admin,randomUUID(),ids[0],row.review_revision,'new','fictional-key',valid[1]])).rows[0].revision;assert.notEqual(next,row.review_revision);
  await db.exec('reset role');const actual=(await db.query('select reviewed_category_name,review_revision from public.game9k_submission_multilingual where submission_id=$1',[ids[0]])).rows[0];assert.equal(actual.reviewed_category_name,valid[1]);assert.equal(actual.review_revision,next);assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_requests')).rows[0].n,3);assert.equal((await db.query('select count(*)::int n from public.game9k_multilingual_category_history')).rows[0].n,1);
 }finally{await db.close()}
});
