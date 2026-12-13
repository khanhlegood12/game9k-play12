'use strict';
// Fictional local database only. The source SHA is invented and proves nothing
// about GitHub; the checked-in catalog is used only as a local test fixture.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite');
const categories=require('../data/categories.json'),translations=require('../data/translations.json');
const owner='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222';
test('local published-catalog fixture fences names, slugs, aliases and incomplete snapshots',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
  for(const f of ['studio_submission_details.sql','studio_published_catalog_guard.sql'])await db.exec(fs.readFileSync('supabase/drafts/'+f,'utf8'));
  await db.query('insert into auth.users values($1),($2)',[owner,admin]);await db.query('insert into public.game9k_admins values($1)',[admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,'Studio')",[owner]);
  const as=async id=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};await as(owner);
  const id=(await db.query("select public.game9k_submit_game_details_draft($1,'Studio','Game','https://example.invalid/game','https://example.invalid/image','English','vi','Local',null,'Words') id",[owner])).rows[0].id,revision=(await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[id])).rows[0].review_revision;
  const existingId=(await db.query("select public.game9k_submit_game_details_draft($1,'Studio','Other','https://example.invalid/other','https://example.invalid/image','English','vi','Local',null,'Words') id",[owner])).rows[0].id,existingRev=(await db.query('select review_revision from public.game9k_submission_details_draft where submission_id=$1',[existingId])).rows[0].review_revision;
  const review=(key,name)=>db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,revision,key,name,admin]);await as(admin);
  await assert.rejects(review('fresh-key','Fresh label'),/fixture unavailable/);await assert.rejects(db.query('select * from public.game9k_published_categories_draft'),/permission denied/);await assert.rejects(db.query("update public.game9k_published_catalog_snapshot_draft set state='ready'"),/permission denied/);
  // Choosing an existing canonical category does not create a new reservation.
  await db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[existingId,existingRev,'arcade',null,admin]);
  await db.exec('reset role');await db.query("insert into public.game9k_published_catalog_snapshot_draft values(true,$1,$2,'building')",['a'.repeat(40),categories.length]);
  for(const group of categories){await db.query('insert into public.game9k_published_categories_draft values($1,$2,$3)',[group.keys[0],group.slug,group.keys]);for(const [lang,text] of Object.entries(translations))await db.query('insert into public.game9k_published_category_labels_draft values($1,$2,$3)',[group.keys[0],lang,text[13][group.index]])}
  await db.exec("update public.game9k_published_catalog_snapshot_draft set state='ready'");await assert.rejects(db.query("delete from public.game9k_published_category_labels_draft where category_key='puzzle' and language='vi'"),/not building/);await as(admin);
  for(const [lang,text] of Object.entries(translations))for(const group of categories)await assert.rejects(review('fresh-key',text[13][group.index]),/Published category collision/,`${lang}:${group.slug}`);
  await assert.rejects(review('fresh-key','  Ｐｕｚｚｌｅ  '),/Published category collision/);await assert.rejects(review('sparabolle','Fresh label'),/Published category collision/);await assert.rejects(review('jigsaw-puzzles','Fresh label'),/Published category collision/);
  await db.exec("reset role;update public.game9k_published_catalog_snapshot_draft set expected_category_count=expected_category_count+1");await as(admin);await assert.rejects(review('fresh-key','Fresh label'),/fixture unavailable/);
  await db.exec("reset role;update public.game9k_published_catalog_snapshot_draft set expected_category_count=expected_category_count-1;update public.game9k_published_catalog_snapshot_draft set state='building';delete from public.game9k_published_category_labels_draft where category_key='puzzle' and language='vi';update public.game9k_published_catalog_snapshot_draft set state='ready'");await as(admin);await assert.rejects(review('fresh-key','Fresh label'),/fixture unavailable/);
  await db.exec("reset role;update public.game9k_published_catalog_snapshot_draft set state='building'");await db.query('insert into public.game9k_published_category_labels_draft values($1,$2,$3)',['puzzle','vi',translations.vi[13][1]]);await db.exec("update public.game9k_published_catalog_snapshot_draft set state='ready'");await as(admin);
  const current=(await review('fresh-key','A fictional new category')).rows[0].game9k_review_category_draft;
  await assert.rejects(db.query('select public.game9k_review_category_draft($1,$2,$3,$4,$5)',[id,current,'another-key',' Giải đố ',admin]),/Published category collision/);
  await db.exec('reset role');assert.deepEqual((await db.query('select category_key,category_name from public.game9k_category_reservations_draft where submission_id=$1',[id])).rows,[{category_key:'fresh-key',category_name:'A fictional new category'}]);assert.equal((await db.query('select count(*)::int n from public.game9k_category_review_history_draft where submission_id=$1',[id])).rows[0].n,1);
 }finally{await db.close()}
});
