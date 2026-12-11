'use strict';
// Optional local-only browser regression test. Start Next with
// NEXT_PUBLIC_SUPABASE_URL=https://project.invalid and a dummy public key,
// then set FAMILY_TEST_STUDIO_URL=http://127.0.0.1:<port> and
// FAMILY_TEST_CHROMIUM=/path/to/chromium. The fake API is fully intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const users={'a@example.invalid':'11111111-1111-4111-8111-111111111111','b@example.invalid':'22222222-2222-4222-8222-222222222222'};
const jwt=id=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('stalled old Studio list cannot block or overwrite a new account list',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let held,started;const begun=new Promise(r=>started=r);
  await context.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===origin.origin ? route.continue() : route.abort()});
  await context.route('https://project.invalid/**',async route=>{
   const request=route.request(),url=new URL(request.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(url.pathname==='/auth/v1/token'){const body=JSON.parse(request.postData()||'{}'),id=users[body.email];assert.ok(id);const user={id,aud:'authenticated',role:'authenticated',email:body.email,app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt(id),token_type:'bearer',expires_in:3600,refresh_token:'fake-refresh',user}})}
   if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
   if(url.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(url.pathname==='/rest/v1/game9k_submissions'&&request.method()==='GET'){
    const id=url.searchParams.get('studio_user_id');if(id==='eq.'+users['a@example.invalid']){held=route;started();return}
    if(id==='eq.'+users['b@example.invalid'])return route.fulfill({status:200,headers,json:[{id:'b-item',studio_name:'Studio B',titolo:'B private game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'B',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]});
   }
   if(url.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});
   return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');
  const login=async email=>{await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByText(email,{exact:true}).waitFor()};
  await login('a@example.invalid');await begun;await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();await login('b@example.invalid');await page.getByRole('heading',{name:'B private game'}).waitFor();await page.locator('#studio-submissions .studio-list-loading').waitFor({state:'detached'});
  await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[{id:'a-item',studio_name:'Studio A',titolo:'A stale game',url:'https://example.invalid/a',img:'https://example.invalid/a.png',desc:'A',categoria:'puzzle',status:'pending'}]});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await page.getByText('A stale game',{exact:true}).count(),0);assert.equal(await page.getByRole('heading',{name:'B private game'}).count(),1);
 }finally{await context?.close();await browser.close()}
});

test('current Studio timeout exposes retry and rejects a late response',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context;
 try{
  context=await browser.newContext();let held,started,attempts=0;const begun=new Promise(r=>started=r);
  await context.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===origin.origin ? route.continue() : route.abort()});
  await context.route('https://project.invalid/**',async route=>{
   const request=route.request(),url=new URL(request.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'};
   if(url.pathname==='/auth/v1/token'){const body=JSON.parse(request.postData()||'{}'),id=users[body.email];assert.ok(id);const user={id,aud:'authenticated',role:'authenticated',email:body.email,app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};return route.fulfill({status:200,headers,json:{access_token:jwt(id),token_type:'bearer',expires_in:3600,refresh_token:'fake-refresh',user}})}
   if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
   if(url.pathname==='/rest/v1/rpc/game9k_is_admin')return route.fulfill({status:200,headers,body:'false'});
   if(url.pathname==='/rest/v1/game9k_submissions'&&request.method()==='GET'){
    const id=url.searchParams.get('studio_user_id');if(id==='eq.'+users['a@example.invalid']){ if(++attempts===1){held=route;started();return} return route.fulfill({status:200,headers,json:[{id:'new-item',studio_name:'Studio A',titolo:'Fresh game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'A',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]}); }
    if(id==='eq.'+users['b@example.invalid'])return route.fulfill({status:200,headers,json:[{id:'b-item',studio_name:'Studio B',titolo:'B private game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'B',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]});
   }
   if(url.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers,body:'[]'});
   return route.fulfill({status:404,headers,body:'{}'});
  });
  const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');
  const login=async email=>{await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByText(email,{exact:true}).waitFor()};
  await login('a@example.invalid');await begun;
  await page.getByText('Quá thời gian tải. Vui lòng thử lại.',{exact:false}).waitFor({timeout:27000});
  await page.locator('#studio-submissions .studio-list-loading').waitFor({state:'detached'});
  await page.locator('#studio-submissions p.studio-message--error').filter({hasText:'Không tải được hồ sơ:'}).getByRole('button',{name:'Thử tải lại'}).click();await page.getByRole('heading',{name:'Fresh game'}).waitFor();
  await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[{id:'old-item',studio_name:'Studio A',titolo:'Late game',url:'https://example.invalid/a',img:'https://example.invalid/a.png',desc:'A',categoria:'puzzle',status:'pending'}]}).catch(()=>{});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await page.getByText('Late game',{exact:true}).count(),0);assert.equal(await page.getByRole('heading',{name:'Fresh game'}).count(),1);

 }finally{await context?.close();await browser.close()}
});
