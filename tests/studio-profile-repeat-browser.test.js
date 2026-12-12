'use strict';
// All identities and HTTP responses are fictional and intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',rev='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('confirmed profile save cannot be re-entered until a successful refresh',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,profile=null,failRead=false,reads=0,heldWrite,writeStarted;
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_studio_profiles'){reads++;if(failRead)return route.fulfill({status:400,headers,json:{message:'fictional offline'}});return json(profile?[profile]:[])}
   if(u.pathname==='/rest/v1/rpc/game9k_save_studio_profile'){writes++;const b=req.postDataJSON();profile={id,user_id:uid,name:b.p_name,description:b.p_description,website:b.p_website,status:'draft',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'};if(writes===1){heldWrite=route;writeStarted();return}return json(id)}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section.studio-panel').filter({has:page.getByRole('heading',{name:'Hồ sơ studio',exact:true})}),form=panel.locator('form.studio-profile-form');await form.getByLabel('Tên studio').fill('Fictional Studio');const initialReads=reads,sent=new Promise(resolve=>writeStarted=resolve);
  // A same-turn refresh must not start after the write lock is acquired, even
  // before the disabled button has rendered.
  await page.evaluate(()=>{const form=document.querySelector('form.studio-profile-form'),panel=form.closest('section');const previous=window.confirm;window.confirm=()=>true;form.requestSubmit();[...panel.querySelectorAll('button')].find(b=>b.textContent==='Làm mới danh sách').click();window.confirm=previous});await sent;await page.waitForTimeout(150);assert.equal(reads,initialReads);await heldWrite.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:id});await panel.getByText('Đã xác nhận thao tác.',{exact:false}).waitFor();assert.equal(writes,1);
  await form.evaluate(element=>element.requestSubmit());await page.waitForTimeout(200);assert.equal(writes,1);
  // A failed read must not permit a second write; after a validated read the
  // normal editing flow works again without automatically resending anything.
  failRead=true;page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách'}).click();await panel.getByText('Không tải được hồ sơ studio:',{exact:false}).waitFor();assert.equal(writes,1);failRead=false;page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Làm mới danh sách'}).click();await form.getByRole('button',{name:'Gửi admin duyệt hồ sơ'}).waitFor();await form.getByLabel('Tên studio').fill('Updated Studio');await form.getByRole('button',{name:'Lưu thay đổi'}).click();await panel.getByText('Đã xác nhận thao tác.',{exact:false}).waitFor();assert.equal(writes,2);
 }finally{await context?.close();await browser.close()}
});
