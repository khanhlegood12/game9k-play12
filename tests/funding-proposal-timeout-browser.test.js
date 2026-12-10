'use strict';
// Fictional intercepted requests only; no production data.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',game='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('stalled proposal submission preserves draft, uncertainty and single request',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0,held,started,failRead=false;const sent=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_submissions')return json([{id:game,studio_user_id:uid,studio_name:'Studio',titolo:'Game',url:'https://example.invalid/game',img:'https://example.invalid/img',desc:'Example',categoria:'puzzle',status:'pending',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_proposals'){reads++;if(failRead)return route.fulfill({status:400,headers,json:{message:'offline'}});return json([])}
   if(u.pathname==='/rest/v1/rpc/game9k_submit_funding_proposal'){writes++;held=route;started();return}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Đề xuất gọi vốn theo phiên bản'})});await panel.getByLabel('Chọn game').selectOption(game);await panel.getByLabel('Phiên bản').fill('v1');await panel.getByLabel('Mô tả gọi vốn').fill('Draft');await page.clock.install();const submit=panel.getByRole('button',{name:'Gửi để duyệt'});await submit.click();await sent;assert.equal(writes,1);assert.equal(await submit.isDisabled(),true);
  await page.clock.fastForward(20001);await panel.getByText('Không xác định được kết quả gửi.',{exact:false}).waitFor();assert.equal(await submit.isDisabled(),true);assert.equal(await panel.getByLabel('Phiên bản').inputValue(),'v1');assert.equal(await panel.getByLabel('Mô tả gọi vốn').inputValue(),'Draft');
  const unlock=panel.getByRole('button',{name:'Tôi đã kiểm tra và chấp nhận nguy cơ gửi trùng; mở khóa biểu mẫu'});assert.equal(await unlock.isDisabled(),true);await panel.locator('form').evaluate(e=>e.requestSubmit());assert.equal(writes,1);
  await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:'33333333-3333-4333-8333-333333333333'}).catch(()=>{});
  failRead=true;await panel.getByRole('button',{name:'Tải lại danh sách'}).click();await panel.getByText('Không thể tải. Thử lại.').waitFor();assert.equal(await unlock.isDisabled(),true);assert.equal(await submit.isDisabled(),true);
  failRead=false;await panel.getByRole('button',{name:'Tải lại danh sách'}).click();await unlock.waitFor({state:'visible'});await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Tôi đã kiểm tra và chấp nhận nguy cơ gửi trùng; mở khóa biểu mẫu'&&!b.disabled));assert.equal(await submit.isDisabled(),true);assert.equal(writes,1);assert.ok(reads>=3);await unlock.click();assert.equal(await submit.isEnabled(),true);
  // A later explicit attempt remains fictional; sign-out cancels its local wait.
  const sentAgain=new Promise(resolve=>started=resolve);await submit.click();await sentAgain;assert.equal(writes,2);await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:'33333333-3333-4333-8333-333333333333'}).catch(()=>{});await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await panel.getByLabel('Chọn game').waitFor();assert.equal(await panel.getByText('Không xác định được kết quả gửi.',{exact:false}).count(),0);assert.equal(await panel.getByLabel('Phiên bản').inputValue(),'');assert.equal(writes,2);
 }finally{await context?.close();await browser.close()}
});
