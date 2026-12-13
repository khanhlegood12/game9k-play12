'use strict';
// Disposable local PGlite schema only; no live database connection or writes.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{spawnSync}=require('node:child_process'),{PGlite}=require('@electric-sql/pglite');
const {checkStudioReleasePreflight:check,expectedLinkSourceSha256}=require('../lib/studio-release-preflight');
const migration=fs.readFileSync('supabase/migrations/20261217000000_require_owned_studio_profile.sql','utf8'),sql=fs.readFileSync('supabase/preflight/studio_release_readonly.sql','utf8');
test('metadata preflight reports the legacy schema drift and checks prerequisites after local migrations',async()=>{
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;");
  const files=fs.readdirSync('supabase/migrations').sort();for(const f of files.filter(x=>x<'20261216000000'))await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  let inventory=(await db.query(sql)).rows[0].inventory;let result=check(inventory,migration);assert.equal(result.result,'blocked');assert.ok(result.problems.includes('profile_link_source_mismatch'));assert.ok(result.problems.includes('submission_table_select_not_restricted'));assert.ok(result.problems.includes('submission_pr_url_select_not_restricted'));assert.equal(inventory.details_draft_table,false);
  await db.exec(fs.readFileSync('supabase/migrations/20261216000000_submission_column_grants.sql','utf8'));inventory=(await db.query(sql)).rows[0].inventory;result=check(inventory,migration);assert.deepEqual(result.problems,['profile_link_source_mismatch']);
  await db.exec(migration);inventory=(await db.query(sql)).rows[0].inventory;result=check(inventory,migration);assert.deepEqual(result,{result:'prerequisites_match_only',problems:[]});assert.equal(inventory.link_source_sha256,expectedLinkSourceSha256(migration));
  await db.exec('alter table public.game9k_submissions disable trigger game9k_link_submission_profile');result=check((await db.query(sql)).rows[0].inventory,migration);assert.ok(result.problems.includes('profile_link_trigger_missing_or_disabled'));
 }finally{await db.close()}
});
test('missing or malformed metadata never passes and matching prerequisites are not a deployment approval',()=>{
 assert.deepEqual(check(null,migration),{result:'blocked',problems:['metadata_unavailable']});assert.equal(check({format:1},migration).result,'blocked');assert.throws(()=>expectedLinkSourceSha256('select 1'),/Invalid/);
 const good={format:1,submission_table:true,profile_table:true,details_draft_table:false,link_trigger:true,link_source_sha256:expectedLinkSourceSha256(migration),link_security_definer:true,link_fixed_search_path:true,authenticated_table_select:false,authenticated_pr_url_select:false,submission_rls:true,admin_read_function:true};
 assert.equal(check(good,migration).result,'prerequisites_match_only');const cli=inventory=>spawnSync(process.execPath,['scripts/studio-release-preflight.js'],{input:inventory,encoding:'utf8'});assert.equal(cli(JSON.stringify(good)).status,0);assert.equal(cli('{}').status,1);assert.equal(cli('bad').status,2);assert.equal(cli('x'.repeat(128001)).status,2);for(const key of Object.keys(good)){const bad={...good};delete bad[key];assert.equal(check(bad,migration).result,'blocked',key)}
});
