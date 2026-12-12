'use strict';
// All identities and HTTP responses are fictional; network traffic is intercepted.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',rev='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('admin profile review cannot start while parent access refresh is pending',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,hold=false,held,started,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin'){if(hold){held=route;started();return}return json(true)}
   if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions')return route.fulfill({status:400,headers,json:{message:'offline'}});
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return json([{id,user_id:uid,name:'Studio fictional',description:'Example',website:null,status:'pending',revision:rev,reason:null,updated_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/rpc/game9k_review_studio_profile'){writes++;return json(null)}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Quản lý studio',exact:true})}),approve=panel.getByRole('button',{name:'Duyệt hồ sơ'}),warning=page.getByRole('status').filter({hasText:'Không tải được hồ sơ:'});await warning.first().waitFor();await approve.waitFor();
  hold=true;const began=new Promise(resolve=>started=resolve);await page.evaluate(()=>{const original=window.confirm;window.confirm=()=>{window.confirm=original;const status=[...document.querySelectorAll('[role=status]')].find(el=>el.textContent.includes('Không tải được hồ sơ:'));status.querySelector('button').click();return true}});await approve.click();await began;await page.waitForTimeout(200);assert.equal(writes,0);
  hold=false;await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'false'});await page.getByText('Tài khoản này không có quyền admin.').waitFor();assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
