'use strict';
// All network activity is intercepted and fictional.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
for(const kind of ['success','unknown'])test(`pending round creation locks draft until ${kind} response`,{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,held,started;const sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_rounds'&&req.method()==='POST'){writes++;held=route;started();return}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form'),inputs=form.locator('input'),description=form.locator('textarea'),status=form.locator('select'),save=form.getByRole('button',{name:'Lưu đợt'});
  await inputs.nth(0).fill('Studio');await inputs.nth(1).fill('Game');await inputs.nth(2).fill('v1');await description.fill('Original draft');await status.selectOption('open');await save.click();await sent;
  for(let i=0;i<3;i++)assert.equal(await inputs.nth(i).isDisabled(),true);assert.equal(await description.isDisabled(),true);assert.equal(await status.isDisabled(),true);assert.equal(await save.isDisabled(),true);await form.getByRole('status').filter({hasText:'Đang gửi yêu cầu tạo đợt gọi vốn…'}).waitFor();if(kind==='success'){for(const [lang,text] of Object.entries(require('../data/funding-round-pending.json'))){await page.locator('header select').selectOption(lang);await form.getByRole('status').filter({hasText:text}).waitFor();assert.equal(await description.isDisabled(),true)}await page.locator('header select').selectOption('vi')}assert.equal(writes,1);
  await held.fulfill(kind==='success'?{status:201,body:''}:{status:400,contentType:'application/json',body:'{"message":"uncertain"}'});
  if(kind==='success'){await form.getByText('Đã lưu đợt gọi vốn.',{exact:false}).waitFor();assert.equal(await inputs.nth(1).inputValue(),'');assert.equal(await description.inputValue(),'')}
  else{await form.getByText('Không xác định được kết quả lưu đợt.',{exact:false}).waitFor();assert.equal(await inputs.nth(1).inputValue(),'Game');assert.equal(await description.inputValue(),'Original draft');assert.equal(await status.inputValue(),'open');assert.equal(await save.isDisabled(),true)}
  await page.waitForFunction(()=>{const form=document.querySelector('form.studio-form');return form && !form.querySelector('fieldset')?.disabled});assert.equal(await inputs.nth(1).isEnabled(),true);assert.equal(await description.isEnabled(),true);assert.equal(await status.isEnabled(),true);await description.fill('Next edit');assert.equal(await description.inputValue(),'Next edit');assert.equal(writes,1);
 }finally{await context?.close();await browser.close()}
});
