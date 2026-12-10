const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const messages=require('../data/reconcile-translations.json');
const languages=require('../data/studio-translations.json');
const id='11111111-1111-4111-8111-111111111111';
const pr='https://github.com/khanhlegood2/giochi-playcombo/pull/123';
const env=name=>({SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-only'})[name];
const req=(data,auth='Bearer owner')=>new Request('https://edge.invalid',{method:'POST',headers:{authorization:auth,'content-type':'application/json'},body:JSON.stringify(data)});
test('reconciliation binds the server observation to the private stored URL without returning it',async()=>{
  const {handle}=await import('../supabase/functions/reconcile-submission/index.ts');
  const {createHash}=require('node:crypto');const nonce='a'.repeat(64),digest=createHash('sha256').update(`${nonce}:${pr}`).digest('hex');
  const calls=[];const fetcher=async(url,options)=>{calls.push({url,options});return url.startsWith('https://game9k-play.vercel.app/')?Response.json({previousStatus:'pr_open',status:'pr_merged',nonce,digest}):url.includes('/game9k_submissions?')?Response.json([{pr_url:pr}]):Response.json(null)};
  const response=await handle(req({id,status:'pr_closed',url:'https://evil.invalid'}),env,fetcher);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'pr_merged'});
  assert.deepEqual(JSON.parse(calls[0].options.body),{id,protocol:2});
  assert.deepEqual(JSON.parse(calls[2].options.body),{p_submission_id:id,p_pull_url:pr,p_previous_status:'pr_open',p_new_status:'pr_merged'});
  assert.ok(calls.every(call=>call.options.redirect==='error'));assert.equal(calls[1].options.headers.authorization,'Bearer server-only');
  assert.equal((await handle(req({id},''),env,fetcher)).status,401);
  let callsCount=0;assert.equal((await handle(req({id}),env,async()=>{callsCount++;return Response.json({}, {status:503})})).status,503);assert.equal(callsCount,1);
  callsCount=0;assert.equal((await handle(req({id}),env,async()=>{callsCount++;return Response.json({status:'pr_merged',previousStatus:'pr_open',url:pr,nonce,digest})})).status,503);assert.equal(callsCount,1);
  callsCount=0;assert.equal((await handle(req({id}),env,async(url)=>{callsCount++;return url.startsWith('https://game9k-play.vercel.app/')?Response.json({status:'pr_merged',previousStatus:'pr_open',nonce,digest}):Response.json([{pr_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/456'}])})).status,503);assert.equal(callsCount,2);
});
test('server proof is bound to the exact canonical PR URL',()=>{const {makeReconcileProof}=require('../lib/reconcile-pr-proof'),{createHash}=require('node:crypto');const a=makeReconcileProof(pr),b=makeReconcileProof(pr);assert.notEqual(a.nonce,b.nonce);assert.equal(a.digest,createHash('sha256').update(`${a.nonce}:${pr}`).digest('hex'));assert.throws(()=>makeReconcileProof('https://evil.invalid'))});
test('PR sync is service-only, prevents races and cannot undo merge',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
    for(const f of fs.readdirSync('supabase/migrations').sort())await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));
    await db.query('insert into auth.users(id) values ($1)',[id]);
    const sub=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria,status,pr_url) values ($1,'Demo','Test','https://example.invalid/game','https://example.invalid/img','Description','puzzle','pr_open',$2) returning id`,[id,pr])).rows[0].id;
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.game9k_reconcile_submission($1,$2,$3,$4)',[sub,pr,'pr_open','pr_merged']));
    await db.exec('reset role; set role service_role');
    await db.query('select public.game9k_reconcile_submission($1,$2,$3,$4)',[sub,pr,'pr_open','pr_merged']);
    await assert.rejects(db.query('select public.game9k_reconcile_submission($1,$2,$3,$4)',[sub,pr,'pr_open','pr_closed']));
    await assert.rejects(db.query('select public.game9k_reconcile_submission($1,$2,$3,$4)',[sub,pr,'pr_merged','pr_closed']));
    await db.exec('reset role');
    assert.equal((await db.query('select status from public.game9k_submissions where id=$1',[sub])).rows[0].status,'pr_merged');
    assert.deepEqual((await db.query('select status from public.game9k_submission_history where submission_id=$1 order by id',[sub])).rows.map(x=>x.status),['pr_open','pr_merged']);
  }finally{await db.close()}
});
test('reconciliation button translations cover every language',()=>{
  assert.deepEqual(Object.keys(messages).sort(),Object.keys(languages).sort());
  for(const v of Object.values(messages))assert.ok(v.length===4 && v.every(s=>s.trim()));
  const route=fs.readFileSync('app/api/submission/reconcile/route.js','utf8');
  assert.match(route,/client\.auth\.getUser\(token\)/);assert.match(route,/resolveSubmissionPR\(client,submission,config,findSubmissionPR\)/);assert.match(route,/manageSubmissionPR\(verified,config,'sync'\)/);
});

test('reconciliation refresh warning is translated and success requires the refreshed item',()=>{
 const warning=require('../data/reconcile-refresh-translations.json');assert.deepEqual(Object.keys(warning).sort(),Object.keys(languages).sort());for(const value of Object.values(warning))assert.ok(typeof value==='string'&&value.trim());
 const ui=fs.readFileSync('app/components/studio-client.js','utf8');assert.match(ui,/hasMatchingSubmission\(refreshed,item.id,data.status\)/);assert.match(ui,/recordUnconfirmed\(prev,item.id,data.status,item.titolo\)/);
});
