'use strict';
// Optional local PostgreSQL only: creates and destroys a private socket cluster.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
const bin=process.env.FAMILY_TEST_PG_BIN,a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
test('snapshot reader is point-in-time: old transaction snapshots can outlive unlink and consent changes',{skip:!bin,timeout:60000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'family-links-snapshot-')),data=path.join(root,'data'),socket=path.join(root,'socket'),clients=[];fs.mkdirSync(socket);let started=false;const run=(exe,args)=>execFileSync(path.join(bin,exe),args,{stdio:'pipe'});
 try{
  run('initdb',['-D',data,'-A','trust','-U','postgres','--no-locale','--encoding=UTF8']);run('pg_ctl',['-D',data,'-l',path.join(root,'pg.log'),'-o',`-F -c listen_addresses='' -c unix_socket_directories=${socket}`,'-w','start']);started=true;
  const connect=async()=>{const c=new Client({host:socket,user:'postgres',database:'postgres',port:5432});await c.connect();clients.push(c);return c},admin=await connect(),old=await connect(),fresh=await connect();
  await admin.query(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await admin.query(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await admin.query(fs.readFileSync('supabase/drafts/family_current_links_snapshot.sql','utf8'));
  // Forced-plan capability check only: this does not prove the production
  // planner will choose the indexes or that the plan is inexpensive at scale.
  await admin.query('set enable_seqscan=off');for(const side of ['parent','player']){const plan=(await admin.query(`explain (format json) select id from public.game9k_family_links where ${side}_id=$1 order by id limit 21`,[a])).rows[0]['QUERY PLAN'];assert.match(JSON.stringify(plan),new RegExp(`game9k_links_${side}_snapshot_draft_idx`))}await admin.query('reset enable_seqscan');
  await admin.query('insert into auth.users values($1),($2)',[a,b]);await admin.query("insert into public.game9k_progress_profiles(user_id,nickname) values($1,'A'),($2,'B')",[a,b]);await admin.query('insert into public.game9k_family_links(parent_id,player_id) values($1,$2)',[a,b]);const epoch=(await admin.query('select progress_epoch from public.game9k_progress_profiles where user_id=$1',[a])).rows[0].progress_epoch;
  for(const c of [old,fresh]){await c.query('set role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,false)",[a])}
  const read=c=>c.query('select public.game9k_current_family_links_snapshot_draft($1,$2) value',[a,epoch]);
  await old.query('begin isolation level repeatable read');assert.deepEqual((await read(old)).rows[0].value.links,[{role:'player',nickname:'B'}]);
  await admin.query('begin');await admin.query('delete from public.game9k_family_links where parent_id=$1',[a]);await admin.query('update public.game9k_progress_profiles set progress_epoch=gen_random_uuid() where user_id=$1',[a]);await admin.query('commit');
  // This stale result is expected, not evidence of revocation safety.
  assert.deepEqual((await read(old)).rows[0].value.links,[{role:'player',nickname:'B'}]);await assert.rejects(read(fresh),/Links unavailable/);await old.query('commit');await assert.rejects(read(old),/Links unavailable/);
 }finally{for(const c of clients)await c.end().catch(()=>{});if(started)try{run('pg_ctl',['-D',data,'-m','immediate','-w','stop'])}catch{}fs.rmSync(root,{recursive:true,force:true})}
});
