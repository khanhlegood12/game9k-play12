'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('admin confirms before closing, uncertain responses do not automatically retry and closed round stays visible',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,closed=false,writes=0,admin=true;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{
   const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(admin);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Example Studio',game_title:'Example Game',version:'v2',description:'Sample',status:closed?'closed':'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/rpc/game9k_close_funding_round'){writes++;assert.deepEqual(req.postDataJSON(),{p_round_id:round,p_expected_admin_id:uid});if(writes===1)return route.fulfill({status:400,headers,json:{message:'fictional timeout'}});closed=true;return json(null)}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const card=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Example Game · v2'})}),close=card.getByRole('button',{name:'Đóng đăng ký quan tâm'});await close.waitFor();page.once('dialog',d=>{assert.match(d.message(),/Example Game · v2/);return d.dismiss()});await close.click();assert.equal(writes,0);
  // A refresh can begin while the native confirmation is open (e.g. from an
  // auth event). Simulate that re-entrancy without any real backend writes.
  admin=false;await page.evaluate(()=>{const original=window.confirm;window.confirm=()=>{window.confirm=original;const refresh=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tải lại các đợt Funding');if(!refresh)throw Error('Refresh missing');refresh.click();return true}});await close.click();await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tải lại các đợt Funding');return b&&!b.disabled});await close.waitFor({state:'hidden'});assert.equal(writes,0);admin=true;await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await close.waitFor({state:'visible'});
  page.once('dialog',d=>d.accept());await close.click();const warning=page.getByRole('status').filter({hasText:'Không xác định được kết quả đóng đợt.'}),unlock=warning.getByRole('button',{name:'Tôi đã kiểm tra và chấp nhận yêu cầu trước vẫn có thể hoàn tất; mở khóa thao tác'});await warning.waitFor();assert.equal(writes,1);assert.equal(await close.isDisabled(),true);assert.equal(await unlock.isDisabled(),true);
  await warning.getByRole('button',{name:'Thử tải lại'}).click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Tôi đã kiểm tra và chấp nhận yêu cầu trước vẫn có thể hoàn tất; mở khóa thao tác'&&!b.disabled));assert.equal(writes,1);assert.equal(await close.isDisabled(),true);await unlock.click();assert.equal(await close.isEnabled(),true);
  page.once('dialog',d=>d.accept());await close.click();await card.getByText('Đã đóng',{exact:true}).waitFor();assert.equal(await close.count(),0);assert.equal(writes,2);assert.equal(await card.getByText('Đã gửi lệnh đóng.').count(),1);
 }finally{await context?.close();await browser.close()}
});
