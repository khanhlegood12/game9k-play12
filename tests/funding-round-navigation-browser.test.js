'use strict';
// Tests only fictional intercepted network and browser events.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('funding draft and uncertain write warn on unload, sign-out and shared navigation',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,logouts=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/auth/v1/logout'){logouts++;return route.fulfill({status:204,headers})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_rounds'&&req.method()==='POST'){writes++;return route.fulfill({status:400,headers,json:{message:'unknown'}})}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form'),inputs=form.locator('input'),description=form.locator('textarea');await inputs.nth(0).fill(' ');
  await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  for(const [lang,text] of Object.entries(require('../data/funding-round-navigation.json'))){await page.locator('header select').selectOption(lang);let message;page.once('dialog',d=>{message=d.message();return d.dismiss()});await page.locator('header a').first().click();assert.equal(message,text,lang);assert.equal(new URL(page.url()).pathname,'/funding/')}
  await page.locator('header select').selectOption('vi');let signout;page.once('dialog',d=>{signout=d.message();return d.dismiss()});await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();assert.equal(signout,require('../data/funding-round-signout.json').vi);assert.equal(logouts,0);assert.equal(await inputs.nth(0).inputValue(),' ');
  await inputs.nth(0).fill('Studio');await inputs.nth(1).fill('Game');await inputs.nth(2).fill('v1');await description.fill('Draft');await form.getByRole('button',{name:'Lưu đợt'}).click();await form.getByText('Không xác định được kết quả lưu đợt.',{exact:false}).waitFor();
  for(let i=0;i<3;i++)await inputs.nth(i).fill('');await description.fill('');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});assert.equal(writes,1);
  page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();assert.equal(logouts,0);assert.equal(writes,1);
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();assert.equal(logouts,1);assert.equal(writes,1);await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented});
 }finally{await context?.close();await browser.close()}
});
