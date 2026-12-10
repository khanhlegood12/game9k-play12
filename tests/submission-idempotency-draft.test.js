'use strict';
// Isolated prototype only: never applies the draft to a live project.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',key='33333333-3333-4333-8333-333333333333';
const call="select public.game9k_submit_game_once($1,$2,$3,$4,$5,$6,$7,$8) id",args=[owner,key,'Studio','Game','https://example.invalid/g','https://example.invalid/i','Description','puzzle'];
test('draft idempotent submission binds owner, request key and content',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 for(const file of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 await db.exec(fs.readFileSync('supabase/drafts/submission_idempotency.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[owner,other]);
 await db.exec('set role anon');await assert.rejects(db.query(call,args),/permission denied/);await db.exec('reset role;set role authenticated');
 const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await as(owner);
 const badValues=[[2,null],[2,''],[2,'x'.repeat(101)],[3,null],[3,'x'.repeat(121)],[4,'http://example.invalid'],[4,'https://example.invalid/a b'],[4,'https://a'+ 'x'.repeat(2040)],[5,null],[5,'https://'],[6,''],[6,'x'.repeat(3001)],[7,null],[7,'unknown']];
 for(const [i,value] of badValues){const invalid=[...args];invalid[i]=value;await assert.rejects(db.query(call,invalid),/Invalid submission/)}
 await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_submission_requests')).rows[0].n,0);await db.exec('set role authenticated');await as(owner);
 const first=(await db.query(call,args)).rows[0].id;assert.equal((await db.query(call,args)).rows[0].id,first);
 // Every stored field participates in the exact retry identity, including
 // whitespace changes; altered retries must not silently return the old ID.
 const changedFields=[[2,'Studio '],[3,'Other'],[4,'https://example.invalid/other'],[5,'https://example.invalid/other-image'],[6,'Description '],[7,'arcade']];
 for(const [index,value] of changedFields){const different=[...args];different[index]=value;await assert.rejects(db.query(call,different),/Request key conflict/)}
 assert.equal((await db.query(call,args)).rows[0].id,first);
 await assert.rejects(db.query(call,[...args.slice(0,1),null,...args.slice(2)]),/Not authorized/);
 assert.equal((await db.query('select id from public.game9k_submissions')).rows.length,1);assert.equal((await db.query('select id from public.game9k_submission_history')).rows.length,1);
 await as(other);await assert.rejects(db.query(call,args),/Not authorized/);const theirs=[...args];theirs[0]=other;assert.notEqual((await db.query(call,theirs)).rows[0].id,first);const bounds=[other,'44444444-4444-4444-8444-444444444444','s'.repeat(100),'t'.repeat(120),'https://a'+'x'.repeat(2039),'https://a','😀'.repeat(3000),'puzzle'];assert.ok((await db.query(call,bounds)).rows[0].id);
 await assert.rejects(db.query('select * from public.game9k_submission_requests'),/permission denied/);
 await db.exec('reset role');await db.query("update public.game9k_submissions set titolo='Edited' where id=$1",[first]);await db.exec('set role authenticated');await as(owner);assert.equal((await db.query(call,args)).rows[0].id,first);
 await db.exec('reset role');await db.exec('begin');await db.query('delete from public.game9k_submissions where id=$1',[first]);let receipt=(await db.query('select payload,submission_id from public.game9k_submission_requests where owner_id=$1 and request_id=$2',[owner,key])).rows[0];assert.equal(receipt.payload,null);assert.equal(receipt.submission_id,null);await db.exec('rollback');receipt=(await db.query('select payload,submission_id from public.game9k_submission_requests where owner_id=$1 and request_id=$2',[owner,key])).rows[0];assert.ok(receipt.payload);assert.equal(receipt.submission_id,first);await db.query('delete from public.game9k_submissions where id=$1',[first]);receipt=(await db.query('select payload,submission_id from public.game9k_submission_requests where owner_id=$1 and request_id=$2',[owner,key])).rows[0];assert.equal(receipt.payload,null);assert.equal(receipt.submission_id,null);await db.exec('set role authenticated');await as(owner);await assert.rejects(db.query(call,args),/Submission no longer available/);assert.equal((await db.query('select id from public.game9k_submissions')).rows.length,0);
 }finally{await db.close()}
});
