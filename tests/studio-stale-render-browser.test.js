'use strict';
// Local browser, fictional identities and intercepted requests only.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const a='11111111-1111-4111-8111-111111111111',b='55555555-5555-4555-8555-555555555555';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:a,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('stale rendered game form cannot submit after batched account transitions',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,profileWrites=0,profileEnabled=false;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),url=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(url.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:a,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(url.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(url.pathname==='/rest/v1/game9k_studio_profiles')return json(profileEnabled&&url.searchParams.get('user_id')==='eq.'+a?[require('./helpers/fictional-studio-profile')(a,'Private studio')]:[]);
   if(url.pathname==='/rest/v1/rpc/game9k_save_studio_profile'){profileWrites++;return json('44444444-4444-4444-8444-444444444444')}
   if(url.pathname==='/rest/v1/game9k_submissions'&&req.method()==='POST'){writes++;return route.fulfill({status:201,headers,body:''})}
   if(url.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>{localStorage.setItem('playcombo-language','vi');window.__fakeChannels=[];window.BroadcastChannel=class{constructor(name){this.name=name;this.listeners=[];window.__fakeChannels.push(this)}addEventListener(type,listener){if(type==='message')this.listeners.push(listener)}removeEventListener(){}postMessage(){}close(){}emit(event,session){for(const listener of this.listeners)listener({data:{event,session}})}}});
  await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const profile=page.locator('form.studio-profile-form');await profile.locator('input').first().fill('Private profile');
  await page.evaluate(([a,b])=>{const channel=window.__fakeChannels.find(c=>c.name==='sb-project-auth-token');channel.emit('SIGNED_IN',{user:{id:b,email:'b@example.invalid'}});channel.emit('SIGNED_IN',{user:{id:a,email:'a@example.invalid'}});document.querySelector('form.studio-profile-form').requestSubmit()},[a,b]);
  await page.waitForFunction(()=>document.querySelector('form.studio-profile-form input')?.value==='');await page.waitForTimeout(200);assert.equal(profileWrites,0);
  profileEnabled=true;await page.locator('#studio-profile').getByRole('button',{name:'Làm mới danh sách'}).click();
  const form=page.locator('form.studio-form');await page.waitForFunction(()=>document.querySelector('form.studio-form [name=studio_name]')?.value==='Private studio');await form.locator('[name=titolo]').fill('Private game');await form.locator('[name=url]').fill('https://example.invalid/game');await form.locator('[name=img]').fill('https://example.invalid/image');await form.locator('[name=desc]').fill('Private draft');
  await page.evaluate(([a,b])=>{const channel=window.__fakeChannels.find(c=>c.name==='sb-project-auth-token');channel.emit('SIGNED_IN',{user:{id:b,email:'b@example.invalid'}});channel.emit('SIGNED_IN',{user:{id:a,email:'a@example.invalid'}});document.querySelector('form.studio-form').requestSubmit()},[a,b]);
  await page.waitForFunction(()=>document.querySelector('form.studio-form [name=titolo]')?.value==='');await page.waitForTimeout(200);assert.equal(writes,0);
  // Same-account token refresh synchronously invalidates the profile snapshot;
  // after a fresh profile read, an explicit retry can submit once.
  await page.waitForFunction(()=>document.querySelector('form.studio-form [name=studio_name]')?.value==='Private studio');await form.locator('[name=titolo]').fill('New game');await form.locator('[name=url]').fill('https://example.invalid/new');await form.locator('[name=img]').fill('https://example.invalid/new-image');await form.locator('[name=desc]').fill('New draft');
  await page.evaluate(a=>{const channel=window.__fakeChannels.find(c=>c.name==='sb-project-auth-token');channel.emit('TOKEN_REFRESHED',{user:{id:a,email:'a@example.invalid'}});document.querySelector('form.studio-form').requestSubmit()},a);await page.waitForTimeout(200);assert.equal(writes,0);await page.waitForFunction(()=>!document.querySelector('form.studio-form > button')?.disabled);const sent=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/game9k_submissions'&&r.request().method()==='POST');await form.getByRole('button',{name:'Gửi chờ duyệt'}).click();await sent;assert.equal(writes,1);
 }finally{await context?.close();await browser.close()}
});
