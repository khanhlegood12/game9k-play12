'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333',pr='https://github.com/khanhlegood2/giochi-playcombo/pull/9';
test('direct PR URL reads are denied while owner workflow, admin RPC and service role remain available',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
 // Supabase projects provision service_role table access separately.
 await db.exec('grant select on public.game9k_submissions to service_role');
 await db.query('insert into auth.users values($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);
 await db.exec('set role authenticated');const as=user=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await as(owner);
 const id=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','Desc','puzzle') returning id`,[owner])).rows[0].id;
 assert.equal((await db.query('select id,studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,rejection_reason,created_at,reviewed_at,reviewed_by,studio_profile_id from public.game9k_submissions')).rows.length,1);
 await assert.rejects(db.query('select pr_url from public.game9k_submissions'),/permission denied/);await assert.rejects(db.query('select * from public.game9k_submissions'),/permission denied/);await assert.rejects(db.query('select * from public.game9k_admin_submissions()'),/Not authorized/);
 await as(other);assert.equal((await db.query('select id from public.game9k_submissions')).rows.length,0);await as(admin);
 await db.query('select public.game9k_claim_submission_pr($1)',[id]);await db.query('select public.game9k_finish_submission_pr($1,$2)',[id,pr]);
 assert.equal((await db.query('select pr_url from public.game9k_admin_submissions() where id=$1',[id])).rows[0].pr_url,pr);await assert.rejects(db.query('select pr_url from public.game9k_submissions'),/permission denied/);
 await as(owner);assert.equal((await db.query('select public.game9k_submission_pr_matches($1,$2,$3) ok',[id,'pr_open',pr])).rows[0].ok,true);
 await db.exec('reset role;set role service_role');assert.equal((await db.query('select pr_url from public.game9k_submissions where id=$1',[id])).rows[0].pr_url,pr);
 await db.query('select public.game9k_reconcile_submission($1,$2,$3,$4)',[id,pr,'pr_open','pr_merged']);
 await db.exec('reset role;set role authenticated');await as(owner);assert.equal((await db.query('select status from public.game9k_submissions where id=$1',[id])).rows[0].status,'pr_merged');
 }finally{await db.close()}
});
