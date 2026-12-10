'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite'),{generateKeyPairSync}=require('node:crypto');
const {findSubmissionPR}=require('../lib/github-app-pr'),{resolveSubmissionPR}=require('../lib/submission-pr-verifier');
const id='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333',admin='44444444-4444-4444-8444-444444444444',url='https://github.com/khanhlegood2/giochi-playcombo/pull/123';
test('match RPC only compares records visible to owner or admin, and checks exact URL and status',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 for(const file of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 await db.query('insert into auth.users values ($1),($2),($3)',[owner,other,admin]);await db.query('insert into public.game9k_admins values ($1)',[admin]);
 await db.query(`insert into public.game9k_submissions(id,studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,pr_url) values($1,$2,'S','G','https://example.com/g','https://example.com/i','d','puzzle','pr_open',$3)`,[id,owner,url]);
 await db.exec('set role anon');await assert.rejects(db.query('select public.game9k_submission_pr_matches($1,$2,$3)',[id,'pr_open',url]));await db.exec('reset role;set role authenticated');
 const as=user=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);const match=async(status,pr)=>(await db.query('select public.game9k_submission_pr_matches($1,$2,$3) ok',[id,status,pr])).rows[0].ok;
 await as(owner);assert.equal(await match('pr_open',url),true);assert.equal(await match('pr_closed',url),false);assert.equal(await match('pr_open',url+'4'),false);await as(other);assert.equal(await match('pr_open',url),false);await as(admin);assert.equal(await match('pr_open',url),true);
 await db.exec('reset role');await db.query("update public.game9k_submissions set status='pr_closed' where id=$1",[id]);await db.exec('set role authenticated');assert.equal(await match('pr_open',url),false);assert.equal(await match('pr_closed',url),true);
 }finally{await db.close()}
});
test('discovery accepts exactly one canonical matching PR; resolver fails closed on mismatch and errors',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048}),config={appId:'1',installationId:'2',key:privateKey.export({type:'pkcs8',format:'pem'})},original=global.fetch;let pulls=[];
 try{global.fetch=async input=>{let u=new URL(input);assert.equal(u.origin,'https://api.github.com');if(u.pathname.endsWith('/access_tokens'))return Response.json({token:'fictional'});assert.equal(u.pathname,'/repos/khanhlegood2/giochi-playcombo/pulls');assert.equal(u.searchParams.get('head'),`khanhlegood2:studio/submission-${id}`);assert.equal(u.searchParams.get('per_page'),'2');return Response.json(pulls)};
 const entry={html_url:url,base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}},head:{ref:`studio/submission-${id}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}}};
 for(pulls of [[],[entry,entry],[{...entry,html_url:'https://evil.invalid'}],[{...entry,head:{...entry.head,ref:'other'}}]])await assert.rejects(findSubmissionPR(id,config));pulls=[entry];assert.equal(await findSubmissionPR(id,config),url);
 const submission={id,status:'pr_open'},find=async()=>url;for(const result of [{data:false},{error:{message:'offline'}},{data:null}])await assert.rejects(resolveSubmissionPR({rpc:async()=>result},submission,config,find));
 let args;const resolved=await resolveSubmissionPR({rpc:async(name,params)=>{args={name,params};return {data:true}}},submission,config,find);assert.equal(resolved.pr_url,url);assert.deepEqual(args,{name:'game9k_submission_pr_matches',params:{p_id:id,p_status:'pr_open',p_url:url}});
 }finally{global.fetch=original}
});
