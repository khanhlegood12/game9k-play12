'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333';
test('admin submission read rejects non-admins regardless of ownership and returns complete rows only to admin',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);
  await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,pr_url) values($1,'Sample','Test','https://example.com','https://example.com/img','Description','puzzle','pr_open','https://github.com/khanhlegood2/giochi-playcombo/pull/10')`,[owner]);
  await db.exec('set role anon');await assert.rejects(db.query('select * from public.game9k_admin_submissions()'),/permission denied/);await db.exec('reset role;set role authenticated');
  const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);await assert.rejects(db.query('select * from public.game9k_admin_submissions()'),/Not authorized/);await as(other);await assert.rejects(db.query('select * from public.game9k_admin_submissions()'),/Not authorized/);await as(admin);
  const rows=(await db.query('select * from public.game9k_admin_submissions() order by created_at desc,id desc limit 500 offset 0')).rows;assert.equal(rows.length,1);assert.equal(rows[0].studio_user_id,owner);assert.equal(rows[0].pr_url,'https://github.com/khanhlegood2/giochi-playcombo/pull/10');
  await assert.rejects(db.query('delete from public.game9k_admins where user_id=$1',[admin])); // clients cannot change membership
  await db.exec('reset role');await db.query('delete from public.game9k_admins where user_id=$1',[admin]);await db.exec('set role authenticated');await assert.rejects(db.query('select * from public.game9k_admin_submissions()'),/Not authorized/);
 }finally{await db.close()}
});
