'use strict';
// Loopback-only fictional HTTP bridge to isolated PGlite. Not PostgREST or
// Supabase Auth: bearer tokens are fixed test strings and no JWTs are verified.
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite'),{createClient}=require('@supabase/supabase-js');
const {createNotificationRpcFetcher}=require('../lib/account-notification-rpc');
const {createNotificationInbox}=require('../lib/account-notification-inbox');
const {createNotificationMarkRead}=require('../lib/account-notification-mark-read');
const {createNotificationMarkController}=require('../lib/account-notification-mark-controller');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
test('actual loopback HTTP and SDK: private draft rows and a delayed write across account switch',{timeout:30000},async()=>{
 const db=new PGlite();let server,releaseWrite,notifyWrite,notifyCommit;
 const writeStarted=new Promise(resolve=>{notifyWrite=resolve}),writeCommitted=new Promise(resolve=>{notifyCommit=resolve});
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
  await db.exec(fs.readFileSync('supabase/drafts/account_notifications.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[a,b]);
  await db.query('insert into public.game9k_notifications(id,event_id,recipient_id,title,created_at) values($1,$1,$2,$3,$4),($5,$5,$6,$7,$4)',[id,a,'First fictional notice','2026-01-01T00:00:00.123456Z',other,b,'Second fictional notice']);
  await db.exec('set role authenticated');let currentToken='fictional-a',calls=0;
  server=http.createServer(async(req,res)=>{
   try{
    assert.equal(req.method,'POST');assert.equal(req.headers['content-type'],'application/json');
    const owner=req.headers.authorization==='Bearer fictional-a'?a:req.headers.authorization==='Bearer fictional-b'?b:null;
    if(!owner){res.writeHead(401,{'content-type':'application/json'});res.end('{}');return}
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4096)throw Error('request too large')}
    const body=JSON.parse(raw);calls++;const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(path==='/rest/v1/rpc/game9k_mark_notification_read'){
     // Hold the old authenticated request after dispatch. Simulate server work
     // which may complete despite the browser aborting its response.
     notifyWrite();await new Promise(resolve=>{releaseWrite=resolve});
     await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);const result=(await db.query('select public.game9k_mark_notification_read($1,$2) result',[body.p_id,body.p_expected_user_id])).rows[0].result;notifyCommit();res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(result));return;
    }
    assert.equal(path,'/rest/v1/rpc/game9k_list_notifications');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
    const rows=(await db.query(`select id,title,body,to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') created_at,case when read_at is null then null else to_char(read_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end read_at from public.game9k_list_notifications($1,$2,$3,$4,$5)`,[body.p_expected_user_id,body.p_unread_only,body.p_before_created_at,body.p_before_id,body.p_limit])).rows;
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(rows));
   }catch{if(!res.headersSent)res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({message:'fictional bridge error'}))}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});const port=server.address().port;
  const client=createClient(`http://127.0.0.1:${port}`,'fictional-key',{accessToken:async()=>currentToken});
  const states=[],actions=[],inbox=createNotificationInbox({fetchPage:createNotificationRpcFetcher(client),onState:s=>states.push(s)});
  const mark=createNotificationMarkController({markRead:createNotificationMarkRead(client),onState:s=>actions.push(s)});
  try{
   inbox.setSession(a);await inbox.load();assert.deepEqual(states.at(-1).rows.map(row=>row.id),[id]);assert.equal(states.at(-1).rows[0].created_at,'2026-01-01T00:00:00.123456Z');
   mark.setSession(a);const pending=mark.mark(id);await writeStarted;currentToken='fictional-b';mark.setSession(b);inbox.setSession(b);await pending;await inbox.load();assert.deepEqual(states.at(-1).rows.map(row=>row.id),[other]);
   releaseWrite();await writeCommitted;assert.deepEqual(actions.at(-1),{status:'idle',userId:null,id:null});assert.deepEqual(states.at(-1).rows.map(row=>row.id),[other]);assert.equal(calls,3);
   await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);assert.ok((await db.query('select read_at from public.game9k_notifications where id=$1',[id])).rows[0].read_at);
  }finally{releaseWrite?.();mark.dispose();inbox.dispose()}
 }finally{releaseWrite?.();if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}await db.close()}
});
