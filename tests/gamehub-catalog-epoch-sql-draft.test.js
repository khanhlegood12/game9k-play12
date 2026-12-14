'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const id='11111111-1111-4111-8111-111111111111',a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
async function setup(){const db=new PGlite();await db.exec('create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;');await db.exec(fs.readFileSync('supabase/drafts/gamehub_profiles_reviews.sql','utf8'));await db.query('insert into public.game9k_hub_catalog_draft(id,source_key) values($1,$2)',[id,a]);for(const file of ['gamehub_catalog_alias_invariants.sql','gamehub_catalog_epoch_experiment.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+file,'utf8'));return db}
const epoch=async db=>(await db.query('select revision from public.game9k_hub_catalog_epoch_draft')).rows[0].revision;
const apply=(db,revision,primary,next)=>db.query('select public.game9k_hub_test_primary_epoch_draft($1,$2,$3,$4) revision',[id,revision,primary,next]);
test('epoch rejects ABA and alias-only stale plans; failed and rolled-back writes do not rotate it',{timeout:30000},async()=>{const db=await setup();try{
 const start=await epoch(db);await db.query('insert into public.game9k_hub_catalog_aliases_draft(source_key,game_id) values($1,$2)',[b,id]);let next=await epoch(db);assert.notEqual(next,start);await assert.rejects(apply(db,start,a,b),/Catalog unavailable/);
 await apply(db,next,a,b);next=await epoch(db);await apply(db,next,b,a);await assert.rejects(apply(db,start,a,b),/Catalog unavailable/);const current=await epoch(db);
 await db.exec('begin');await db.query('insert into public.game9k_hub_catalog_aliases_draft(source_key,game_id) values($1,$2)',[c,id]);assert.notEqual(await epoch(db),current);await db.exec('rollback');assert.equal(await epoch(db),current);
 await assert.rejects(db.query('insert into public.game9k_hub_catalog_aliases_draft(source_key,game_id) values($1,$2)',[a,id]),/unique/);assert.equal(await epoch(db),current);await assert.rejects(apply(db,current,a,c),/Catalog unavailable/);assert.equal(await epoch(db),current);
 await db.query('update public.game9k_hub_catalog_draft set active=false where id=$1',[id]);assert.notEqual(await epoch(db),current);
 }finally{await db.close()}});
test('no-op statements invalidate and client roles remain denied',{timeout:30000},async()=>{const db=await setup();try{
 const start=await epoch(db);await db.query('update public.game9k_hub_catalog_draft set active=true where id=$1',['22222222-2222-4222-8222-222222222222']);assert.notEqual(await epoch(db),start);
 for(const role of ['anon','authenticated','service_role']){await db.exec('reset role');await db.exec('set role '+role);await assert.rejects(db.query('select * from public.game9k_hub_catalog_epoch_draft'),/permission denied/);await assert.rejects(apply(db,start,a,b),/permission denied/)}
 }finally{await db.close()}});
