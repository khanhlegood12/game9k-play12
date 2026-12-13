'use strict';
// Intercepted fictional traffic only.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
for(const kind of ['game','round','interest'])test(`unexpected ${kind} insert response retains draft and remains uncertain`,{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(kind!=='game');
   if(req.method()==='POST'&&['/rest/v1/game9k_submissions','/rest/v1/game9k_funding_rounds','/rest/v1/game9k_funding_interest'].includes(u.pathname)){writes++;return route.fulfill({status:201,headers,json:{unexpected:true}})}
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id,studio_name:'Studio A',game_title:'Game A',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return json([require('./helpers/fictional-studio-profile')(uid)]);
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+(kind==='game'?'/studio/':'/funding/'));await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  let action,warning,refresh;
  if(kind==='game'){
   const form=page.locator('form.studio-form'),inputs=form.locator('input');await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');await inputs.nth(1).fill('Draft game');await inputs.nth(2).fill('https://example.invalid/game');await inputs.nth(3).fill('https://example.invalid/img');await form.locator('textarea').fill('Draft');action=form.getByRole('button',{name:'Gửi chờ duyệt'});await action.click();warning=form.getByRole('status').filter({hasText:'Không xác định được kết quả gửi.'});refresh=warning.getByRole('button',{name:'Thử tải lại'});await warning.waitFor();assert.equal(await inputs.nth(1).inputValue(),'Draft game');
  }else if(kind==='round'){
   const form=page.locator('form.studio-form');await form.locator('input').nth(0).fill('Studio');await form.locator('input').nth(1).fill('Draft game');await form.locator('input').nth(2).fill('v1');await form.locator('textarea').fill('Draft');action=form.getByRole('button',{name:'Lưu đợt'});await action.click();warning=form.getByRole('status').filter({hasText:'Không xác định được kết quả lưu đợt.'});refresh=warning.getByRole('button',{name:'Thử tải lại'});await warning.waitFor();assert.equal(await form.locator('input').nth(1).inputValue(),'Draft game');
  }else{
   const interest=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Game A · v1'})}).locator('details.funding-interest');await interest.locator('summary').click();await interest.locator('input').fill('person@example.invalid');await interest.locator('textarea').fill('Draft');action=interest.getByRole('button',{name:'Đăng ký quan tâm'});await action.click();warning=page.getByRole('status').filter({hasText:'Không xác định được kết quả đăng ký quan tâm.'});refresh=warning.getByRole('button',{name:'Thử tải lại'});await warning.waitFor();assert.equal(await interest.locator('input').inputValue(),'person@example.invalid');assert.equal(await interest.locator('textarea').inputValue(),'Draft');
  }
  assert.equal(writes,1);assert.equal(await action.isDisabled(),true);await refresh.click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Thử tải lại'&&!b.disabled));assert.equal(writes,1);assert.equal(await warning.isVisible(),true);assert.equal(await action.isDisabled(),true);
 }finally{await context?.close();await browser.close()}
});
