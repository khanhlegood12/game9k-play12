'use strict';
// Disposable PGlite only. This checks schema preparation, not deployment.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
const migration=fs.readFileSync('supabase/migrations/20261218000000_stage_category_registry.sql','utf8');
const expected=['puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman'].sort();
async function setup(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
 for(const file of fs.readdirSync('supabase/migrations').sort().filter(x=>x<'20261218000000'))await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);return db;
}
const insert='insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,$2,$3,$4,$5,$6,$7)';
const args=(key)=>[owner,'Studio','Fictional game','https://example.invalid/game','https://example.invalid/image','Description',key];
test('registry migration preserves old data, permissions and category allowlist',async()=>{
 const db=await setup();try{
  for(const key of expected)await db.query(insert,args(key));const before=(await db.query('select id,categoria,studio_profile_id from public.game9k_submissions order by id')).rows;
  await db.exec(migration);assert.deepEqual((await db.query('select category_key from public.game9k_category_registry order by category_key')).rows.map(x=>x.category_key).sort(),expected);assert.deepEqual((await db.query('select id,categoria,studio_profile_id from public.game9k_submissions order by id')).rows,before);
  const constraints=(await db.query("select conname from pg_constraint where conrelid='public.game9k_submissions'::regclass and conname in ('game9k_submissions_categoria_check','game9k_submissions_category_registry_fkey') order by conname")).rows;assert.equal(constraints.length,2);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.exec('set role authenticated');await db.query(insert,args('puzzle'));await assert.rejects(db.query(insert,args('fictional-new')),/constraint/);
  for(const actor of [owner,admin]){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await assert.rejects(db.query('select * from public.game9k_category_registry'),/permission denied/);await assert.rejects(db.query("insert into public.game9k_category_registry values('fictional-new')"),/permission denied/);await assert.rejects(db.query("delete from public.game9k_category_registry where category_key='puzzle'"),/permission denied/)}
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from public.game9k_category_registry'),/permission denied/);await db.exec('reset role;set role service_role');await assert.rejects(db.query("insert into public.game9k_category_registry values('fictional-new')"),/permission denied/);await db.exec('reset role');
  // Privileged registry insertion alone does not enable a new category.
  await db.query("insert into public.game9k_category_registry values('fictional-new')");await assert.rejects(db.query(insert,args('fictional-new')),/check constraint/);await assert.rejects(db.query("delete from public.game9k_category_registry where category_key='puzzle'"),/foreign key constraint/);await assert.rejects(db.query("update public.game9k_category_registry set category_key='new-puzzle' where category_key='puzzle'"),/foreign key constraint/);
 }finally{await db.close()}
});
test('unmatched historical category aborts the whole migration transaction',async()=>{
 const db=await setup();try{
  // Simulate an unexpected schema/data drift in a disposable pre-upgrade DB.
  await db.exec('alter table public.game9k_submissions drop constraint game9k_submissions_categoria_check');await db.query(insert,args('unexpected-key'));await db.exec('begin');await assert.rejects(db.exec(migration),/foreign key constraint/);await db.exec('rollback');
  assert.equal((await db.query("select to_regclass('public.game9k_category_registry') registry")).rows[0].registry,null);assert.equal((await db.query("select count(*)::int n from public.game9k_submissions where categoria='unexpected-key'")).rows[0].n,1);
 }finally{await db.close()}
});
