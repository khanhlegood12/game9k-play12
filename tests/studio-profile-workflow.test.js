'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
test('studio profiles protect ownership, review exact revision and hide unapproved content',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[owner,admin,other]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.exec('set role authenticated');
  const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);const read=async()=>(await db.query('select * from public.game9k_studio_profiles')).rows[0];
  await as(owner);await assert.rejects(db.query("select public.game9k_save_studio_profile($1,null,'Studio','','https://user@host')",[owner]));
  const id=(await db.query("select public.game9k_save_studio_profile($1,null,'Studio','About','https://example.com') id",[owner])).rows[0].id;
  let p=await read();assert.equal(p.status,'draft');await assert.rejects(db.query("update public.game9k_studio_profiles set status='approved'"));
  await as(other);assert.equal((await db.query('select * from public.game9k_studio_profiles')).rows.length,0);assert.equal((await db.query('select * from public.game9k_studio_profile_history')).rows.length,0);
  await assert.rejects(db.query("select public.game9k_submit_studio_profile($1,$2)",[owner,p.revision]));await assert.rejects(db.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,other,p.revision]),/Not authorized/);
  await as(owner);await db.query('select public.game9k_submit_studio_profile($1,$2)',[owner,p.revision]);p=await read();assert.equal(p.status,'pending');const stale=p.revision;
  await db.query("select public.game9k_save_studio_profile($1,$2,'Studio','Updated','https://example.com')",[owner,p.revision]);p=await read();
  await as(admin);await assert.rejects(db.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,admin,stale]),/Profile changed/);
  await assert.rejects(db.query("select public.game9k_review_studio_profile($1,$2,$3,'reject','')",[id,admin,p.revision]),/Invalid decision/);
  await db.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,admin,p.revision]);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from public.game9k_studio_profiles'));let directory=(await db.query('select * from public.game9k_public_studio_directory(0)')).rows;assert.equal(directory.length,1);assert.deepEqual(Object.keys(directory[0]).sort(),['description','id','name','website']);
  await db.exec('reset role;set role authenticated');await as(owner);p=await read();await db.query("select public.game9k_save_studio_profile($1,$2,'Studio','Changed','https://example.com')",[owner,p.revision]);p=await read();assert.equal(p.status,'pending');
  await db.exec('reset role;set role anon');assert.equal((await db.query('select * from public.game9k_public_studio_directory(0)')).rows.length,0);
  await db.exec('reset role;set role authenticated');await as(admin);await db.query("select public.game9k_review_studio_profile($1,$2,$3,'reject','Needs work')",[id,admin,p.revision]);
  await as(owner);p=await read();assert.equal(p.reason,'Needs work');await db.query('select public.game9k_submit_studio_profile($1,$2)',[owner,p.revision]);p=await read();
  await as(admin);await db.query("select public.game9k_review_studio_profile($1,$2,$3,'approve',null)",[id,admin,p.revision]);p=await read();await db.query("select public.game9k_review_studio_profile($1,$2,$3,'suspend','Policy')",[id,admin,p.revision]);p=await read();
  await as(owner);await assert.rejects(db.query("select public.game9k_save_studio_profile($1,$2,'Other','','')",[owner,p.revision]),/Profile changed/);
  await as(admin);await db.query("select public.game9k_review_studio_profile($1,$2,$3,'restore',null)",[id,admin,p.revision]);p=await read();assert.equal(p.status,'pending');assert.equal(p.reason,null);assert.ok((await db.query('select * from public.game9k_studio_profile_history')).rows.length>=8);
 }finally{await db.close()}
});
