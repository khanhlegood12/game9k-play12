'use strict';
// All network traffic is intercepted and fictional.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('interest draft warning follows the captured submitted values and uncertain writes',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held,writes=0,logouts=0,started;let sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/auth/v1/logout'){logouts++;return route.fulfill({status:204,headers})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_interest'&&req.method()==='POST'){writes++;held=route;started(req.postDataJSON());return}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const card=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Game · v1'})}),form=card.locator('details.funding-interest'),email=form.locator('input'),message=form.locator('textarea'),send=form.getByRole('button',{name:'Đăng ký quan tâm'});await form.locator('summary').click();await email.fill('person@example.invalid');await message.fill('Original');
  const checkUnload=async(expected)=>page.waitForFunction(expected=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented===expected},expected);
  await checkUnload(true);
  for(const [lang,text] of Object.entries(require('../data/funding-interest-navigation.json'))){await page.locator('header select').selectOption(lang);let question;page.once('dialog',d=>{question=d.message();return d.dismiss()});await page.locator('header a').first().click();assert.equal(question,text,lang)}
  await page.locator('header select').selectOption('vi');let question;page.once('dialog',d=>{question=d.message();return d.dismiss()});await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();assert.equal(question,require('../data/funding-interest-signout.json').vi);assert.equal(logouts,0);
  await send.click();const body=await sent;assert.equal(body.message,'Original');await form.getByRole('status').filter({hasText:'Đang gửi đăng ký quan tâm…'}).waitFor();await message.fill('Edited while pending');await held.fulfill({status:201,body:''});await page.waitForFunction(()=>{const b=document.querySelector('details.funding-interest button');return b&&!b.disabled});assert.equal(await form.getByText('Đã ghi nhận sự quan tâm; đây không phải giao dịch đầu tư.',{exact:false}).count(),0);assert.equal(await message.inputValue(),'Edited while pending');await checkUnload(true);assert.equal(writes,1);
  await message.fill('Original');await checkUnload(false);assert.equal(await form.getByText('Đã ghi nhận sự quan tâm; đây không phải giao dịch đầu tư.',{exact:false}).count(),0);await message.fill('New');await checkUnload(true);
  sent=new Promise(resolve=>started=resolve);await send.click();await sent;await held.fulfill({status:400,contentType:'application/json',body:'{"message":"unknown"}'});await page.getByText('Không xác định được kết quả đăng ký quan tâm.',{exact:false}).waitFor();await email.fill('');await message.fill('');await checkUnload(true);assert.equal(writes,2);page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();assert.equal(logouts,1);await checkUnload(false);
 }finally{await context?.close();await browser.close()}
});
