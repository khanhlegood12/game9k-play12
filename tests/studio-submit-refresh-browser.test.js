'use strict';
// Optional local browser test. Supabase requests are intercepted and fictional.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('rapid duplicate submits send once; successful submission remains acknowledged after refresh error',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let writes=0,reads=0;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(u.pathname==='/rest/v1/game9k_submissions'){
    if(req.method()==='POST'){writes++;return route.fulfill({status:201,headers,body:''})}
    if(++reads===2)return route.fulfill({status:500,headers,json:{message:'fictional read failure'}});
    return route.fulfill({status:200,headers,json:reads===1?[]:[{id:'a-item',studio_name:'Studio A',titolo:'Fresh game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'Test',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]});
   }
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return route.fulfill({status:200,headers,json:[require('./helpers/fictional-studio-profile')(uid)]});
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});
   return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');
  const form=page.locator('form.studio-form');const inputs=form.locator('input');await inputs.nth(1).fill('Fresh game');await inputs.nth(2).fill('https://example.invalid/game');await inputs.nth(3).fill('https://example.invalid/img');await form.locator('textarea').fill('Test');await form.evaluate(element=>{element.requestSubmit();element.requestSubmit()});
  await page.getByText('Đã gửi hồ sơ chờ admin duyệt.').waitFor();await page.getByText('Không tải được hồ sơ:',{exact:false}).waitFor();assert.equal(writes,1);assert.equal(await inputs.nth(1).inputValue(),'');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented});
  await page.getByRole('button',{name:'Thử tải lại'}).click();await page.getByRole('heading',{name:'Fresh game'}).waitFor();assert.equal(await page.getByText('Đã gửi hồ sơ chờ admin duyệt.').count(),1);assert.equal(await page.getByText('Không tải được hồ sơ:',{exact:false}).count(),0);assert.equal(writes,1);assert.equal(reads,3);
 }finally{await context?.close();await browser.close()}
});

test('unknown insert outcome preserves draft and read-only refresh does not resend',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let writes=0,reads=0;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(u.pathname==='/rest/v1/game9k_submissions'){
    if(req.method()==='POST'){writes++;return route.fulfill({status:503,headers,json:{message:'fictional lost response'}})}
    ++reads;
    return route.fulfill({status:200,headers,json:reads===1?[]:[{id:'a-item',studio_name:'Studio A',titolo:'Fresh game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'Test',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]});
   }
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return route.fulfill({status:200,headers,json:[require('./helpers/fictional-studio-profile')(uid)]});
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});
   return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');
  const form=page.locator('form.studio-form');const inputs=form.locator('input');await inputs.nth(1).fill('Fresh game');await inputs.nth(2).fill('https://example.invalid/game');await inputs.nth(3).fill('https://example.invalid/img');await form.locator('textarea').fill('Test');await form.getByRole('button',{name:'Gửi chờ duyệt'}).click();
  await page.getByText('Không xác định được kết quả gửi.',{exact:false}).waitFor();assert.equal(await form.getByRole('button',{name:'Gửi chờ duyệt'}).isDisabled(),true);assert.equal(await form.getByRole('button',{name:/Tôi đã kiểm tra/}).isDisabled(),true);await form.evaluate(element=>element.requestSubmit());assert.equal(writes,1);assert.equal(await inputs.nth(1).inputValue(),'Fresh game');assert.equal(await page.getByText('Đã gửi hồ sơ chờ admin duyệt.').count(),0);
  // Even if the user clears every field, an unresolved write is still at risk.
  for(let i=1;i<4;i++)await inputs.nth(i).fill('');await form.locator('textarea').fill('');await page.waitForFunction(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});
  let message;page.once('dialog',d=>{message=d.message();return d.dismiss()});await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();assert.equal(message,require('../data/studio-game-signout-confirm.json').vi);assert.equal(writes,1);
  await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');await inputs.nth(1).fill('Fresh game');await inputs.nth(2).fill('https://example.invalid/game');await inputs.nth(3).fill('https://example.invalid/img');await form.locator('textarea').fill('Test');
  await form.getByRole('button',{name:'Thử tải lại'}).click();await page.getByRole('heading',{name:'Fresh game'}).waitFor();assert.equal(await page.getByText('Không xác định được kết quả gửi.',{exact:false}).count(),1);assert.equal(await inputs.nth(1).inputValue(),'Fresh game');assert.equal(writes,1);assert.equal(reads,2);await form.getByRole('button',{name:/Tôi đã kiểm tra/}).click();assert.equal(await form.getByRole('button',{name:'Gửi chờ duyệt'}).isEnabled(),true);assert.equal(writes,1);

 }finally{await context?.close();await browser.close()}
});

test('stalled submission becomes uncertain and cannot resend automatically',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held;
 try{context=await browser.newContext();let writes=0;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const user={id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fake',user}})}
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(u.pathname==='/rest/v1/game9k_submissions'&&req.method()==='POST'){writes++;held=route;return}
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return route.fulfill({status:200,headers,json:[require('./helpers/fictional-studio-profile')(uid)]});
   if(u.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');
  const form=page.locator('form.studio-form'),inputs=form.locator('input');await inputs.nth(1).fill('Game');await inputs.nth(2).fill('https://example.invalid/game');await inputs.nth(3).fill('https://example.invalid/img');await form.locator('textarea').fill('Test');await form.getByRole('button',{name:'Gửi chờ duyệt'}).click();
  await page.getByText('Không xác định được kết quả gửi.',{exact:false}).waitFor({timeout:26000});assert.equal(writes,1);assert.equal(await inputs.nth(1).inputValue(),'Game');assert.equal(await form.getByRole('button',{name:'Gửi chờ duyệt'}).isDisabled(),true);assert.equal(await form.getByRole('button',{name:/Tôi đã kiểm tra/}).isDisabled(),true);await held?.fulfill({status:201,body:''}).catch(()=>{});assert.equal(await page.getByText('Đã gửi hồ sơ chờ admin duyệt.').count(),0);
 }finally{await context?.close();await browser.close()}
});
