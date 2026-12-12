'use strict';
// Local Next test with intercepted fictional Supabase calls; no real writes.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('stalled interest write times out locally without retry; late result cannot replace uncertainty',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,held,started,selfMode='error';const sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_interest' && req.method()==='POST'){writes++;held=route;started();return}
   if(u.pathname==='/rest/v1/game9k_funding_interest'){if(selfMode==='error')return route.fulfill({status:400,headers,json:{message:'offline'}});if(selfMode==='malformed')return json([{}]);if(selfMode==='invalid-id')return json([{id:'not-a-uuid'}]);return json(selfMode==='found'?[{id:'44444444-4444-4444-8444-444444444444'}]:[])}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const card=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Game · v1'})}),interest=card.locator('details.funding-interest');await interest.locator('summary').click();await interest.locator('input').fill('person@example.invalid');await interest.locator('textarea').fill('Draft');await page.clock.install();await interest.getByRole('button',{name:'Đăng ký quan tâm'}).click();await sent;assert.equal(writes,1);assert.equal(await interest.getByRole('button',{name:'Đăng ký quan tâm'}).isDisabled(),true);
  await page.clock.fastForward(20001);const warning=page.getByRole('status').filter({hasText:'Không xác định được kết quả đăng ký quan tâm.'});await warning.waitFor();const send=interest.getByRole('button',{name:'Đăng ký quan tâm'}),check=warning.getByRole('button',{name:'Kiểm tra đăng ký của tôi'}),unlock=warning.getByRole('button',{name:'Tôi đã kiểm tra và chấp nhận nguy cơ gửi trùng; mở khóa biểu mẫu'});assert.equal(await send.isDisabled(),true);assert.equal(await unlock.isDisabled(),true);assert.equal(await interest.locator('textarea').inputValue(),'Draft');await held.fulfill({status:201,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'null'}).catch(()=>{});
  await check.click();await warning.getByText('Không kiểm tra được đăng ký.',{exact:false}).waitFor();assert.equal(await unlock.isDisabled(),true);selfMode='malformed';await check.click();await warning.getByText('Không kiểm tra được đăng ký.',{exact:false}).waitFor();assert.equal(await unlock.isDisabled(),true);
  selfMode='invalid-id';await check.click();await warning.getByText('Không kiểm tra được đăng ký.',{exact:false}).waitFor();assert.equal(await unlock.isDisabled(),true);
  selfMode='found';await check.click();await warning.getByText('Có đăng ký cho tài khoản này và đợt này.',{exact:false}).waitFor();assert.equal(await unlock.isDisabled(),true);assert.equal(await send.isDisabled(),true);
  selfMode='absent';await check.click();await warning.getByText('Chưa thấy đăng ký lúc này.',{exact:false}).waitFor();assert.equal(await unlock.isEnabled(),true);assert.equal(await send.isDisabled(),true);assert.equal(writes,1);await unlock.click();assert.equal(await send.isEnabled(),true);assert.equal(await interest.locator('textarea').inputValue(),'Draft');

 }finally{await context?.close();await browser.close()}
});
