const {baseTreeSha,headTreeSha,tree:fictionalTree}=require('./helpers/fictional-studio-merge-trees');
// Isolated lifecycle: real PostgreSQL/RLS and production code, with simulated
// GitHub and production hosting. This never sends data to external services.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {generateKeyPairSync} = require('node:crypto');
const fs = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');
const {createSubmissionPR, manageSubmissionPR, compareCommits} = require('../lib/github-app-pr');
const {verifyPublication} = require('../lib/publication-verification');
const {extractGames} = require('../scripts/catalog-maintenance');

const owner='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const admin='33333333-3333-4333-8333-333333333333';
const original='<script>const listaGiochi = [{"id":"old","titolo":"Old","url":"https://example.invalid/old","img":"https://example.invalid/old.png","desc":"Old","categoria":"puzzle"}];</script>';
const answer=(body,status=200)=>{if(body?.encoding==='base64'&&typeof body.content==='string'&&!Object.hasOwn(body,'size')){const bytes=Buffer.from(body.content,'base64');body={...body,size:bytes.length,sha:require('node:crypto').createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')}}return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})};

test('isolated studio submission, real SQL review history, simulated PR and production verification', async()=>{
  const db=new PGlite(); const savedFetch=global.fetch;
  const keys=generateKeyPairSync('rsa',{modulusLength:2048});
  const config={appId:'123',installationId:'456',key:keys.privateKey.export({type:'pkcs8',format:'pem'})};
  let branch=false, pr=null, files={}, comments=[], merged=false, promoted=false;
  const head='a'.repeat(40), merge='b'.repeat(40), deployed='c'.repeat(40), mainSha='d'.repeat(40);
  const prUrl='https://github.com/khanhlegood2/giochi-playcombo/pull/999';
  const user=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated,anon;`);
    for(const migration of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync(`supabase/migrations/${migration}`,'utf8'));
    await db.query('insert into auth.users(id) values ($1),($2),($3)',[owner,other,admin]);await db.query("insert into public.game9k_studio_profiles(user_id,name) values($1,$2)",[owner,'Test Studio']);
    await db.query('insert into public.game9k_admins(user_id) values ($1)',[admin]);
    await db.exec('set role authenticated'); await user(owner);
    // id defaults to a database-generated UUID: the Studio cannot choose it.
    const sub=(await db.query(`insert into public.game9k_submissions(studio_user_id,studio_name,titolo,url,img,"desc",categoria) values ($1,'Test Studio','Mock game','https://example.invalid/game','https://example.invalid/img','Mock description','puzzle') returning id,studio_user_id,studio_name,titolo,url,img,"desc",categoria,status`,[owner])).rows[0];
    const actualId=sub.id;
    await assert.rejects(db.query('select public.game9k_claim_submission_pr($1)',[actualId]));
    await user(other);
    assert.equal((await db.query('select * from public.game9k_submission_history')).rows.length,0);
    await assert.rejects(db.query("insert into public.game9k_submission_history(submission_id,event_type,status) values ($1,'status','pr_merged')",[actualId]));
    await user(admin);
    await db.query('select public.game9k_claim_submission_pr($1)',[actualId]);
    global.fetch=async (url,options={})=>{
      const u=new URL(url),path=u.pathname,method=options.method||'GET';
      // The simulator is an explicit allowlist: there are no outbound requests.
      if(u.origin==='https://game9k-play.vercel.app') return answer({deployment:{id:'dpl_fictional123',environment:promoted?'production':'preview',branch:'main',sha:deployed},game:extractGames(files['index.html']).find(g=>g.id===`studio-${actualId}`) || null});
      assert.equal(u.origin,'https://api.github.com');
      if(path==='/app/installations/456/access_tokens') return answer({token:'fake-token'});
      if(path.endsWith(`/git/ref/heads/studio/submission-${actualId}`)) return branch?answer({object:{sha:head}}):answer({},404);
      if(path.endsWith('/git/ref/heads/main')) return answer({object:{sha:mainSha}});
      if(path.endsWith('/git/commits/'+mainSha)) return answer({sha:mainSha,tree:{sha:baseTreeSha}});
      if(path.endsWith('/git/commits/'+head)) return answer({sha:head,parents:[{sha:mainSha}],tree:{sha:headTreeSha}});
      if(path.endsWith('/git/trees/'+baseTreeSha))return answer(fictionalTree(baseTreeSha,original,'{}'));
      if(path.endsWith('/git/trees/'+headTreeSha))return answer(fictionalTree(headTreeSha,files['index.html'],files['data/descriptions-vi.json']));
      if(path.endsWith(`/compare/${mainSha}...${mainSha}`)) return answer({status:'identical'});
      if(path.endsWith(`/compare/${mainSha}...${head}`)) return answer({status:'ahead',total_commits:1,files:[{filename:'index.html',status:'modified'},{filename:'data/descriptions-vi.json',status:'modified'}]});
      if(path.endsWith('/contents/data/categories.json')) return answer({encoding:'base64',content:Buffer.from(JSON.stringify(require('../data/categories.json'))).toString('base64')});
      if(path.endsWith('/contents/data/translations.json')) return answer({encoding:'base64',content:Buffer.from(JSON.stringify(require('../data/translations.json'))).toString('base64')});
      if(path.endsWith('/contents/index.html')) return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref')===mainSha?original:files['index.html']).toString('base64')});
      if(path.endsWith('/contents/data/descriptions-vi.json')) return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref')===mainSha?'{}':files['data/descriptions-vi.json']).toString('base64')});
      if(path.endsWith('/git/trees')&&method==='POST'){for(const f of JSON.parse(options.body).tree)files[f.path]=f.content;return answer({sha:'tree'});}
      if(path.endsWith('/git/commits')&&method==='POST') return answer({sha:head});
      if(path.endsWith('/git/refs')&&method==='POST'){branch=true;return answer({},201);}
      if(path.endsWith('/pulls')&&method==='GET') return answer(pr?[pr]:[]);
      if(path.endsWith('/pulls')&&method==='POST'){const body=JSON.parse(options.body).body;assert.ok(body.includes('Mock description'));assert.ok(body.includes(admin));pr={html_url:prUrl,state:'open',body,head:{sha:head,ref:`studio/submission-${actualId}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}};return answer(pr,201);}
      if(path.endsWith('/pulls/999/merge')&&method==='PUT'){assert.equal(JSON.parse(options.body).sha,head);merged=true;return answer({merged:true});}
      if(path.endsWith('/pulls/999')&&method==='GET') return answer({html_url:prUrl,state:merged?'closed':'open',merged_at:merged?'2026-12-06T00:00:00Z':null,merge_commit_sha:merged?merge:null,head:{sha:head,ref:`studio/submission-${actualId}`,repo:{full_name:'khanhlegood2/giochi-playcombo'}},base:{ref:'main',repo:{full_name:'khanhlegood2/giochi-playcombo'}}});
      if(path.endsWith('/issues/999/comments')&&method==='GET') return answer(comments);
      if(path.endsWith('/issues/999/comments')&&method==='POST'){comments.push({user:{login:'game9k-pr[bot]'},body:JSON.parse(options.body).body});return answer({},201);}
      if(path.endsWith(`/compare/${merge}...${deployed}`)) return answer({status:'ahead'});
      throw new Error(`Unexpected simulated request ${method} ${path}`);
    };
    assert.equal(await createSubmissionPR(sub,config,admin),prUrl);
    assert.equal(JSON.parse(files['data/descriptions-vi.json'])[sub.url].vi,sub.desc);
    await db.query('select public.game9k_finish_submission_pr($1,$2)',[actualId,prUrl]);
    const current={...sub,pr_url:prUrl,status:'pr_open'};
    const inspected=await manageSubmissionPR(current,config,'sync');
    assert.equal(inspected.status,'pr_open');
    const decision=await manageSubmissionPR(current,config,'merge',inspected.sha,admin,'Reviewed');
    assert.equal(decision.status,'pr_merged');assert.match(comments[0].body,/Reviewed/);
    await db.query('select public.game9k_sync_submission_pr_with_note($1,$2,$3,$4,$5)',[actualId,prUrl,decision.status,null,'Reviewed']);
    await user(owner);
    const record={...(await db.query('select id,status,titolo,url,img,"desc",categoria from public.game9k_submissions where id=$1',[actualId])).rows[0],pr_url:prUrl};
    const events=(await db.query('select event_type,status,note from public.game9k_submission_history order by id')).rows;
    assert.deepEqual(events.map(x=>`${x.event_type}:${x.status}`),['status:pending','status:pr_creating','status:pr_open','status:pr_merged','approval_note:pr_merged']);
    assert.equal(events.at(-1).note,'Reviewed');
    const check=()=>verifyPublication(record,s=>manageSubmissionPR(s,config,'sync'),(a,b)=>compareCommits(config,a,b));
    assert.equal((await check()).verified,false); // Preview is not publication.
    promoted=true;
    assert.equal((await check()).verified,true);
    files['index.html']=original;
    assert.equal((await check()).verified,false); // Removed or rolled-back game.
  } finally {global.fetch=savedFetch;await db.close();}
});
