'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createFamilyStagingAccountReader}=require('../lib/family-staging-account-reader');
const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const tick=()=>new Promise(r=>setTimeout(r,15));
function fake(){
 let cb,auth={data:{user:{id:uid}},error:null},profile={data:null,error:null},calls=[];
 return {calls,client:{auth:{getUser:async()=>auth,onAuthStateChange:f=>{cb=f;return {data:{subscription:{unsubscribe(){calls.push('unsubscribe')}}}}}},from:table=>{calls.push(table);return {select:columns=>{calls.push(columns);return {eq:(key,value)=>{calls.push([key,value]);return {maybeSingle:async()=>profile}}}}}}},
  setAuth:value=>{auth=value},setProfile:value=>{profile=value},emit:()=>cb('SIGNED_IN',{user:{id:other}})};
}
test('uses verified user and owner-scoped read; does not trust auth event user',async()=>{
 const f=fake(),seen=[],r=createFamilyStagingAccountReader(f.client,x=>seen.push(x.status));await tick();
 assert.equal(seen.at(-1),'disabled');assert.deepEqual(f.calls.slice(0,3),['game9k_progress_profiles','user_id',['user_id',uid]]);
 f.setProfile({data:{user_id:uid},error:null});f.emit();assert.equal(seen.at(-1),'checking');await tick();assert.equal(seen.at(-1),'enabled');
 f.setProfile({data:{user_id:other},error:null});r.refresh();await tick();assert.equal(seen.at(-1),'unavailable');
 f.setAuth({data:{user:null},error:null});r.refresh();await tick();assert.equal(seen.at(-1),'signed_out');
 f.setAuth({data:{},error:null});r.refresh();await tick();assert.equal(seen.at(-1),'unavailable');
 f.setAuth({data:{user:null},error:{name:'AuthSessionMissingError'}});r.refresh();await tick();assert.equal(seen.at(-1),'signed_out');r.dispose();
});
test('auth switch and dispose suppress stale results',async()=>{
 const f=fake(),seen=[];let resolve;
 f.client.from=()=>({select:()=>({eq:()=>({maybeSingle:()=>new Promise(r=>resolve=r)})})});
 const reader=createFamilyStagingAccountReader(f.client,x=>seen.push(x.status));await tick();
 f.setAuth({data:{user:null},error:null});f.emit();await tick();assert.equal(seen.at(-1),'signed_out');resolve({data:{user_id:uid},error:null});await tick();assert.equal(seen.at(-1),'signed_out');
 reader.refresh();reader.dispose();await tick();assert.equal(seen.at(-1),'checking');assert.equal(f.calls.at(-1),'unsubscribe');
});
test('staging gate denies production and accidental project configuration',()=>{
 const {isFamilyStagingAvailable:gate}=require('../lib/family-staging-gate');
 const url='https://abcdefghijklmnopqrst.supabase.co',good={nodeEnv:'development',vercelEnv:'preview',stagingEnabled:'1',url,stagingUrl:url};
 assert.equal(gate(good),true);
 for(const patch of [{nodeEnv:'production'},{vercelEnv:'production'},{stagingEnabled:'0'},{stagingUrl:''},{url:undefined},{url:'https://cqzxuvhtwpfakfgjjpal.supabase.co',stagingUrl:'https://cqzxuvhtwpfakfgjjpal.supabase.co'},{url:url+'/',stagingUrl:url+'/'},{url:'http://abcdefghijklmnopqrst.supabase.co',stagingUrl:'http://abcdefghijklmnopqrst.supabase.co'}])assert.equal(gate({...good,...patch}),false);
 const src=fs.readFileSync('app/family-account-staging/page.js','utf8');assert.ok(src.includes('isFamilyStagingAvailable'));assert.ok(src.includes('notFound()'));
 const translations=JSON.parse(fs.readFileSync('data/family-staging-account-translations.json','utf8'));
 assert.deepEqual(Object.keys(translations).sort(),['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh']);
 for(const entries of Object.values(translations))assert.equal(entries.length,11);
});

test('read-only client against isolated RLS returns only the verified user profile',async()=>{
 const {PGlite}=require('@electric-sql/pglite');const db=new PGlite();let callback,identity=uid;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values($1),($2)',[uid,other]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'Test')",[uid]);
  await db.exec('set role authenticated');
  const client={auth:{getUser:async()=>({data:{user:{id:identity}}}),onAuthStateChange:f=>{callback=f;return {data:{subscription:{unsubscribe(){}}}}}},from:table=>({select:cols=>({eq:(field,value)=>({maybeSingle:async()=>{
   assert.equal(table,'game9k_progress_profiles');assert.equal(cols,'user_id');assert.equal(field,'user_id');
   await db.query("select set_config('request.jwt.claim.sub',$1,false)",[identity]);
   const rows=(await db.query('select user_id from public.game9k_progress_profiles where user_id=$1',[value])).rows;
   return {data:rows[0]??null,error:null};
  }})})})};
  const seen=[],reader=createFamilyStagingAccountReader(client,x=>seen.push(x.status));await tick();assert.equal(seen.at(-1),'enabled');
  identity=other;callback();await tick();assert.equal(seen.at(-1),'disabled');reader.dispose();
 }finally{await db.close()}
});
