'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
test('read-only privacy checks detect migration and emergency rollback',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 const migrations=fs.readdirSync('supabase/migrations').sort();
 for(const f of migrations.filter(f=>f!=='20261216000000_submission_column_grants.sql'))await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
 await db.exec('grant select on public.game9k_submissions to service_role');
 const sql=fs.readFileSync('scripts/sql/submission-privacy-check.sql','utf8');
 const check=async()=>(await db.query(sql)).rows[0];
 assert.equal((await check()).owner_can_read_pr_url,true);
 await db.exec(fs.readFileSync('supabase/migrations/20261216000000_submission_column_grants.sql','utf8'));
 assert.deepEqual(await check(),{authenticated_table_select:false,owner_can_read_pr_url:false,owner_can_read_status:true,service_can_read_pr_url:true,authenticated_can_call_admin_rpc:true,anon_can_call_admin_rpc:false,authenticated_can_call_match_rpc:true});
 await db.exec('grant select on public.game9k_submissions to authenticated');
 assert.equal((await check()).owner_can_read_pr_url,true);
 }finally{await db.close()}
});
