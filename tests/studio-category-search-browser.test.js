'use strict';
// Local test server and fictional, fully intercepted Supabase requests only.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('category search keeps the selected value and cannot submit on Enter',{skip:!endpoint||!executable,timeout:45000},async()=>{
 const base=new URL(endpoint);assert.equal(base.protocol,'http:');assert.equal(base.hostname,'127.0.0.1');assert.ok(base.port);assert.equal(base.pathname,'/');assert.equal(base.search,'');assert.equal(base.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=[];
 try{
  context=await browser.newContext({viewport:{width:390,height:844}});await context.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  await context.route('https://project.invalid/**',r=>{const req=r.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=x=>r.fulfill({status:200,headers,json:x});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(false);
   if(u.pathname==='/rest/v1/game9k_studio_profiles')return json([{id:'33333333-3333-4333-8333-333333333333',user_id:uid,name:'Studio A',description:'',website:null,status:'draft',revision:'44444444-4444-4444-8444-444444444444',reason:null,updated_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_submissions'&&req.method()==='POST'){writes.push(req.postDataJSON());return r.fulfill({status:201,headers,body:''})}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return r.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(base.origin+'/studio/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('form.studio-form'),search=form.getByLabel('Tìm thể loại hiện có'),select=form.locator('select');await search.waitFor();await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=studio_name]')?.value==='Studio A');
  assert.equal(await select.inputValue(),'puzzle');await search.fill('the thao');assert.equal(await select.inputValue(),'puzzle');assert.equal(await select.locator('option').count(),2);assert.match(await select.locator('option[value=puzzle]').textContent(),/đang chọn/);await select.selectOption('sports');assert.equal(await select.inputValue(),'sports');
  await search.fill('không có thể loại này');await form.getByText('Không tìm thấy thể loại phù hợp. Lựa chọn hiện tại không thay đổi.').waitFor();assert.equal(await select.inputValue(),'sports');assert.equal(await select.locator('option').count(),1);await search.press('Enter');assert.equal(writes.length,0);
  await form.locator('[name=titolo]').fill('Game');await form.locator('[name=url]').fill('https://example.invalid/game');await form.locator('[name=img]').fill('https://example.invalid/img');await form.locator('[name=desc]').fill('Description');await search.press('Enter');assert.equal(writes.length,0);
  for(const [lang,copy] of Object.entries(require('../data/studio-category-search.json'))){await page.locator('header select').selectOption(lang);await form.getByLabel(copy[0],{exact:true}).waitFor();assert.equal(await select.inputValue(),'sports');assert.equal(await form.locator('[name=titolo]').inputValue(),'Game');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang);assert.equal(writes.length,0)}
  await page.locator('header select').selectOption('en');await form.getByText('No matching categories found. Your current selection has not changed.').waitFor();assert.equal(await select.inputValue(),'sports');assert.equal(await form.locator('[name=titolo]').inputValue(),'Game');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await form.getByRole('button',{name:'Submit for review'}).click();await page.waitForFunction(()=>document.querySelector('form.studio-form input[name=titolo]')?.value==='');assert.equal(writes.length,1);assert.equal(writes[0].categoria,'sports');assert.equal(Object.hasOwn(writes[0],'category-search'),false);assert.equal(await form.locator('[name=category-search]').inputValue(),'');
 }finally{await context?.close();await browser.close()}
});
