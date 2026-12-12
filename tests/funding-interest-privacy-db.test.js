'use strict';
// Isolated PGlite only: fictional users and rows; no production connection.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222',admin='33333333-3333-4333-8333-333333333333',carol='44444444-4444-4444-8444-444444444444';
test('interest self-check visibility, uniqueness and round closure hold under local RLS',{timeout:30000},async()=>{
 const db=new PGlite(),as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  await db.query('insert into auth.users(id) values($1),($2),($3),($4)',[alice,bob,admin,carol]);await db.query('insert into public.game9k_admins(user_id) values($1)',[admin]);
  const make=async status=>(await db.query("insert into public.game9k_funding_rounds(studio_name,game_title,version,description,status) values('Studio','Game','v1','Example',$1) returning id",[status])).rows[0].id;
  const open=await make('open'),other=await make('open'),draft=await make('draft'),limits=await make('open');
  const insert=(round,user,contact='fictional@example.invalid',message='example')=>db.query('insert into public.game9k_funding_interest(round_id,user_id,contact,message) values($1,$2,$3,$4)',[round,user,contact,message]);
  const check=(user,round)=>db.query('select id from public.game9k_funding_interest where user_id=$1 and round_id=$2 limit 1',[user,round]);
  await db.exec('set role authenticated');await as(alice);
  assert.equal((await check(alice,open)).rows.length,0);await insert(open,alice,'alice@example.invalid','Alice private');
  const own=(await check(alice,open)).rows;assert.equal(own.length,1);assert.match(own[0].id,/^[0-9a-f-]{36}$/);assert.deepEqual(Object.keys(own[0]),['id']);
  await assert.rejects(insert(open,alice),e=>e.code==='23505');await insert(other,alice);await assert.rejects(insert(open,bob));await assert.rejects(insert(draft,alice));
  await assert.rejects(insert(limits,alice,'ab'),e=>e.code==='23514');await assert.rejects(insert(limits,alice,'x'.repeat(255)),e=>e.code==='23514');await assert.rejects(insert(limits,alice,'valid@example.invalid','x'.repeat(1001)),e=>e.code==='23514');await insert(limits,alice,'x'.repeat(254),'x'.repeat(1000));
  await assert.rejects(db.query("insert into public.game9k_funding_interest(round_id,user_id,contact) values($1,$2,'changed@example.invalid') on conflict(round_id,user_id) do update set contact=excluded.contact",[open,alice]),e=>e.code==='42501');
  await assert.rejects(db.query('insert into public.game9k_funding_interest(id,round_id,user_id,contact) values($1,$2,$3,$4)',[carol,other,alice,'forged@example.invalid']),e=>e.code==='42501');
  await assert.rejects(db.query("update public.game9k_funding_interest set contact='changed@example.invalid' where user_id=$1",[alice]),e=>e.code==='42501');await assert.rejects(db.query('delete from public.game9k_funding_interest where user_id=$1',[alice]),e=>e.code==='42501');
  await as('');assert.equal((await check(alice,open)).rows.length,0);await assert.rejects(insert(open,bob));
  await as(bob);assert.equal((await check(alice,open)).rows.length,0);assert.equal((await check(bob,open)).rows.length,0);await insert(open,bob,'bob@example.invalid','Bob private');assert.equal((await check(bob,open)).rows.length,1);
  assert.deepEqual((await db.query('select user_id,contact from public.game9k_funding_interest')).rows,[{user_id:bob,contact:'bob@example.invalid'}]);
  await as(alice);assert.equal((await check(bob,open)).rows.length,0);assert.equal((await check(alice,open)).rows[0].id,own[0].id);
  await as(admin);const all=await db.query('select user_id,contact from public.game9k_funding_interest where round_id=$1 order by user_id',[open]);assert.deepEqual(all.rows,[{user_id:alice,contact:'alice@example.invalid'},{user_id:bob,contact:'bob@example.invalid'}]);await db.query('select public.game9k_close_funding_round($1,$2)',[open,admin]);
  await as(carol);assert.equal((await check(carol,open)).rows.length,0);await assert.rejects(insert(open,carol));
  await as(alice);assert.equal((await check(alice,open)).rows[0].id,own[0].id);assert.equal((await check(bob,open)).rows.length,0);assert.equal((await check(alice,other)).rows.length,1);
  await db.exec('reset role;set role anon');await assert.rejects(check(alice,open),e=>e.code==='42501');await assert.rejects(insert(other,alice),e=>e.code==='42501');
 }finally{await db.close()}
});
