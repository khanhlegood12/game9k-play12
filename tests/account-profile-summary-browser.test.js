'use strict';
// Intercepted fictional identities; this test does not call a live Supabase project.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL, executable=process.env.FAMILY_TEST_CHROMIUM;
const identities={
 'a@example.invalid':{id:'11111111-1111-4111-8111-111111111111',name:'First fictional name'},
 'b@example.invalid':{id:'22222222-2222-4222-8222-222222222222',name:'Second fictional name',createdAt:'invalid'},
 'c@example.invalid':{id:'33333333-3333-4333-8333-333333333333',name:'Unsafe\u202ename',fallback:'Tên dự phòng',createdAt:'2026-01-01 00:30:00+07'},
 'd@example.invalid':{id:'44444444-4444-4444-8444-444444444444',name:'x'.repeat(201),fallback:'Unsafe\u2067name',sessionEmail:'spoof\u202e@example.invalid'},
 'e@example.invalid':{id:'55555555-5555-4555-8555-555555555555',name:'مرحبا'},
 'f@example.invalid':{id:'66666666-6666-4666-8666-666666666666',name:'N'.repeat(200),sessionEmail:'e'.repeat(307)+'@example.test'},
 'g@example.invalid':{id:'77777777-7777-4777-8777-777777777777',name:'\u200b\u200d',sessionEmail:'\u200b'}
};
function session(email){const item=identities[email],user={id:item.id,aud:'authenticated',role:'authenticated',email:item.sessionEmail ?? email,app_metadata:{provider:'email'},user_metadata:{full_name:item.name,name:item.fallback},created_at:item.createdAt ?? '2026-01-01T00:00:00Z'};const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:item.id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');return {access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user}}
test('account summary follows signed-in session without inventing notifications',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 let logoutFails=false,releaseLogout,notifyLogout,logoutCalls=0;
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token'){const body=req.postDataJSON();return route.fulfill({status:200,headers,json:session(body.email)})}
   if(u.pathname==='/auth/v1/logout'){
    logoutCalls++;if(logoutFails){notifyLogout();return new Promise(resolve=>{releaseLogout=()=>{releaseLogout=null;resolve(route.fulfill({status:400,headers,json:{message:'fictional failure'}}))}})}
    return route.fulfill({status:204,headers,body:''});
   }
   return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/account/');
  const summary=page.locator('section[aria-labelledby="account-personal-heading"]');
  assert.equal(await summary.count(),0);
  async function signIn(email){await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByRole('button',{name:'Đăng xuất',exact:true}).waitFor()}
  await signIn('a@example.invalid');await summary.getByText('First fictional name',{exact:true}).waitFor();assert.equal(await summary.getByText('a@example.invalid',{exact:true}).count(),1);assert.equal(await summary.locator('time').getAttribute('datetime'),'2026-01-01T00:00:00Z');assert.match(await summary.locator('time').innerText(),/UTC$/);await page.getByText('Thông báo chưa khả dụng; hiện không thể xem hoặc đánh dấu đã đọc.').waitFor();assert.equal(await page.getByText('Chưa có thông báo.',{exact:true}).count(),0);
  // The actual SDK listens for same-origin cross-tab auth messages. Inject a
  // malformed fictional event from another channel without contacting Supabase.
  for(const message of [{event:'TOKEN_REFRESHED',session:{user:{}}},{event:'TOKEN_REFRESHED',session:null},{event:'SIGNED_OUT',session:session('b@example.invalid')}]){
   await page.evaluate(message=>{const channel=new BroadcastChannel('sb-project-auth-token');channel.postMessage(message);channel.close()},message);
   await page.getByText('Không thể xác định trạng thái đăng nhập. Vui lòng tải lại trang để thử lại.',{exact:true}).waitFor();assert.equal(await summary.count(),0);assert.equal(await page.locator('section[aria-labelledby="account-studio-heading"]').count(),0);assert.equal(await page.getByText('First fictional name',{exact:true}).count(),0);assert.equal(await page.getByText('Second fictional name',{exact:true}).count(),0);assert.equal(await page.locator('.account-signout').count(),0);assert.equal(await page.getByRole('button',{name:'Tiếp tục với Google'}).count(),0);
   await page.reload();await summary.getByText('First fictional name',{exact:true}).waitFor();
  }
  logoutFails=true;const logoutStarted=new Promise(resolve=>{notifyLogout=resolve});const signOutButton=page.getByRole('button',{name:'Đăng xuất',exact:true});await signOutButton.click();await logoutStarted;assert.equal(await signOutButton.isDisabled(),true);assert.equal(await page.getByRole('status').filter({hasText:'Đang gửi yêu cầu đăng xuất…'}).count(),1);
  const pendingCopy=require('../data/account-signout-pending.json'),uncertainCopy=require('../data/account-signout-uncertain.json');
  await page.setViewportSize({width:320,height:844});for(const [lang,copy] of Object.entries(pendingCopy)){await page.locator('header select').selectOption(lang);await page.getByRole('status').filter({hasText:copy}).waitFor();assert.equal(await page.locator('.account-signout').isDisabled(),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`pending ${lang}`)}
  await page.locator('header select').selectOption('vi');await signOutButton.evaluate(button=>button.click());assert.equal(logoutCalls,1);releaseLogout();await page.getByText('Không thể xác nhận đã đăng xuất. Hãy kiểm tra trạng thái đăng nhập trước khi thử lại.',{exact:true}).waitFor();assert.equal(await signOutButton.isEnabled(),true);assert.equal(await summary.getByText('First fictional name',{exact:true}).count(),1);assert.equal(await page.getByText('fictional failure',{exact:true}).count(),0);assert.equal(await page.getByText('Đang gửi yêu cầu đăng xuất…',{exact:true}).count(),0);logoutFails=false;
  for(const [lang,copy] of Object.entries(uncertainCopy)){await page.locator('header select').selectOption(lang);await page.getByRole('status').filter({hasText:copy}).waitFor();assert.equal(await page.locator('.account-signout').isEnabled(),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`uncertain ${lang}`)}
  await page.locator('header select').selectOption('vi');await page.setViewportSize({width:390,height:844});
  await page.setViewportSize({width:320,height:844});const translations=require('../data/account-profile-summary.json');for(const [lang,t] of Object.entries(translations)){await page.locator('header select').selectOption(lang);await page.getByRole('heading',{name:t.title,exact:true}).waitFor();await page.getByText(t.created,{exact:true}).waitFor();assert.equal(await summary.locator('time').getAttribute('datetime'),'2026-01-01T00:00:00Z');assert.equal(await summary.locator('time bdi').innerText(),'UTC');assert.equal(await summary.locator('time bdi').evaluate(el=>getComputedStyle(el).direction),'ltr');assert.equal(await page.evaluate(()=>document.documentElement.dir),lang==='ar'?'rtl':'ltr');await page.getByText(t.unavailable,{exact:true}).waitFor();const studioPanel=page.locator('section[aria-labelledby="account-studio-heading"]');await studioPanel.getByRole('heading',{name:t.studioTitle,exact:true}).waitFor();await studioPanel.getByText(t.studioHint,{exact:true}).waitFor();assert.equal(await studioPanel.getByRole('link',{name:t.studioLink,exact:true}).getAttribute('href'),'/studio/');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang)}await page.locator('header select').selectOption('vi');await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();assert.equal(await summary.count(),0);assert.equal(await page.locator('section[aria-labelledby="account-studio-heading"]').count(),0);assert.equal(await page.getByText('First fictional name',{exact:true}).count(),0);
  await signIn('b@example.invalid');await summary.getByText('Second fictional name',{exact:true}).waitFor();assert.equal(await summary.getByText('b@example.invalid',{exact:true}).count(),1);assert.equal(await summary.locator('time').count(),0);assert.equal(await summary.getByText('Chưa có thông tin',{exact:true}).count(),1);assert.equal(await page.getByText('First fictional name',{exact:true}).count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();
  await signIn('c@example.invalid');await summary.getByText('Tên dự phòng',{exact:true}).waitFor();assert.equal(await summary.locator('time').getAttribute('datetime'),'2026-01-01T00:30:00+07:00');const expectedUtc=await page.evaluate(()=>new Intl.DateTimeFormat('vi',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date('2025-12-31T17:30:00Z'))+' UTC');assert.equal(await summary.locator('time').innerText(),expectedUtc);assert.equal(await summary.getByText('Unsafe\u202ename',{exact:true}).count(),0);assert.equal(await page.getByText('Second fictional name',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();
  await signIn('d@example.invalid');assert.equal(await summary.getByText('Chưa có thông tin',{exact:true}).count(),2);assert.equal(await summary.getByText('x'.repeat(201),{exact:true}).count(),0);assert.equal(await page.getByText('spoof\u202e@example.invalid',{exact:true}).count(),0);assert.equal(await page.locator('.studio-account bdi').innerText(),'Chưa có thông tin');assert.equal(await page.getByText('Tên dự phòng',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();
  await signIn('e@example.invalid');await summary.getByText('مرحبا',{exact:true}).waitFor();assert.equal(await summary.getByText('e@example.invalid',{exact:true}).count(),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();
  await signIn('f@example.invalid');const longName='N'.repeat(200),longEmail='e'.repeat(307)+'@example.test';assert.equal(longEmail.length,320);
  assert.equal(await summary.getByText(longName,{exact:true}).count(),1);assert.equal(await summary.getByText(longEmail,{exact:true}).count(),1);
  for(const width of [390,320]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`viewport ${width}`)}
  assert.equal(await summary.locator('time').getAttribute('datetime'),'2026-01-01T00:00:00Z');
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();
  await signIn('g@example.invalid');assert.equal(await summary.getByText('Chưa có thông tin',{exact:true}).count(),2);assert.equal(await page.locator('.studio-account bdi').innerText(),'Chưa có thông tin');assert.equal(await page.getByText(longEmail,{exact:true}).count(),0);
  const studioLink=page.locator('section[aria-labelledby="account-studio-heading"]').getByRole('link',{name:'Mở Studio',exact:true});await studioLink.focus();assert.equal(await studioLink.evaluate(el=>document.activeElement===el),true);await page.keyboard.press('Enter');await page.waitForURL('**/studio/');await page.locator('.studio-account bdi').waitFor();assert.equal(await page.locator('.studio-account bdi').innerText(),'Chưa có thông tin');
 }finally{releaseLogout?.();await context?.close();await browser.close()}
});
test('sign-out timeout remains uncertain after a late error response',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,release;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  let notify;const started=new Promise(resolve=>{notify=resolve});let requests=0;
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:session('a@example.invalid')});
   if(u.pathname==='/auth/v1/logout'){requests++;notify();return new Promise(resolve=>{release=()=>{release=null;resolve(route.fulfill({status:400,headers,json:{message:'late fictional error'}}))}})}
   return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/account/');
  await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const button=page.getByRole('button',{name:'Đăng xuất',exact:true});await button.waitFor();await page.clock.install();await button.click();await started;assert.equal(await button.isDisabled(),true);
  await page.clock.fastForward(21000);const warning=page.getByText('Không thể xác nhận đã đăng xuất. Hãy kiểm tra trạng thái đăng nhập trước khi thử lại.',{exact:true});await warning.waitFor();assert.equal(await button.isEnabled(),true);assert.equal(requests,1);assert.equal(await page.getByText('First fictional name',{exact:true}).count(),1);
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/auth/v1/logout');release();await response;await page.evaluate(()=>Promise.resolve());assert.equal(await warning.count(),1);assert.equal(await page.getByText('late fictional error',{exact:true}).count(),0);assert.equal(requests,1);
 }finally{release?.();await context?.close();await browser.close()}
});
test('malformed auth event invalidates a pending sign-out result',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,release;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  let notify,calls=0;const started=new Promise(resolve=>{notify=resolve});
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:session('a@example.invalid')});
   if(u.pathname==='/auth/v1/logout'){calls++;notify();return new Promise(resolve=>{release=()=>{release=null;resolve(route.fulfill({status:400,headers,json:{message:'fictional late failure'}}))}})}
   return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/account/');
  await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const button=page.getByRole('button',{name:'Đăng xuất',exact:true});await button.waitFor();await button.click();await started;assert.equal(await button.isDisabled(),true);
  await page.evaluate(()=>{const channel=new BroadcastChannel('sb-project-auth-token');channel.postMessage({event:'TOKEN_REFRESHED',session:null});channel.close()});
  const unknown=page.getByText('Không thể xác định trạng thái đăng nhập. Vui lòng tải lại trang để thử lại.',{exact:true});await unknown.waitFor();assert.equal(await page.getByText('First fictional name',{exact:true}).count(),0);
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/auth/v1/logout');release();await response;await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,50)));
  assert.equal(await unknown.count(),1);assert.equal(await page.getByText('Không thể xác nhận đã đăng xuất. Hãy kiểm tra trạng thái đăng nhập trước khi thử lại.',{exact:true}).count(),0);assert.equal(calls,1);
  await page.reload();await page.getByText('First fictional name',{exact:true}).waitFor();
 }finally{release?.();await context?.close();await browser.close()}
});

test('unknown auth events hide account until a known event recovers it',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};if(u.pathname==='/auth/v1/token')return route.fulfill({status:200,headers,json:session('a@example.invalid')});return route.fulfill({status:404,headers,json:{}})});
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/account/');
  await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByText('First fictional name',{exact:true}).waitFor();
  const unknown=page.getByText('Không thể xác định trạng thái đăng nhập. Vui lòng tải lại trang để thử lại.',{exact:true});
  for(const payload of [null,session('b@example.invalid')]){
   await page.evaluate(value=>{const c=new BroadcastChannel('sb-project-auth-token');c.postMessage({event:'FUTURE_EVENT',session:value});c.close()},payload);
   await unknown.waitFor();assert.equal(await page.getByText('First fictional name',{exact:true}).count(),0);assert.equal(await page.getByText('Second fictional name',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Tiếp tục với Google'}).count(),0);
   await page.evaluate(value=>{const c=new BroadcastChannel('sb-project-auth-token');c.postMessage({event:'SIGNED_IN',session:value});c.close()},session('a@example.invalid'));
   await page.getByText('First fictional name',{exact:true}).waitFor();assert.equal(await unknown.count(),0);
  }
 }finally{await context?.close();await browser.close()}
});
