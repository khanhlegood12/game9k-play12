'use strict';
// Fictional traffic only, intercepted before it leaves the browser.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('voluntary interest self-check fences observed registrations without submitting',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0,mode='found';
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'},{id:'33333333-3333-4333-8333-333333333333',studio_name:'Studio',game_title:'Other',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_interest'&&req.method()==='POST'){writes++;return route.fulfill({status:201,headers,body:''})}
   if(u.pathname==='/rest/v1/game9k_funding_interest'){reads++;assert.equal(u.searchParams.get('select'),'id');assert.equal(u.searchParams.get('user_id'),'eq.'+uid);assert.equal(u.searchParams.get('round_id'),'eq.'+round);assert.equal(u.searchParams.get('limit'),'1');if(mode==='error')return route.fulfill({status:400,headers,json:{message:'offline'}});if(mode==='malformed')return json([{id:'not-a-uuid'}]);return json(mode==='found'?[{id:'44444444-4444-4444-8444-444444444444'}]:[])}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const card=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Game · v1'})}),form=card.locator('details.funding-interest');await form.locator('summary').click();await form.locator('input').fill('person@example.invalid');await form.locator('textarea').fill('Draft');const check=form.getByRole('button',{name:'Kiểm tra đăng ký của tôi'}),send=form.getByRole('button',{name:'Đăng ký quan tâm'});assert.equal(await send.isEnabled(),true);await check.click();await form.getByText('Có đăng ký cho tài khoản này và đợt này.',{exact:false}).waitFor();assert.equal(await send.isDisabled(),true);assert.equal(writes,0);assert.equal(await form.locator('textarea').inputValue(),'Draft');
  await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Tải lại các đợt Funding'&&!b.disabled));assert.equal(await send.isDisabled(),true);await form.getByText('Đã từng thấy đăng ký cho tài khoản và đợt này.',{exact:false}).waitFor();assert.equal(await form.locator('textarea').inputValue(),'Draft');
  await send.evaluate(button=>button.click());assert.equal(writes,0);const other=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Other · v1'})}).locator('details.funding-interest');await other.locator('summary').click();await other.locator('input').fill('other@example.invalid');assert.equal(await other.getByRole('button',{name:'Đăng ký quan tâm'}).isEnabled(),true);
  mode='error';await check.click();await form.getByText('Không kiểm tra được đăng ký.',{exact:false}).waitFor();assert.equal(await send.isDisabled(),true);await form.getByText('Đã từng thấy đăng ký cho tài khoản và đợt này.',{exact:false}).waitFor();
  mode='malformed';await check.click();await form.getByText('Không kiểm tra được đăng ký.',{exact:false}).waitFor();assert.equal(await send.isDisabled(),true);
  mode='absent';await check.click();await form.getByText('Không thấy đăng ký trong lần kiểm tra này.',{exact:false}).waitFor();assert.equal(await send.isEnabled(),true);assert.equal(writes,0);assert.equal(reads,4);
 }finally{await context?.close();await browser.close()}
});

test('late self-check for an old account cannot fence a new account',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held,started,reads=0,writes=0;const sent=new Promise(resolve=>started=resolve),other='55555555-5555-4555-8555-555555555555';
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_interest'&&req.method()==='POST'){writes++;return route.fulfill({status:201,headers,body:''})}
   if(u.pathname==='/rest/v1/game9k_funding_interest'){reads++;assert.equal(u.searchParams.get('user_id'),'eq.'+(reads===1?uid:other));if(reads===1){held=route;started();return}return json([])}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('details.funding-interest'),check=form.getByRole('button',{name:'Kiểm tra đăng ký của tôi'}),send=form.getByRole('button',{name:'Đăng ký quan tâm'});await form.locator('summary').click();await form.locator('input').fill('a@example.invalid');await check.click();await sent;
  await page.evaluate(id=>{const c=new BroadcastChannel('sb-project-auth-token');c.postMessage({event:'SIGNED_IN',session:{user:{id,email:'b@example.invalid'}}});c.close()},other);
  await page.getByText('b@example.invalid',{exact:true}).waitFor();await page.waitForFunction(()=>{const e=document.querySelector('details.funding-interest input');return e&&e.value===''});if(!(await form.evaluate(el=>el.open)))await form.locator('summary').click();await form.locator('input').fill('b@example.invalid');await form.locator('textarea').fill('B draft');await check.click();await form.getByText('Không thấy đăng ký trong lần kiểm tra này.',{exact:false}).waitFor();
  await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[{id:'44444444-4444-4444-8444-444444444444'}]}).catch(()=>{});assert.equal(await send.isEnabled(),true);assert.equal(await form.getByText('Có đăng ký cho tài khoản này và đợt này.',{exact:false}).count(),0);assert.equal(await form.locator('textarea').inputValue(),'B draft');assert.equal(reads,2);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});

test('a self-check cannot race a just-started interest write in the same event turn',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held,started,reads=0,writes=0;const sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_interest'&&req.method()==='POST'){writes++;held=route;started();return}
   if(u.pathname==='/rest/v1/game9k_funding_interest'){reads++;return json([])}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('details.funding-interest');await form.locator('summary').click();await form.locator('input').fill('a@example.invalid');
  await form.evaluate(el=>{const buttons=el.querySelectorAll('button');buttons[0].click();buttons[1].click()});await sent;
  // Let the intercepted transport dispatch without resolving the held write.
  await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,150)));assert.equal(writes,1);assert.equal(reads,0);
  await held.fulfill({status:400,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:{message:'unavailable'}});const warning=page.getByRole('status').filter({hasText:'Không xác định được kết quả đăng ký quan tâm.'});await warning.waitFor();assert.equal(await warning.getByRole('button',{name:'Tôi đã kiểm tra và chấp nhận nguy cơ gửi trùng; mở khóa biểu mẫu'}).isDisabled(),true);
 }finally{await context?.close();await browser.close()}
});
