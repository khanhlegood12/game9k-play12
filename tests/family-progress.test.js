// Isolated PostgreSQL and RLS: no live accounts or data.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {PGlite} = require('@electric-sql/pglite');
const fs = require('node:fs');
const parent='11111111-1111-4111-8111-111111111111', child='22222222-2222-4222-8222-222222222222', stranger='33333333-3333-4333-8333-333333333333';
test('opt-in, bounded participation, two-way pairing, private suggestions and unlink', async()=>{
 const db=new PGlite();
 const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  for(const file of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);
  for(let i=1;i<=11;i++) await db.query('insert into public.game9k_progress_catalog(game_id) values ($1)',['game'+i]);
  await db.exec('set role authenticated'); await as(child);
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',(select progress_epoch from public.game9k_progress_profiles),auth.uid())"));
  await assert.rejects(db.query("select public.game9k_enable_progress(false,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))"));
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await assert.rejects(db.query("select public.game9k_record_play_start('unknown-game',(select progress_epoch from public.game9k_progress_profiles),auth.uid())"));
  await assert.rejects(db.query("insert into public.game9k_progress_catalog(game_id) values ('unknown-game')"));
  assert.equal((await db.query("select public.game9k_record_play_start('game1',(select progress_epoch from public.game9k_progress_profiles),auth.uid()) as ok")).rows[0].ok,true);
  assert.equal((await db.query("select public.game9k_record_play_start('game1',(select progress_epoch from public.game9k_progress_profiles),auth.uid()) as ok")).rows[0].ok,false);
  for(let i=2;i<=10;i++) assert.equal((await db.query('select public.game9k_record_play_start($1,(select progress_epoch from public.game9k_progress_profiles),auth.uid()) as ok',['game'+i])).rows[0].ok,true);
  assert.equal((await db.query("select public.game9k_record_play_start('game11',(select progress_epoch from public.game9k_progress_profiles),auth.uid()) as ok")).rows[0].ok,false);
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,10);
  await assert.rejects(db.query("select public.game9k_purge_old_play_starts(current_date)"));
  await assert.rejects(db.query("insert into public.game9k_play_starts(user_id,game_id) values ($1,'forged')",[child]));
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) as code")).rows[0].code;
  assert.match(code,/^[a-f0-9]{64}$/);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code]));
  await assert.rejects(db.query('select * from public.game9k_family_invites'));
  await as(parent); await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code]));
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const link=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) as id",[code])).rows[0].id;
  assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);
  assert.equal((await db.query('select public.game9k_family_score($1) as points',[link])).rows[0].points,10);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code]));
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'unknown-game','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link]));
  await db.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link]);
  await as(stranger); await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);
  assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);
  await assert.rejects(db.query('select public.game9k_family_score($1)',[link]));
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game1','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link]));
  await as(parent);
  const outstanding=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) as code")).rows[0].code;
  await as(child); assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game2','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link]));
  await db.query('select public.game9k_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),public.game9k_prepare_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles)))',[link]);
  assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[outstanding]));
  await as(parent); assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);
  const reverse=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) as code")).rows[0].code;
  await as(child); await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[reverse]);
  const cancelled=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) as code")).rows[0].code;
  await db.query('select public.game9k_cancel_family_invites(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))');
  await as(stranger); await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[cancelled]));
  // Stale game-level history is hidden and only a service role can purge it.
  await db.exec('reset role');
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values ($1,'old', (now() at time zone 'UTC')::date - 100)",[child]);
  await db.exec('set role authenticated'); await as(child);
  assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,10);
  await assert.rejects(db.query("select public.game9k_purge_old_play_starts((now() at time zone 'UTC')::date - 90)"));
  await db.exec('reset role; set role service_role');
  await assert.rejects(db.query("select public.game9k_purge_old_play_starts((now() at time zone 'UTC')::date - 1)"));
  assert.equal((await db.query("select public.game9k_purge_old_play_starts((now() at time zone 'UTC')::date - 90) as count")).rows[0].count,1);
  await db.exec('reset role; set role authenticated'); await as(child);
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,10);
  await db.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');
  await as(parent); assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,0); assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);
 } finally { await db.close(); }
});

test('catalog snapshots are service-only, atomic, validated and ordered by observation start', async () => {
 const {buildProgressCatalog} = require('../lib/progress-game-key');
 const {webcrypto} = require('node:crypto');
 const registry = await buildProgressCatalog([{url:'https://example.invalid/a'},{url:'https://example.invalid/b'},{url:'https://example.invalid/c'}], webcrypto);
 const [a,b,c] = registry.map(x=>x.game_id), sha1='a'.repeat(40), sha2='b'.repeat(40);
 const db = new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.exec('set role authenticated');
  await assert.rejects(db.query("select public.game9k_sync_progress_catalog($1,$2,now())",[JSON.stringify([a]),sha1]));
  await db.exec('reset role; set role service_role');
  const apply = (keys,sha,timeExpr) => db.query(`select public.game9k_sync_progress_catalog($1::jsonb,$2,${timeExpr}) as applied`,[JSON.stringify(keys),sha]);
  assert.equal((await apply([a,b],sha1,"now() - interval '10 seconds'")).rows[0].applied,true);
  await assert.rejects(apply([],sha1,'now()'));
  await assert.rejects(apply([a,a],sha1,'now()'));
  await assert.rejects(apply([a,'not-a-hash'],sha1,'now()'));
  await assert.rejects(apply([a,5],sha1,'now()'));
  await assert.rejects(apply([a],'bad-sha','now()'));
  await assert.rejects(apply([a],sha1,"now() + interval '1 hour'"));
  assert.equal((await apply([c],sha2,"now() - interval '20 seconds'")).rows[0].applied,false);
  assert.equal((await apply([b,c],sha2,"now() - interval '5 seconds'")).rows[0].applied,true);
  assert.equal((await apply([a],sha1,"now() - interval '10 seconds'")).rows[0].applied,false);
  await db.exec('reset role');
  const rows=(await db.query('select game_id,active from public.game9k_progress_catalog order by game_id')).rows;
  assert.deepEqual(rows,[{game_id:a,active:false},{game_id:b,active:true},{game_id:c,active:true}]);
  assert.equal((await db.query('select commit_sha from public.game9k_progress_catalog_state')).rows[0].commit_sha,sha2);
 } finally { await db.close(); }
});

test('expired invitation cannot be accepted and no raw invitation is stored', async () => {
 const {createHash} = require('node:crypto');
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2)',[parent,child]);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[parent]);
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) as code")).rows[0].code;
  await db.exec('reset role');
  const row=(await db.query('select code_hash from public.game9k_family_invites')).rows[0];
  assert.equal(row.code_hash,createHash('sha256').update(code).digest('hex'));
  assert.notEqual(row.code_hash,code);
  await db.exec("update public.game9k_family_invites set expires_at=now() - interval '1 second'");
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[child]);
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code]));
  await assert.rejects(db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code]));
  assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,0);
  await assert.rejects(db.query('select public.game9k_purge_expired_family_invites()'));
  await db.exec('reset role; set role service_role');
  assert.equal((await db.query('select public.game9k_purge_expired_family_invites() as removed')).rows[0].removed,1);
 } finally { await db.close(); }
});

test('isolated service sync supports every current game including records without IDs', async () => {
 const {buildProgressCatalog,progressGameKey} = require('../lib/progress-game-key');
 const {webcrypto} = require('node:crypto');
 const games=require('../data/games.json');
 const keys=(await buildProgressCatalog(games,webcrypto)).map(x=>x.game_id);
 const game=games.find(g=>!g.id);
 const key=await progressGameKey(game.url,webcrypto);
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1)',[child]);
  await db.exec('set role service_role');
  assert.equal((await db.query('select public.game9k_sync_progress_catalog($1::jsonb,$2,now()) as ok',[JSON.stringify(keys),'c'.repeat(40)])).rows[0].ok,true);
  await db.exec('reset role; set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[child]);
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  assert.equal((await db.query('select public.game9k_record_play_start($1,(select progress_epoch from public.game9k_progress_profiles),auth.uid()) as ok',[key])).rows[0].ok,true);
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,1);
 } finally { await db.close(); }
});

test('invitation preview requires opt-in and explicit, current role and nickname confirmation', async () => {
 const db=new PGlite(); const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);
  await db.exec('set role authenticated'); await as(parent);
  await assert.rejects(db.query("select public.game9k_enable_progress(true,'',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))"));
  await assert.rejects(db.query('select public.game9k_enable_progress(true,$1,auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))', ['a\nb']));
  await db.query("select public.game9k_enable_progress(true,'  Sample Parent  ',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await assert.rejects(db.query("select public.game9k_create_family_invite('parent',false,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))"));
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) as code")).rows[0].code;
  await assert.rejects(db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code]));
  await as(child);
  await assert.rejects(db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code]));
  await db.query("select public.game9k_enable_progress(true,'Sample Player',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const preview=(await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];
  await as(parent);
  const another=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(child);
  const anotherPreview=(await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[another])).rows[0];
  assert.notEqual(preview.creator_nickname_version,anotherPreview.creator_nickname_version);
  assert.deepEqual(Object.keys(preview).sort(),['creator_nickname','creator_nickname_version','creator_role','expires_at']);
  assert.equal(preview.creator_nickname,'Sample Parent'); assert.equal(preview.creator_role,'parent');
  assert.ok(new Date(preview.expires_at)>new Date());
  for(const args of [['parent','Sample Parent',false],['player','Sample Parent',true],['parent','Different name',true]])
   await assert.rejects(db.query('select public.game9k_accept_family_invite($1,$2,$3,$4,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))',[code,...args]));
  await as(parent); await db.query("select public.game9k_set_progress_nickname('New nickname',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  await db.query("select public.game9k_set_progress_nickname('Sample Parent',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  await as(child);
  const afterRevert=(await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];
  assert.equal(afterRevert.creator_nickname,preview.creator_nickname);assert.notEqual(afterRevert.creator_nickname_version,preview.creator_nickname_version);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Sample Parent',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),$2,(select invitation_version from public.game9k_progress_profiles))",[code,preview.creator_nickname_version]),/Invalid invitation/);
  await as(parent); await db.query("select public.game9k_set_progress_nickname('New nickname',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select nickname_revision from public.game9k_progress_profiles))");
  await as(child);
  await assert.rejects(db.query('select public.game9k_accept_family_invite($1,$2,$3,true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))',[code,'parent','Sample Parent']));
  assert.equal((await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0].creator_nickname,'New nickname');
  const link=(await db.query('select public.game9k_accept_family_invite($1,$2,$3,true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) as id',[code,'parent','New nickname'])).rows[0].id;
  assert.deepEqual((await db.query('select * from public.game9k_family_counterpart($1)',[link])).rows[0],{nickname:'New nickname',role:'parent'});
  await as(parent); assert.deepEqual((await db.query('select * from public.game9k_family_counterpart($1)',[link])).rows[0],{nickname:'Sample Player',role:'player'});
  await as(child);
  await assert.rejects(db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code]));
  await as(stranger); await db.query("select public.game9k_enable_progress(true,'Other',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await assert.rejects(db.query('select * from public.game9k_family_counterpart($1)',[link]));
  assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,0);
  assert.equal((await db.query('select * from public.game9k_progress_profiles')).rows.length,1);
 } finally { await db.close(); }
});

test('player dismisses suggestions across links, controls restoration, and parents cannot bump or bypass', async () => {
 const db=new PGlite(); const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);
  for(let i=0;i<22;i++) await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[`game${i}`]);
  await db.exec('set role authenticated');
  for(const id of [parent,child,stranger]) { await as(id); await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))"); }
  await as(child); const code1=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  const code2=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code")).rows[0].code;
  await as(parent); const link1=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code1])).rows[0].id;
  await as(stranger); const link2=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code2])).rows[0].id;
  const strangerEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const strangerToken=(await db.query('select suggestion_version from public.game9k_family_links where id=$1',[link2])).rows[0].suggestion_version;
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game0','direct',$2,$3,(select suggestion_version from public.game9k_family_links where id=$1))",[link2,parent,strangerEpoch]),/Invalid request/);
  await db.query("select public.game9k_recommend_game($1,'game0','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link2]);
  await as(parent); await db.query("select public.game9k_recommend_game($1,'game0','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link1]);
  let rec=(await db.query('select * from public.game9k_family_recommendations')).rows[0];
  const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const parentToken=(await db.query('select suggestion_version from public.game9k_family_links where id=$1',[link1])).rows[0].suggestion_version;
  assert.notEqual(parentToken,strangerToken);
  await assert.rejects(db.query('select public.game9k_remove_recommendation($1,$2,$3,(select removal_version from public.game9k_progress_profiles))',[rec.id,child,parentEpoch]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_remove_recommendation($1,$2,$3,(select removal_version from public.game9k_progress_profiles))',[rec.id,parent,strangerEpoch]),/Recommendation unavailable/);
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game1','direct',$2,$3,(select suggestion_version from public.game9k_family_links where id=$1))",[link1,parent,strangerEpoch]),/Link unavailable/);
  await db.query("select public.game9k_recommend_game($1,'game1','direct',$2,$3,(select suggestion_version from public.game9k_family_links where id=$1))",[link1,parent,parentEpoch]);
  const removable=(await db.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;
  await db.query('select public.game9k_remove_recommendation($1,$2,$3,(select removal_version from public.game9k_progress_profiles))',[removable,parent,parentEpoch]);
  await assert.rejects(db.query('select public.game9k_remove_recommendation($1,$2,$3,(select removal_version from public.game9k_progress_profiles))',[removable,parent,parentEpoch]),/Recommendation unavailable/);
  await db.query("select public.game9k_recommend_game($1,'game0','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link1]);
  assert.deepEqual((await db.query('select * from public.game9k_family_recommendations')).rows[0],rec);
  await assert.rejects(db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[rec.id]));
  await assert.rejects(db.query("insert into public.game9k_family_suppressed_games(player_id,game_id) values($1,'game0')",[child]));
  await as(child); assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,2);
  const childEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await assert.rejects(db.query('select public.game9k_dismiss_recommendation($1,$2,$3,(select dismiss_version from public.game9k_progress_profiles))',[rec.id,parent,parentEpoch]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_dismiss_recommendation($1,$2,$3,(select dismiss_version from public.game9k_progress_profiles))',[rec.id,child,parentEpoch]),/Recommendation unavailable/);
  await db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[rec.id]);
  assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);
  assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,1);
  await assert.rejects(db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[rec.id]));
  for(const [id,link] of [[parent,link1],[stranger,link2]]) {
   await as(id); assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,0);
   await assert.rejects(db.query("select public.game9k_recommend_game($1,'game0','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link]),/Suggestion unavailable/);
   await assert.rejects(db.query("select public.game9k_restore_suppressed_game('game0',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suppression_version from public.game9k_family_suppressed_games where game_id='game0'))"));
  }
  await as(child);
  const oldSuppression=(await db.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game0'")).rows[0].suppression_version;
  await assert.rejects(db.query("select public.game9k_restore_suppressed_game('game0',$1,$2,$3)",[parent,childEpoch,oldSuppression]),/Invalid request/);
  await assert.rejects(db.query("select public.game9k_restore_suppressed_game('game0',$1,$2,$3)",[child,parentEpoch,oldSuppression]),/Progress not enabled or changed/);
  await db.query("select public.game9k_restore_suppressed_game('game0',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suppression_version from public.game9k_family_suppressed_games where game_id='game0'))");
  assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,0);
  await as(stranger);
  assert.notEqual((await db.query('select suggestion_version from public.game9k_family_links where id=$1',[link2])).rows[0].suggestion_version,strangerToken);
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game0','direct',$2,$3,$4)",[link2,stranger,strangerEpoch,strangerToken]),/Suggestion unavailable/);
  await as(parent);
  assert.notEqual((await db.query('select suggestion_version from public.game9k_family_links where id=$1',[link1])).rows[0].suggestion_version,parentToken);
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game1','direct',$2,$3,$4)",[link1,parent,parentEpoch,parentToken]),/Suggestion unavailable/);
  for(let i=0;i<20;i++) await db.query("select public.game9k_recommend_game($1,$2,'gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link1,`game${i}`]);
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game20','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link1]),/Suggestion limit reached/);
  await db.query("select public.game9k_recommend_game($1,'game0','direct',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link1]);
  rec=(await db.query("select * from public.game9k_family_recommendations where game_id='game0'")).rows[0];
  await as(child); await db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select dismiss_version from public.game9k_progress_profiles))',[rec.id]);
  const newSuppression=(await db.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game0'")).rows[0].suppression_version;
  assert.notEqual(newSuppression,oldSuppression);
  await assert.rejects(db.query("select public.game9k_restore_suppressed_game('game0',$1,$2,$3)",[child,childEpoch,oldSuppression]),/Game unavailable/);
  await db.query('select public.game9k_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),public.game9k_prepare_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles)))',[link1]);
  assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,1);
  await db.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,0);
 } finally { await db.close(); }
});

test('old opt-in epochs cannot record after opting out and in or for another account',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2)',[child,parent]);
  await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1'); set role authenticated");
  await as(child);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const old=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',null,auth.uid())"));
  await db.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))'); await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const current=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  assert.notEqual(old,current);
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',$1,auth.uid())",[old]));
  await as(parent);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',$1,auth.uid())",[current]));
  await as(child);
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',$1,$2)",[current,parent]),/Account changed/);
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',$1,null)",[current]),/Account changed/);
  assert.equal((await db.query("select public.game9k_record_play_start('game1',$1,auth.uid()) ok",[current])).rows[0].ok,true);
 } finally {await db.close();}
});

test('consent and nickname mutations reject account switches and stale epochs',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[child,parent]);await db.exec('set role authenticated');
  await as(child);await assert.rejects(db.query("select public.game9k_enable_progress(true,'Sample',$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))",[parent]),/Account changed/);
  assert.equal((await db.query('select * from public.game9k_progress_profiles')).rows.length,0);
  await db.query("select public.game9k_enable_progress(true,'Sample',$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))",[child]);const old=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await assert.rejects(db.query('select public.game9k_disable_progress($1,$2,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[parent,old]),/Account changed/);
  await assert.rejects(db.query("select public.game9k_set_progress_nickname('Changed',$1,$2,(select nickname_revision from public.game9k_progress_profiles))",[parent,old]),/Account changed/);
  assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Sample');
  assert.equal((await db.query('select public.game9k_disable_progress($1,$2,(select consent_version from public.game9k_prepare_progress_consent(auth.uid()))) ok',[child,old])).rows[0].ok,true);
  await assert.rejects(db.query('select public.game9k_disable_progress($1,$2,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[child,old]),/Progress changed/);
  await db.query("select public.game9k_enable_progress(true,'New',$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))",[child]);const current=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;assert.notEqual(old,current);
  await assert.rejects(db.query('select public.game9k_disable_progress($1,$2,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[child,old]),/Progress changed/);
  await assert.rejects(db.query("select public.game9k_set_progress_nickname('Changed',$1,$2,(select nickname_revision from public.game9k_progress_profiles))",[child,old]),/Progress not enabled or changed/);
  assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'New');
  await as(parent);await db.query("select public.game9k_enable_progress(true,'Parent',$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))",[parent]);const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await assert.rejects(db.query('select public.game9k_disable_progress($1,$2,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[child,parentEpoch]),/Account changed/);
  assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Parent');
 }finally {await db.close();}
});



test('consent versions reject stale confirmations and persist only a minimal marker after opt-out',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[child,parent]);await db.exec('set role authenticated');await as(child);
  await assert.rejects(db.query('select public.game9k_prepare_progress_consent($1)',[parent]),/Account changed/);
  await assert.rejects(db.query('select * from public.game9k_progress_consent_versions'));
  const prepare=async()=>(await db.query('select * from public.game9k_prepare_progress_consent($1)',[child])).rows[0];
  const first=await prepare();assert.equal(first.progress_epoch,null);
  // Opting out while already off revokes an earlier pending opt-in.
  assert.equal((await db.query('select public.game9k_disable_progress($1,null,$2) ok',[child,first.consent_version])).rows[0].ok,false);
  await assert.rejects(db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[child,first.consent_version]),/Consent changed/);
  const second=await prepare();assert.notEqual(second.consent_version,first.consent_version);
  await db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[child,second.consent_version]);
  await assert.rejects(db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[child,second.consent_version]),/Consent changed/);
  const enabled=await prepare();assert.ok(enabled.progress_epoch);assert.notEqual(enabled.consent_version,second.consent_version);
  await assert.rejects(db.query('select public.game9k_disable_progress($1,$2,$3)',[child,enabled.progress_epoch,second.consent_version]),/Consent changed/);
  assert.equal((await db.query('select public.game9k_disable_progress($1,$2,$3) ok',[child,enabled.progress_epoch,enabled.consent_version])).rows[0].ok,true);
  await assert.rejects(db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[child,enabled.consent_version]),/Consent changed/);
  assert.equal((await db.query('select * from public.game9k_progress_profiles')).rows.length,0);
  await db.exec('reset role');let marker=(await db.query('select * from public.game9k_progress_consent_versions where user_id=$1',[child])).rows;
  assert.equal(marker.length,1);assert.deepEqual(Object.keys(marker[0]).sort(),['consent_version','invite_window_count','invite_window_started_at','user_id']);
  await db.query('delete from auth.users where id=$1',[child]);
  assert.equal((await db.query('select * from public.game9k_progress_consent_versions where user_id=$1',[child])).rows.length,0);
 }finally {await db.close();}
});

test('consent reconciliation fences old requests and returns only the owner state',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[child,parent]);await db.exec('set role authenticated');await as(child);
  await assert.rejects(db.query('select * from public.game9k_fence_progress_consent($1)',[parent]),/Account changed/);
  const prepared=(await db.query('select * from public.game9k_prepare_progress_consent($1)',[child])).rows[0];
  const fenced=(await db.query('select * from public.game9k_fence_progress_consent($1)',[child])).rows[0];
  assert.equal(fenced.progress_epoch,null);assert.notEqual(fenced.consent_version,prepared.consent_version);
  await assert.rejects(db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[child,prepared.consent_version]),/Consent changed/);
  // A new explicit confirmation can use a fresh version after reconciliation.
  await db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[child,fenced.consent_version]);
  const next=(await db.query('select * from public.game9k_fence_progress_consent($1)',[child])).rows[0];
  assert.ok(next.progress_epoch);assert.notEqual(next.consent_version,fenced.consent_version);
  const repeated=(await db.query('select * from public.game9k_fence_progress_consent($1)',[child])).rows[0];
  assert.equal(repeated.progress_epoch,next.progress_epoch);assert.notEqual(repeated.consent_version,next.consent_version);
  await db.exec('reset role; set role anon');await assert.rejects(db.query('select public.game9k_fence_progress_consent($1)',[child]));
 }finally {await db.close();}
});

test('invitation mutations reject a different account and an old progress epoch',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const enable=()=>db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
 const epoch=async()=> (await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2)',[parent,child]);await db.exec('set role authenticated');
  await as(parent);await enable();const parentEpoch=await epoch();
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,$1,$2,(select invitation_version from public.game9k_progress_profiles)) code",[parent,parentEpoch])).rows[0].code;
  await as(child);await enable();const old=await epoch();
  await assert.rejects(db.query("select public.game9k_create_family_invite('player',true,$1,$2,(select invitation_version from public.game9k_progress_profiles))",[parent,parentEpoch]));
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,$2,$3,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code,parent,parentEpoch]));
  await db.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[old]);await enable();const current=await epoch();assert.notEqual(old,current);
  await assert.rejects(db.query("select public.game9k_create_family_invite('player',true,$1,$2,(select invitation_version from public.game9k_progress_profiles))",[child,old]),/Progress not enabled or changed/);
  await assert.rejects(db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,$2,$3,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code,child,old]),/Invalid invitation/);
  assert.ok((await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,$2,$3,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,child,current])).rows[0].id);
 }finally{await db.close()}
});

test('invitation version guards cancellation and unlink against stale confirmations',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const enable=()=>db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
 const state=async()=>(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[parent,child]);await db.exec('set role authenticated');
  await as(parent);await enable();const before=await state();
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,$1,$2,$3) code",[parent,before.progress_epoch,before.invitation_version])).rows[0].code;
  await assert.rejects(db.query('select public.game9k_cancel_family_invites($1,$2,$3)',[parent,before.progress_epoch,before.invitation_version]),/Invitations changed/);
  const current=await state();assert.notEqual(current.invitation_version,before.invitation_version);
  await as(child);await enable();const childBefore=await state();
  await assert.rejects(db.query('select public.game9k_cancel_family_invites($1,$2,$3)',[parent,current.progress_epoch,current.invitation_version]),/Invalid request/);
  const link=(await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,$2,$3,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,child,childBefore.progress_epoch])).rows[0].id;
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,public.game9k_prepare_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles)))',[link,parent,current.progress_epoch]),/Invalid request/);
  await db.query('select public.game9k_unlink_family($1,$2,$3,public.game9k_prepare_unlink_family($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles)))',[link,child,childBefore.progress_epoch]);
  const childAfter=await state();assert.notEqual(childAfter.invitation_version,childBefore.invitation_version);
  await assert.rejects(db.query("select public.game9k_create_family_invite('player',true,$1,$2,$3)",[child,childBefore.progress_epoch,childBefore.invitation_version]),/Invitations changed/);
  await as(parent);const parentAfter=await state();assert.notEqual(parentAfter.invitation_version,current.invitation_version);
  await assert.rejects(db.query('select public.game9k_cancel_family_invites($1,$2,$3)',[parent,current.progress_epoch,current.invitation_version]),/Invitations changed/);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select public.game9k_cancel_family_invites($1,$2,$3)',[parent,current.progress_epoch,parentAfter.invitation_version]));
 }finally{await db.close()}
});

test('nickname revisions reject stale edits without changing invitation previews',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const enable=()=>db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[parent,child]);await db.exec('set role authenticated');
  await as(parent);await enable();const old=(await db.query('select progress_epoch,nickname_revision from public.game9k_progress_profiles')).rows[0];
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[old.progress_epoch])).rows[0].code;
  await as(child);await enable();const first=(await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];
  await assert.rejects(db.query("select public.game9k_set_progress_nickname('Wrong',$1,$2,$3)",[parent,old.progress_epoch,old.nickname_revision]),/Account changed/);
  await as(parent);await db.query("select public.game9k_set_progress_nickname('New',$1,$2,$3)",[parent,old.progress_epoch,old.nickname_revision]);
  const current=(await db.query('select nickname,nickname_revision from public.game9k_progress_profiles')).rows[0];assert.equal(current.nickname,'New');assert.notEqual(current.nickname_revision,old.nickname_revision);
  await as(child);const second=(await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0];assert.notEqual(first.creator_nickname_version,second.creator_nickname_version);
  await as(parent);await assert.rejects(db.query("select public.game9k_set_progress_nickname('Stale',$1,$2,$3)",[parent,old.progress_epoch,old.nickname_revision]),/Progress not enabled or changed/);
  await assert.rejects(db.query("select public.game9k_set_progress_nickname('Invalid',$1,$2,null)",[parent,old.progress_epoch]),/Progress not enabled or changed/);
  await as(child);assert.deepEqual((await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0],second);
  // Fencing invalidates unresolved edits without changing the name or preview.
  await as(parent);await assert.rejects(db.query('select * from public.game9k_fence_progress_nickname($1,$2)',[child,old.progress_epoch]),/Account changed/);
  const fence=(await db.query('select * from public.game9k_fence_progress_nickname($1,$2)',[parent,old.progress_epoch])).rows[0];
  assert.equal(fence.nickname,'New');assert.notEqual(fence.nickname_revision,current.nickname_revision);
  await assert.rejects(db.query("select public.game9k_set_progress_nickname('Lost',$1,$2,$3)",[parent,old.progress_epoch,current.nickname_revision]),/Progress not enabled or changed/);
  await as(child);assert.deepEqual((await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows[0],second);
  await as(parent);await db.query("select public.game9k_set_progress_nickname('New',$1,$2,$3)",[parent,old.progress_epoch,fence.nickname_revision]);
  const same=(await db.query('select nickname,nickname_revision from public.game9k_progress_profiles')).rows[0];assert.equal(same.nickname,'New');assert.notEqual(same.nickname_revision,current.nickname_revision);
  await db.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[old.progress_epoch]);await enable();
  await assert.rejects(db.query("select public.game9k_set_progress_nickname('Old',$1,$2,$3)",[parent,old.progress_epoch,same.nickname_revision]),/Progress not enabled or changed/);
  await assert.rejects(db.query('select * from public.game9k_fence_progress_nickname($1,$2)',[parent,old.progress_epoch]),/Progress not enabled or changed/);
  await assert.rejects(db.query("update public.game9k_progress_profiles set nickname='forged' where user_id=$1",[parent]));
  await db.exec('reset role; set role anon');await assert.rejects(db.query("select public.game9k_set_progress_nickname('Old',$1,$2,$3)",[parent,old.progress_epoch,same.nickname_revision]));await assert.rejects(db.query('select * from public.game9k_fence_progress_nickname($1,$2)',[parent,old.progress_epoch]));
 }finally{await db.close()}
});

test('unlink snapshots do not erase invitations created after confirmation',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const enable=()=>db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
 const epoch=async()=>(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
 const invite=async role=>(await db.query('select public.game9k_create_family_invite($1,true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) code',[role])).rows[0].code;
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);await db.exec('set role authenticated');
  for(const id of [parent,child,stranger]) {await as(id);await enable()}
  await as(parent);const original=await invite('parent');await as(child);const childEpoch=await epoch();
  const link=(await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[original,childEpoch])).rows[0].id;
  const prepare=async()=> (await db.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[link,childEpoch])).rows[0].token;
  let token=await prepare();await assert.rejects(db.query('select * from public.game9k_family_unlink_challenges'));
  await as(stranger);const strangerEpoch=await epoch();await assert.rejects(db.query('select public.game9k_prepare_unlink_family($1,$2,$3)',[link,stranger,strangerEpoch]),/Link unavailable/);
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,stranger,strangerEpoch,token]),/Link unavailable/);
  await as(parent);const newer=await invite('parent');await as(child);
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,token]),/Link changed or confirmation expired/);
  assert.equal((await db.query('select * from public.game9k_family_links')).rows.length,1);assert.equal((await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[newer])).rows.length,1);
  token=await prepare(); // A second acceptance of this existing link changes intent.
  await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[newer,childEpoch]);
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,token]),/Link changed or confirmation expired/);
  token=await prepare();await invite('player');
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,token]),/Link changed or confirmation expired/);
  const prior=await prepare();token=await prepare();assert.notEqual(prior,token);
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,prior]),/Link changed or confirmation expired/);
  await assert.rejects(db.query('select public.game9k_purge_expired_unlink_challenges()'));
  await db.exec('reset role');await db.query("update public.game9k_family_unlink_challenges set expires_at=clock_timestamp()-interval '1 second' where link_id=$1",[link]);await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,token]),/Link changed or confirmation expired/);
  await db.exec('reset role;set role service_role');assert.equal((await db.query('select public.game9k_purge_expired_unlink_challenges() n')).rows[0].n,1);
  await db.exec('reset role;set role authenticated');token=await prepare();await db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,token]);
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,token]),/Link unavailable/);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_family_unlink_challenges')).rows[0].n,0);
 }finally{await db.close()}
});

test('unlink fence resolves only the caller confirmation and does not disclose unrelated links',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);await db.exec('set role authenticated');
  for(const id of [parent,child,stranger]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(parent);const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[parentEpoch])).rows[0].code;
  await as(child);const childEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const link=(await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,childEpoch])).rows[0].id;
  const childToken=(await db.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[link,childEpoch])).rows[0].token;
  await as(parent);const parentToken=(await db.query('select public.game9k_prepare_unlink_family($1,auth.uid(),$2) token',[link,parentEpoch])).rows[0].token;
  await as(stranger);const strangerEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  assert.equal((await db.query('select public.game9k_fence_unlink_family($1,$2,$3) linked',[link,stranger,strangerEpoch])).rows[0].linked,false);
  assert.equal((await db.query("select public.game9k_fence_unlink_family('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',$1,$2) linked",[stranger,strangerEpoch])).rows[0].linked,false);
  await as(child);await assert.rejects(db.query('select public.game9k_fence_unlink_family($1,$2,$3)',[link,parent,parentEpoch]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_fence_unlink_family($1,$2,$3)',[link,child,parentEpoch]),/Progress not enabled or changed/);
  assert.equal((await db.query('select public.game9k_fence_unlink_family($1,$2,$3) linked',[link,child,childEpoch])).rows[0].linked,true);
  assert.equal((await db.query('select public.game9k_fence_unlink_family($1,$2,$3) linked',[link,child,childEpoch])).rows[0].linked,true);
  await assert.rejects(db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,child,childEpoch,childToken]),/Link changed or confirmation expired/);
  await as(parent);await db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[link,parent,parentEpoch,parentToken]);
  await as(child);assert.equal((await db.query('select public.game9k_fence_unlink_family($1,$2,$3) linked',[link,child,childEpoch])).rows[0].linked,false);
  await db.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[childEpoch]);
  await assert.rejects(db.query('select public.game9k_fence_unlink_family($1,$2,$3)',[link,child,childEpoch]),/Progress not enabled or changed/);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select public.game9k_fence_unlink_family($1,$2,$3)',[link,child,childEpoch]));
 }finally {await db.close()}
});

test('invitation fence scopes account and epoch and invalidates old intent',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[parent,child]);await db.exec('set role authenticated');
  for(const id of [parent,child]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  const childEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await as(parent);const before=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];
  await assert.rejects(db.query('select public.game9k_fence_family_invites($1,$2)',[child,before.progress_epoch]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_fence_family_invites($1,$2)',[parent,childEpoch]),/Progress not enabled or changed/);
  assert.equal((await db.query('select public.game9k_fence_family_invites($1,$2) n',[parent,before.progress_epoch])).rows[0].n,0);
  await assert.rejects(db.query("select public.game9k_create_family_invite('parent',true,$1,$2,$3)",[parent,before.progress_epoch,before.invitation_version]),/Invitations changed/);
  await assert.rejects(db.query('select public.game9k_cancel_family_invites($1,$2,$3)',[parent,before.progress_epoch,before.invitation_version]),/Invitations changed/);
  const after=(await db.query('select invitation_version from public.game9k_progress_profiles')).rows[0].invitation_version;
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,$1,$2,$3) code",[parent,before.progress_epoch,after])).rows[0].code;
  assert.equal((await db.query('select public.game9k_fence_family_invites($1,$2) n',[parent,before.progress_epoch])).rows[0].n,1);
  await as(child);assert.equal((await db.query('select * from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))',[code])).rows.length,1);
  assert.equal((await db.query('select public.game9k_fence_family_invites($1,$2) n',[child,childEpoch])).rows[0].n,0);
  await as(parent);await db.exec('reset role');await db.query("update public.game9k_family_invites set expires_at=clock_timestamp()-interval '1 second' where creator_id=$1",[parent]);await db.exec('set role authenticated');
  assert.equal((await db.query('select public.game9k_fence_family_invites($1,$2) n',[parent,before.progress_epoch])).rows[0].n,0);
  await db.query('select public.game9k_disable_progress(auth.uid(),$1,(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))',[before.progress_epoch]);
  await assert.rejects(db.query('select public.game9k_fence_family_invites($1,$2)',[parent,before.progress_epoch]),/Progress not enabled or changed/);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select public.game9k_fence_family_invites($1,$2)',[parent,before.progress_epoch]));
 }finally{await db.close()}
});

test('only the player can pause and resume activity sharing per parent',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 const snapshot=async id=>(await db.query('select activity_sharing_enabled,activity_sharing_version from public.game9k_family_links where id=$1',[id])).rows[0];
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1');set role authenticated");
  for(const id of [parent,child,stranger]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(child);const childEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await assert.rejects(db.query("select public.game9k_record_play_start('game1',auth.uid()::uuid,auth.uid())")); // invalid epoch never records
  await db.query("select public.game9k_record_play_start('game1',$1,auth.uid())",[childEpoch]);
  const issue=async()=>(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[childEpoch])).rows[0].code;
  const code1=await issue(),code2=await issue();
  const accept=async code=>(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code])).rows[0].id;
  await as(parent);const link1=await accept(code1);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);assert.equal((await db.query('select public.game9k_family_score($1) n',[link1])).rows[0].n,1);
  const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;const original=await snapshot(link1);
  await assert.rejects(db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,false)',[link1,parent,parentEpoch,original.activity_sharing_version]),/Link unavailable/);
  await assert.rejects(db.query('select public.game9k_fence_family_activity_sharing($1,$2,$3)',[link1,parent,parentEpoch]),/Link unavailable/);
  await assert.rejects(db.query('update public.game9k_family_links set activity_sharing_enabled=false where id=$1',[link1]));
  await as(stranger);const link2=await accept(code2);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);
  await as(child);assert.equal((await db.query('select public.game9k_family_score($1) n',[link1])).rows[0].n,1);
  await assert.rejects(db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,false)',[link1,parent,childEpoch,original.activity_sharing_version]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,false)',[link1,child,parentEpoch,original.activity_sharing_version]),/Link unavailable/);
  await db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,false)',[link1,child,childEpoch,original.activity_sharing_version]);
  const paused=await snapshot(link1);assert.equal(paused.activity_sharing_enabled,false);assert.notEqual(paused.activity_sharing_version,original.activity_sharing_version);
  await assert.rejects(db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,true)',[link1,child,childEpoch,original.activity_sharing_version]),/Sharing changed/);
  await as(parent);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);await assert.rejects(db.query('select public.game9k_family_score($1)',[link1]),/Link unavailable/);assert.equal((await db.query('select * from public.game9k_family_links where id=$1',[link1])).rows.length,1);
  await db.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[link1]);
  await as(stranger);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);assert.equal((await db.query('select public.game9k_family_score($1) n',[link2])).rows[0].n,1);
  await as(child);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,1);assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);
  const code3=await issue();await as(parent);assert.equal(await accept(code3),link1);assert.equal((await snapshot(link1)).activity_sharing_enabled,false);
  await as(child);assert.equal((await db.query('select public.game9k_fence_family_activity_sharing($1,$2,$3) enabled',[link1,child,childEpoch])).rows[0].enabled,false);
  await assert.rejects(db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,true)',[link1,child,childEpoch,paused.activity_sharing_version]),/Sharing changed/);
  const fresh=await snapshot(link1);await db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,true)',[link1,child,childEpoch,fresh.activity_sharing_version]);
  await as(parent);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);assert.equal((await db.query('select public.game9k_family_score($1) n',[link1])).rows[0].n,1);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select public.game9k_fence_family_activity_sharing($1,$2,$3)',[link1,child,childEpoch]));
 }finally{await db.close()}
});

test('bounded parent activity read checks current account, epoch and per-link sharing version',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2),($3)',[parent,child,stranger]);await db.exec('set role authenticated');
  for(const id of [parent,child,stranger]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(child);const childEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[childEpoch])).rows[0].code;
  await as(parent);const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const link=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,parentEpoch])).rows[0].id;
  const version=(await db.query('select activity_sharing_version from public.game9k_family_links where id=$1',[link])).rows[0].activity_sharing_version;
  await db.exec('reset role');await db.query('update public.game9k_progress_profiles set participation_points=9007199254740993 where user_id=$1',[child]);
  for(let i=0;i<10;i++)await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,$2,(now() at time zone 'UTC')::date - $3::integer)",[child,`game${i}`,i]);
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) values($1,'old',(now() at time zone 'UTC')::date - 100)",[child]);
  await db.exec('set role authenticated');
  const read=()=>db.query('select public.game9k_read_family_activity($1,$2,$3,$4) data',[link,parent,parentEpoch,version]);
  const payload=(await read()).rows[0].data;assert.deepEqual(Object.keys(payload).sort(),['participation_points','starts']);assert.equal(payload.participation_points,'9007199254740993');assert.equal(payload.starts.length,8);
  assert.deepEqual(payload.starts.map(x=>x.game_id),Array.from({length:8},(_,i)=>`game${i}`));assert.ok(payload.starts.every(x=>Object.keys(x).sort().join(',')==='game_id,play_date' && /^\d{4}-\d{2}-\d{2}$/.test(x.play_date)));
  await assert.rejects(db.query('select public.game9k_read_family_activity($1,$2,$3,$4)',[link,child,parentEpoch,version]),/Activity unavailable/);
  await assert.rejects(db.query('select public.game9k_read_family_activity($1,$2,$3,$4)',[link,parent,childEpoch,version]),/Activity unavailable/);
  await as(stranger);await assert.rejects(read(),/Activity unavailable/);
  await as(child);await assert.rejects(db.query('select public.game9k_read_family_activity($1,$2,$3,$4)',[link,child,childEpoch,version]),/Activity unavailable/);
  await db.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,false)',[link,childEpoch,version]);await as(parent);await assert.rejects(read(),/Activity unavailable/);
  await as(child);const paused=(await db.query('select activity_sharing_version from public.game9k_family_links where id=$1',[link])).rows[0].activity_sharing_version;
  await db.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,true)',[link,childEpoch,paused]);await as(parent);await assert.rejects(read(),/Activity unavailable/);
  const fresh=(await db.query('select activity_sharing_version from public.game9k_family_links where id=$1',[link])).rows[0].activity_sharing_version;
  assert.equal((await db.query('select public.game9k_read_family_activity($1,$2,$3,$4) data',[link,parent,parentEpoch,fresh])).rows[0].data.starts.length,8);
  await db.exec('reset role;set role anon');await assert.rejects(db.query('select public.game9k_read_family_activity($1,$2,$3,$4)',[link,parent,parentEpoch,fresh]));
 }finally{await db.close()}
});
