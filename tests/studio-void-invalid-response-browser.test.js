'use strict';
// Fictional intercepted traffic only, never a remote write.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
for(const kind of ['reject','review','close'])test(`malformed ${kind} void result stays uncertain and does not retry`,{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions'){reads++;return json([{id,studio_name:'Studio A',titolo:'Game A',url:'https://example.invalid/a',img:'https://example.invalid/img',desc:'Test',categoria:'puzzle',status:'pending',pr_url:null,created_at:'2026-01-01T00:00:00Z'}])}
   if(u.pathname==='/rest/v1/game9k_funding_proposals'){reads++;return json([{id,submission_id:'game-a',studio_user_id:uid,studio_name:'Studio A',game_title:'Game A',version:'v1',description:'Example',status:'pending',created_at:'2026-01-01T00:00:00Z'}])}
   if(u.pathname==='/rest/v1/game9k_funding_rounds'){reads++;return json([{id,studio_name:'Studio A',game_title:'Game A',version:'v1',description:'Example',status:'open',created_at:'2026-01-01T00:00:00Z'}])}
   if(['/rest/v1/rpc/game9k_reject_submission','/rest/v1/rpc/game9k_review_funding_proposal','/rest/v1/rpc/game9k_close_funding_round'].includes(u.pathname)){writes++;return json({unexpected:true})}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);page.on('dialog',dialog=>dialog.accept());await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+(kind==='close'?'/funding/':'/admin/review/'));await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  let action,warning,refresh;
  if(kind==='reject'){
   const card=page.locator('article.studio-card').filter({has:page.getByRole('heading',{name:'Game A · Studio A'})});await card.locator('details.review-rejection summary').click();await card.locator('textarea').fill('Reason');action=card.getByRole('button',{name:'Từ chối có lý do'});await action.click();warning=page.getByText('Không xác định được kết quả từ chối.',{exact:false});refresh=page.getByRole('button',{name:'Thử tải lại'});await warning.waitFor();assert.equal(await card.locator('textarea').inputValue(),'Reason');
  }else if(kind==='review'){
   const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Duyệt đề xuất gọi vốn'})}),card=panel.locator('article').filter({has:page.getByRole('heading',{name:'Game A · v1'})});await card.getByLabel('Lý do từ chối').fill('Reason');action=card.getByRole('button',{name:'Từ chối'});await action.click();warning=panel.getByRole('status').filter({hasText:'Không xác định được kết quả duyệt hoặc từ chối đề xuất này.'});refresh=panel.getByRole('button',{name:'Tải lại danh sách'});await warning.waitFor();assert.equal(await card.getByLabel('Lý do từ chối').inputValue(),'Reason');
  }else{
   const card=page.locator('.funding-round').filter({has:page.getByRole('heading',{name:'Game A · v1'})});action=card.getByRole('button',{name:'Đóng đăng ký quan tâm'});await action.click();warning=page.getByRole('status').filter({hasText:'Không xác định được kết quả đóng đợt.'});refresh=warning.getByRole('button',{name:'Thử tải lại'});await warning.waitFor();
  }
  assert.equal(writes,1);assert.equal(await action.isDisabled(),true);await refresh.click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Tôi đã kiểm tra và chấp nhận')&&!b.disabled));assert.equal(await action.isDisabled(),true);assert.equal(writes,1);assert.ok(reads>=2);assert.equal(await warning.isVisible(),true);
 }finally{await context?.close();await browser.close()}
});
