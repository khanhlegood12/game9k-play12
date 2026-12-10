'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
test('new submissions are linked only to their own approved profile without rewriting legacy labels',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  const files=fs.readdirSync('supabase/migrations').sort();for(const f of files.filter(f=>f<'20261213000000_link_studio_submissions.sql'))await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[owner,admin,other]);await db.query('insert into public.game9k_admins values($1)',[admin]);
  const insert=()=>db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,'Original label','Game','https://example.com','https://example.com/image','Description','puzzle') returning id`,[owner]);
  await db.exec('set role authenticated');const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);const old=(await insert()).rows[0].id;
  await db.exec('reset role');await db.exec(fs.readFileSync('supabase/migrations/20261213000000_link_studio_submissions.sql','utf8'));await db.exec('set role authenticated');await as(owner);
  const id=(await db.query("select public.game9k_save_studio_profile($1,null,'Profile','','') id",[owner])).rows[0].id;
  const get=async()=>(await db.query('select * from public.game9k_studio_profiles where id=$1',[id])).rows[0];let p=await get();const draft=(await insert()).rows[0].id;
  await db.query('select public.game9k_submit_studio_profile($1,$2)',[owner,p.revision]);p=await get();await as(admin);await db.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,admin,p.revision]);await as(owner);const linked=(await insert()).rows[0].id;
  let rows=(await db.query('select id,studio_profile_id,studio_name from public.game9k_submissions')).rows;assert.equal(rows.find(r=>r.id===old).studio_profile_id,null);assert.equal(rows.find(r=>r.id===draft).studio_profile_id,null);assert.equal(rows.find(r=>r.id===linked).studio_profile_id,id);assert.equal(rows.find(r=>r.id===linked).studio_name,'Original label');
  await assert.rejects(db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,studio_profile_id) values($1,'a','g','https://example.com','https://example.com','d','puzzle',$2)`,[owner,id]),/permission denied/);
  await as(other);assert.equal((await db.query('select * from public.game9k_submissions')).rows.length,0);await assert.rejects(insert());
  await as(owner);p=await get();await db.query("select public.game9k_save_studio_profile($1,$2,'Profile','changed','')",[owner,p.revision]);const pending=(await insert()).rows[0].id;rows=(await db.query('select id,studio_profile_id from public.game9k_submissions')).rows;assert.equal(rows.find(r=>r.id===pending).studio_profile_id,null);assert.equal(rows.find(r=>r.id===linked).studio_profile_id,id);
 }finally{await db.close()}
});
