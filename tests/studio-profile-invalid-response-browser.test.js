'use strict';
// Isolated intercepted fictional traffic; never a production write.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',rev='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
for(const [kind,response] of [['save',null],['save','not-a-uuid'],['save',other],['submit',true],['review',true]])test(`malformed ${kind} profile RPC result is uncertain (${JSON.stringify(response)})`,{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,reads=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(kind==='review');
   if(u.pathname==='/rest/v1/game9k_studio_profiles'){reads++;const row={id,user_id:uid,name:'Studio A',description:'Original',website:null,status:kind==='review'?'pending':'draft',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'};return json(kind==='review'?[row]:row)}
   if(u.pathname===`/rest/v1/rpc/game9k_${kind==='save'?'save':kind==='submit'?'submit':'review'}_studio_profile`){writes++;return json(response)}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+(kind==='review'?'/admin/review/':'/studio/'));await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:kind==='review'?'Quản lý studio':'Hồ sơ studio',exact:true})});let action;
  if(kind==='review'){action=panel.locator('article').filter({has:page.getByRole('heading',{name:'Studio A',exact:true})}).getByRole('button',{name:'Duyệt hồ sơ',exact:true});page.once('dialog',d=>d.accept());await action.click()}
  else if(kind==='submit'){action=panel.getByRole('button',{name:'Gửi admin duyệt hồ sơ',exact:true});await action.click()}
  else{await panel.getByLabel('Mô tả studio').fill('Local draft');action=panel.getByRole('button',{name:'Lưu thay đổi'});await action.click()}
  const warning=panel.getByRole('status').filter({hasText:'Không xác định được kết quả thao tác hồ sơ.'});await warning.waitFor();assert.equal(writes,1);assert.equal(await action.isDisabled(),true);
  if(kind==='save')assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'Local draft');
  await panel.getByRole('button',{name:'Làm mới danh sách',exact:true}).click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Tôi đã kiểm tra và chấp nhận yêu cầu trước vẫn có thể hoàn tất; mở khóa thao tác'&&!b.disabled));assert.ok(reads>=2);assert.equal(writes,1);assert.equal(await warning.isVisible(),true);
  if(kind==='save')assert.equal(await panel.getByLabel('Mô tả studio').inputValue(),'Local draft');
 }finally{await context?.close();await browser.close()}
});
