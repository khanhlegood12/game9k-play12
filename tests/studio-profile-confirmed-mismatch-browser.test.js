'use strict';
// All network requests are intercepted; identities and profile data are fictional.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',rev='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('confirmed save with a discrepant read retains draft and requires comparison',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0;
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
 await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
  if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
  if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
  if(u.pathname==='/rest/v1/game9k_studio_profiles'){reads++;return json({id,user_id:uid,name:'Studio A',description:reads===1?'Original':'Server differs',website:null,status:'draft',revision:reads===1?rev:'44444444-4444-4444-8444-444444444444',reason:null,updated_at:'2026-01-01T00:00:00Z'})}
  if(u.pathname==='/rest/v1/rpc/game9k_save_studio_profile'){writes++;return json(id)}
  if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
 });
 const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>{localStorage.setItem('playcombo-language','vi');window.__fakeChannels=[];window.BroadcastChannel=class{constructor(name){this.name=name;this.listeners=[];window.__fakeChannels.push(this)}addEventListener(type,listener){if(type==='message')this.listeners.push(listener)}removeEventListener(){}postMessage(){}close(){}emit(event,session){for(const listener of this.listeners)listener({data:{event,session}})}}});await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 const form=page.locator('form.studio-profile-form'),description=form.getByLabel('Mô tả studio');await description.fill('Submitted description');await form.getByRole('button',{name:'Lưu thay đổi'}).click();
 await page.getByText(require('../data/studio-profile-confirmed-mismatch.json').vi).waitFor();assert.equal(await description.inputValue(),'Submitted description');await page.getByText('Server differs',{exact:true}).waitFor();assert.equal(writes,1);assert.equal(await form.getByRole('button',{name:'Lưu thay đổi'}).isDisabled(),true);
 await form.evaluate(e=>e.requestSubmit());assert.equal(writes,1);
 const unlockText=require('../data/admin-rejection-unlock-translations.json').vi,unlock=page.getByRole('button',{name:unlockText,exact:true});
 // A same-account refresh invalidates the acknowledgement synchronously even
 // if the old enabled button is clicked before the next React render.
 await page.evaluate(([uid,text])=>{window.__fakeChannels.find(c=>c.name==='sb-project-auth-token').emit('TOKEN_REFRESHED',{user:{id:uid,email:'a@example.invalid'}});[...document.querySelectorAll('button')].find(b=>b.textContent===text).click()},[uid,unlockText]);
 await page.waitForFunction(text=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent===text);return b&&b.disabled},unlockText);assert.equal(await description.inputValue(),'Submitted description');assert.equal(writes,1);
 await page.locator('#studio-profile').getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await page.waitForFunction(text=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent===text);return b&&!b.disabled},unlockText);await unlock.click();assert.equal(await description.inputValue(),'Submitted description');assert.equal(await form.getByRole('button',{name:'Lưu thay đổi'}).isEnabled(),true);assert.equal(writes,1);
 }finally{await context?.close();await browser.close()}
});
