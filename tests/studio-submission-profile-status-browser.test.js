'use strict';
// Local server and intercepted fictional Supabase traffic only. These tests
// cover the browser gate, not the live database trigger or authorization.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
for(const status of ['draft','pending','approved','rejected','suspended'])test(`Studio submission respects ${status} profile`,{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.ok(origin.port);assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=[];
 try{
  context=await browser.newContext();await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());
  await context.route('https://project.invalid/**',r=>{const req=r.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>r.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return json([{...require('./helpers/fictional-studio-profile')(uid),status}]);
   if(u.pathname==='/rest/v1/game9k_submissions'&&req.method()==='POST'){writes.push(req.postDataJSON());return r.fulfill({status:201,headers,body:''})}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return r.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form'),submit=form.getByRole('button',{name:'Gửi chờ duyệt'});await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');
  if(status!=='suspended')await form.getByText(require('../data/studio-submission-owned-profile.json').vi[1],{exact:false}).waitFor();
  await form.locator('[name=titolo]').fill('Game');await form.locator('[name=url]').fill('https://example.invalid/game');await form.locator('[name=img]').fill('https://example.invalid/image');await form.locator('[name=desc]').fill('Example');
  if(status==='suspended'){
   assert.equal(await submit.isDisabled(),true);await form.evaluate(element=>element.requestSubmit());await page.waitForTimeout(200);assert.equal(writes.length,0);assert.equal(await form.locator('[name=titolo]').inputValue(),'Game');
  }else{
   assert.equal(await submit.isEnabled(),true);await submit.click();await form.getByText('Đã gửi hồ sơ chờ admin duyệt.').waitFor();assert.equal(writes.length,1);assert.equal(writes[0].studio_user_id,uid);assert.equal(writes[0].studio_name,'Studio A');assert.equal(writes[0].titolo,'Game');
  }
 }finally{await context?.close();await browser.close()}
});
