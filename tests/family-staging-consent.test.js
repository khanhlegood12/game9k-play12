'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createStagingConsent}=require('../lib/family-staging-consent');
const user='11111111-1111-4111-8111-111111111111',version='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333';
function mock({enabled=false}={}){let listener,held=false,release;const calls=[];let current=user;
 const client={auth:{getUser:async()=>({data:{user:{id:current,email:'test@example.invalid'}},error:null}),onAuthStateChange:fn=>{listener=fn;return {data:{subscription:{unsubscribe(){}}}}}},rpc:(name,args)=>({abortSignal:async()=>{calls.push({name,args});if(held)await new Promise(r=>release=r);if(name==='game9k_fence_progress_consent')return {data:[{consent_version:version,progress_epoch:enabled?epoch:null}]};if(name==='game9k_enable_progress')return {data:null};if(name==='game9k_disable_progress')return {data:true};throw Error('unexpected')}})};
 return {client,calls,emit:()=>listener(),hold:()=>{held=true},release:()=>{held=false;release?.()},switch:()=>{current='44444444-4444-4444-8444-444444444444'}};
}
test('enable needs distinct 13+ and consent confirmations; cannot silently reuse old decision',async()=>{
 const f=mock(),seen=[],ctrl=createStagingConsent(f.client,s=>seen.push(s));
 assert.equal((await ctrl.prepare()).status,'ready');assert.equal(seen.at(-1).email,'test@example.invalid');
 for(const args of [{confirmed:false,ageConfirmed:true,nickname:'Test'},{confirmed:true,ageConfirmed:false,nickname:'Test'},{confirmed:true,ageConfirmed:true,nickname:''}])assert.equal((await ctrl.confirm(args)).status,'invalid');
 assert.equal(f.calls.length,1);
 assert.deepEqual(await ctrl.confirm({confirmed:true,ageConfirmed:true,nickname:' Test '}),{status:'applied',enabled:true});
 assert.equal(f.calls[1].name,'game9k_enable_progress');assert.equal(f.calls[1].args.p_nickname,'Test');assert.equal(f.calls[1].args.p_expected_user_id,user);
 assert.equal((await ctrl.confirm({confirmed:true,ageConfirmed:true,nickname:'Test'})).status,'invalid');ctrl.dispose();
});
test('disable requires confirmation but not age, and account change invalidates the captured decision',async()=>{
 const f=mock({enabled:true}),ctrl=createStagingConsent(f.client,()=>{});
 await ctrl.prepare();f.switch();assert.equal((await ctrl.confirm({confirmed:true})).status,'unknown');assert.equal(f.calls.length,1);
 f.emit();await ctrl.prepare();assert.equal((await ctrl.confirm({confirmed:true})).status,'applied');assert.equal(f.calls[2].name,'game9k_disable_progress');ctrl.dispose();
});
test('timed-out and identity-interrupted writes remain unknown and next preparation fences again',async()=>{
 const f=mock(),states=[],ctrl=createStagingConsent(f.client,s=>states.push(s.status),{timeoutMs:50});await ctrl.prepare();f.hold();
 const pending=ctrl.confirm({confirmed:true,ageConfirmed:true,nickname:'Test'});assert.equal((await pending).status,'unknown');assert.equal(states.at(-1),'unknown');f.release();
 assert.equal((await ctrl.confirm({confirmed:true,ageConfirmed:true,nickname:'Test'})).status,'invalid');assert.equal((await ctrl.prepare()).status,'ready');assert.equal(f.calls.at(-1).name,'game9k_fence_progress_consent');
 f.hold();const next=ctrl.confirm({confirmed:true,ageConfirmed:true,nickname:'Test'});await new Promise(r=>setTimeout(r,5));f.emit();assert.equal(states.at(-1),'unknown');assert.equal((await next).status,'unknown');f.release();ctrl.dispose();
});

test('fictional account enables and disables the actual isolated SQL through Supabase builders',async()=>{
 const fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite'),{createClient}=require('@supabase/supabase-js');const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[user]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const names={game9k_fence_progress_consent:['p_expected_user_id'],game9k_enable_progress:['p_confirm_13_plus','p_nickname','p_expected_user_id','p_consent_version'],game9k_disable_progress:['p_expected_user_id','p_progress_epoch','p_consent_version']};
  const api=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(raw,opts)=>{
   const name=new URL(raw).pathname.split('/').pop(),keys=names[name],args=JSON.parse(opts.body);assert.ok(keys);assert.deepEqual(Object.keys(args).sort(),[...keys].sort());
   const params=keys.map((_,i)=>`$${i+1}`).join(',');const fence=name==='game9k_fence_progress_consent';
   const rows=(await db.query(fence?`select * from public.${name}(${params})`:`select public.${name}(${params}) result`,keys.map(k=>args[k]))).rows;
   return name==='game9k_enable_progress'?new Response(null,{status:204}):Response.json(fence?rows:rows[0].result);
  }}});
  const client={rpc:api.rpc.bind(api),auth:{getUser:async()=>({data:{user:{id:user,email:'test@example.invalid'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
  const ctrl=createStagingConsent(client,()=>{});assert.equal((await ctrl.prepare()).enabled,false);
  assert.equal((await ctrl.confirm({confirmed:true,ageConfirmed:true,nickname:'Test'})).enabled,true);
  assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Test');
  assert.equal((await ctrl.prepare()).enabled,true);assert.equal((await ctrl.confirm({confirmed:true})).enabled,false);
  assert.equal((await db.query('select * from public.game9k_progress_profiles')).rows.length,0);ctrl.dispose();
 }finally{await db.close()}
});

test('write route requires a separate explicit staging-write opt-in and all 12 translations',()=>{
 const fs=require('node:fs'),src=fs.readFileSync('app/family-consent-staging/page.js','utf8');assert.ok(src.includes("process.env.FAMILY_PROGRESS_STAGING_WRITES!=='1'"));assert.ok(src.includes('isFamilyStagingAvailable'));assert.ok(src.includes('notFound()'));
 const text=JSON.parse(fs.readFileSync('data/family-staging-consent-translations.json'));assert.deepEqual(Object.keys(text).sort(),['ar','en','es','fr','hi','it','ja','ko','pt','ru','vi','zh']);for(const v of Object.values(text))assert.equal(v.length,20);
});
