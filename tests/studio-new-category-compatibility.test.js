'use strict';
// Entirely local: fictional catalog and an in-memory legacy database. This is
// a regression for a release blocker, not evidence that deployment is safe.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PGlite}=require('@electric-sql/pglite');
const {prepareStudioPublicationDraft}=require('../lib/studio-catalog-publication-draft'),{validateSubmission}=require('../lib/submission-catalog'),{extractGames}=require('../scripts/catalog-maintenance');
const categories=require('../data/categories.json'),translations=require('../data/translations.json'),en=require('../data/descriptions-en.json'),vi=require('../data/descriptions-vi.json'),multilingual=require('../data/descriptions-multilingual.json');
test('a generated category still fails closed at the legacy submission and database boundaries',async()=>{
 const id=randomUUID(),key='fictional-'+id,name='Fictional category '+id;
 const submission={id,titolo:'Fictional game',url:`https://example.invalid/${id}`,img:'https://example.invalid/image',english:'English description',language:'fr',localDescription:'Description française'};
 const files=prepareStudioPublicationDraft({html:fs.readFileSync('index.html','utf8'),categories,translations,descriptions:{en,vi,multilingual},submission,decision:{kind:'new',key,name},reservedSlugs:['account','admin','api','studio','studios']});
 const game=extractGames(files['index.html']).at(-1),groups=JSON.parse(files['data/categories.json']),copy=JSON.parse(files['data/translations.json']);assert.equal(game.categoria,key);assert.equal(groups.at(-1).slug,key);for(const lang of Object.keys(copy))assert.equal(copy[lang][13][groups.at(-1).index],name);
 assert.throws(()=>validateSubmission({...submission,desc:submission.english,categoria:key}),/Invalid category/);
 const db=new PGlite();try{
  await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$");
  await db.exec(fs.readFileSync('supabase/migrations/20261205000000_studio.sql','utf8'));await db.query('insert into auth.users values($1)',[id]);
  const insert='insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values($1,$2,$3,$4,$5,$6,$7)';
  await assert.rejects(db.query(insert,[id,'Studio',submission.titolo,submission.url,submission.img,submission.english,key]),/check constraint/);
  await db.query(insert,[id,'Studio',submission.titolo,submission.url,submission.img,submission.english,'puzzle']);assert.equal((await db.query('select count(*)::int n from public.game9k_submissions')).rows[0].n,1);
 }finally{await db.close()}
});
