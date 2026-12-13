'use strict';
// All DDL and category insertions are in a disposable PGlite database only.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',draft=fs.readFileSync('supabase/drafts/studio_category_registry_cutover_experiment.sql','utf8');
const insert='insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,$2,$3,$4,$5,$6,$7) returning id';
const args=category=>[owner,'Studio','Fictional game','https://example.invalid/game','https://example.invalid/image','English',category];
async function setup(){const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);return db}
test('fictional cutover keeps existing rows and still forbids unregistered categories',async()=>{const db=await setup();try{
 const before=(await db.query(insert,args('puzzle'))).rows[0].id;await db.exec(draft);assert.equal((await db.query('select categoria from public.game9k_submissions where id=$1',[before])).rows[0].categoria,'puzzle');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.exec('set role authenticated');await db.query(insert,args('sports'));await assert.rejects(db.query(insert,args('fictional-new')),/foreign key constraint/);await assert.rejects(db.query("insert into public.game9k_category_registry values('fictional-new')"),/permission denied/);
 await db.exec('reset role;set role service_role');await assert.rejects(db.query("insert into public.game9k_category_registry values('fictional-new')"),/permission denied/);await db.exec('reset role');
 // This deliberately demonstrates the release hazard: once a privileged
 // registry writer adds a key, ALL existing clients can submit it, even if no
 // GitHub category or safe publishing integration exists yet.
 await db.query("insert into public.game9k_category_registry values('fictional-new')");await db.exec('set role authenticated');const id=(await db.query(insert,args('fictional-new'))).rows[0].id;await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);const claimed=await db.query('select public.game9k_claim_submission_pr($1)',[id]);assert.ok(claimed.rows[0]);
 const {validateSubmission}=require('../lib/submission-catalog');assert.throws(()=>validateSubmission({id,titolo:'Game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'English',categoria:'fictional-new'}),/Invalid category/);
 await db.exec('reset role');await assert.rejects(db.query("delete from public.game9k_category_registry where category_key='fictional-new'"),/foreign key constraint/);
 // Reintroducing the old CHECK cannot be a simple rollback with new rows.
 await assert.rejects(db.query("alter table public.game9k_submissions add constraint game9k_submissions_categoria_check check (categoria in ('puzzle','shooter','arcade','match-3','memory','trivia','girls','sports','soccer','racing','card','solitaire','adventure','platformer','2048','stickman'))"),/check constraint/);
 }finally{await db.close()}});
test('cutover fails closed when registry, constraint or privilege assumptions drift',async()=>{const db=await setup();try{
 const faults=[
  "insert into public.game9k_category_registry values('fictional-new')",
  "delete from public.game9k_category_registry where category_key='puzzle'",
  'alter table public.game9k_category_registry disable row level security',
  'grant select on public.game9k_category_registry to authenticated',
  'grant select on public.game9k_category_registry to public',
  'grant insert(category_key) on public.game9k_category_registry to authenticated',
  'grant update(category_key) on public.game9k_category_registry to service_role',
  'alter table public.game9k_submissions drop constraint game9k_submissions_category_registry_fkey',
  'alter table public.game9k_submissions drop constraint game9k_submissions_category_registry_fkey;alter table public.game9k_submissions add constraint game9k_submissions_category_registry_fkey foreign key (categoria) references public.game9k_category_registry(category_key) on update restrict on delete restrict not valid',
  'alter table public.game9k_submissions drop constraint game9k_submissions_category_registry_fkey;alter table public.game9k_submissions add constraint game9k_submissions_category_registry_fkey foreign key (categoria) references public.game9k_category_registry(category_key) on update cascade on delete restrict',
  'alter table public.game9k_submissions alter column categoria drop not null',
  'alter table public.game9k_submissions drop constraint game9k_submissions_categoria_check',
  "alter table public.game9k_submissions drop constraint game9k_submissions_categoria_check;alter table public.game9k_submissions add constraint game9k_submissions_categoria_check check (categoria <> 'forbidden')"
 ];
 for(const sql of faults){await db.exec('begin');await db.exec(sql);await assert.rejects(db.exec(draft),/Category cutover prerequisites unavailable/,sql);await db.exec('rollback');const rows=(await db.query("select conname from pg_constraint where conrelid='public.game9k_submissions'::regclass and conname in ('game9k_submissions_categoria_check','game9k_submissions_category_registry_fkey')")).rows;assert.equal(rows.length,2,sql)}
 // The cutover itself participates in a caller transaction and can roll back.
 await db.exec('begin');await db.exec(draft);await db.exec('rollback');assert.equal((await db.query("select count(*)::int n from pg_constraint where conrelid='public.game9k_submissions'::regclass and conname='game9k_submissions_categoria_check'")).rows[0].n,1);
 }finally{await db.close()}});
