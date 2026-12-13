'use strict';
// All non-local requests are intercepted; the Supabase origin is fictional.
const {test}=require('node:test'),assert=require('node:assert/strict'),copy=require('../data/family-staging-invitation.json');
const endpoint=process.env.FAMILY_STAGING_TEST_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',epoch='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',nick='55555555-5555-4555-8555-555555555555',link='66666666-6666-4666-8666-666666666666',code='a'.repeat(64);
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'fictional'].join('.');
test('staging invitation requires preview and explicit confirmation; no network escapes mock',{skip:!endpoint||!executable,timeout:60000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});const calls=[],blocked=[];let loseAcceptance=false;
  await context.route('**/*',route=>{const r=route.request(),u=new URL(r.url());if(u.origin===origin.origin)return route.continue();if(u.origin!=='https://abcdefghijklmnopqrst.supabase.co'){blocked.push(u.origin);return route.abort()}
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};if(r.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(u.pathname==='/auth/v1/user')return route.fulfill({status:200,headers,json:{id:uid,email:'test@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   const name=u.pathname.split('/').pop();calls.push(name);
   if(name==='game9k_progress_profiles')return route.fulfill({status:200,headers,json:{user_id:uid,progress_epoch:epoch,invitation_version:version}});
   if(name==='game9k_preview_family_invite')return route.fulfill({status:200,headers,json:[{creator_role:'parent',creator_nickname:'Sample',creator_nickname_version:nick,expires_at:'2030-01-01T00:00:00Z'}]});
   if(name==='game9k_accept_family_invite')return loseAcceptance?route.abort('failed'):route.fulfill({status:200,headers,json:link});
   if(name==='game9k_fence_family_invites')return route.fulfill({status:200,headers,json:0});
   blocked.push(u.pathname);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'fictional',user:{id:uid,email:'test@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};
  await page.addInitScript(s=>{localStorage.setItem('playcombo-language','vi');localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token',JSON.stringify(s))},session);
  await page.goto(origin.origin+'/family-invite-staging/');const t=copy.vi;await page.getByRole('heading',{name:t.title}).waitFor();await page.getByText(uid.slice(-8)).waitFor();
  await page.getByLabel(t.input).fill(code);await page.getByRole('button',{name:t.preview}).click();await page.getByText('Sample',{exact:true}).waitFor();assert.equal(await page.getByLabel(t.input).inputValue(),'');
  const accept=page.getByRole('button',{name:t.accept});assert.equal(await accept.isDisabled(),true);assert.equal(calls.filter(x=>x==='game9k_accept_family_invite').length,0);await page.getByLabel(t.agree).check();await accept.click();await page.getByText(t.accepted,{exact:true}).waitFor();assert.equal(calls.filter(x=>x==='game9k_accept_family_invite').length,1);
  // Simulate a lost response, then a full reload. Recovery remains available,
  // but no local marker survives; it must be explicitly requested by the user.
  loseAcceptance=true;await page.getByLabel(t.input).fill(code);await page.getByRole('button',{name:t.preview}).click();await page.getByText('Sample',{exact:true}).waitFor();await page.getByLabel(t.agree).check();await page.getByRole('button',{name:t.accept}).click();await page.getByText(t.unknown,{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:t.preview}).isDisabled(),true);assert.equal(calls.filter(x=>x==='game9k_accept_family_invite').length,2);
  await page.reload();await page.getByText(uid.slice(-8)).waitFor();await page.getByText(t.recoverMore,{exact:true}).waitFor();const recover=page.getByRole('button',{name:t.recover});assert.equal(await recover.isDisabled(),true);assert.equal(calls.filter(x=>x==='game9k_fence_family_invites').length,0);await page.getByLabel(t.recoverAgree).check();await recover.click();await page.getByText(t.fenced,{exact:true}).waitFor();assert.equal(calls.filter(x=>x==='game9k_fence_family_invites').length,1);assert.equal(calls.filter(x=>x==='game9k_accept_family_invite').length,2);assert.deepEqual(blocked,[]);
 }finally{await context?.close();await browser.close()}
});
