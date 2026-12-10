'use strict';
// Fictional intercepted Supabase calls, not production data.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('stalled round creation retains draft and unknown outcome without automatic retries',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0,held,started,failRead=false;const sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_rounds'){if(req.method()==='POST'){writes++;held=route;started();return}reads++;if(failRead)return route.fulfill({status:400,headers,json:{message:'offline'}});return json([])}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form');await form.locator('input').nth(0).fill('Studio');await form.locator('input').nth(1).fill('Game');await form.locator('input').nth(2).fill('v1');await form.locator('textarea').fill('Draft');await page.clock.install();const save=form.getByRole('button',{name:'Lưu đợt'});await save.click();await sent;assert.equal(writes,1);assert.equal(await save.isDisabled(),true);
  await page.clock.fastForward(20001);await form.getByText('Không xác định được kết quả lưu đợt.',{exact:false}).waitFor();assert.equal(await save.isDisabled(),true);assert.equal(await form.locator('input').nth(1).inputValue(),'Game');assert.equal(await form.locator('textarea').inputValue(),'Draft');
  const unlock=form.getByRole('button',{name:'Tôi đã kiểm tra và chấp nhận nguy cơ gửi trùng; mở khóa biểu mẫu'});assert.equal(await unlock.isDisabled(),true);await form.evaluate(e=>e.requestSubmit());assert.equal(writes,1);
  await held.fulfill({status:201,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'null'}).catch(()=>{});failRead=true;await form.getByRole('button',{name:'Thử tải lại'}).click();await page.getByText('Không tải được các đợt gọi vốn:',{exact:false}).waitFor();assert.equal(await unlock.isDisabled(),true);assert.equal(await save.isDisabled(),true);
  failRead=false;await form.getByRole('button',{name:'Thử tải lại'}).click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Tôi đã kiểm tra và chấp nhận nguy cơ gửi trùng; mở khóa biểu mẫu'&&!b.disabled));assert.equal(await save.isDisabled(),true);assert.equal(writes,1);assert.ok(reads>=3);await unlock.click();assert.equal(await save.isEnabled(),true);assert.equal(await form.locator('textarea').inputValue(),'Draft');

 }finally{await context?.close();await browser.close()}
});
