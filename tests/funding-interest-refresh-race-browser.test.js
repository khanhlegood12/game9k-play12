'use strict';
// All backend responses are fictional and intercepted before leaving the browser.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('a just-started refresh fences interest registration until the new round status arrives',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');assert.ok(origin.port);
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,held,started,writes=0,hold=false,closed=false,failed=false;const refreshStarted=new Promise(resolve=>started=resolve);
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin'){if(hold){held=route;started();return}return json(false)}
   if(u.pathname==='/rest/v1/game9k_funding_rounds'){if(failed)return route.fulfill({status:400,headers,json:{message:'offline'}});return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Example',status:closed?'closed':'open',created_at:'2026-01-01T00:00:00Z'}]);}
   if(u.pathname==='/rest/v1/game9k_funding_interest'&&req.method()==='POST'){writes++;return route.fulfill({status:201,headers,body:''})}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const form=page.locator('details.funding-interest'),send=form.getByRole('button',{name:'Đăng ký quan tâm'});await form.locator('summary').click();await form.locator('input').fill('a@example.invalid');await form.locator('textarea').fill('Draft');assert.equal(await send.isEnabled(),true);
  hold=true;await page.evaluate(()=>{const refresh=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tải lại các đợt Funding');const send=document.querySelector('details.funding-interest button');if(!refresh||!send)throw Error('Buttons missing');refresh.click();send.click()});await refreshStarted;
  await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,150)));assert.equal(writes,0);assert.equal(await send.isDisabled(),true);
  hold=false;closed=true;await held.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'false'});await page.getByText('Đã đóng',{exact:true}).waitFor();assert.equal(await page.locator('details.funding-interest').count(),0);assert.equal(writes,0);
  closed=false;await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await page.getByText('Đang mở',{exact:true}).waitFor();await form.locator('summary').click();assert.equal(await form.locator('input').inputValue(),'a@example.invalid');assert.equal(await form.locator('textarea').inputValue(),'Draft');assert.equal(await send.isEnabled(),true);
  failed=true;await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await page.getByText('Không tải được các đợt gọi vốn:',{exact:false}).waitFor();assert.equal(await send.isDisabled(),true);assert.equal(await form.locator('textarea').inputValue(),'Draft');assert.equal(writes,0);
  failed=false;await page.getByRole('button',{name:'Tải lại các đợt Funding'}).click();await page.getByText('Không tải được các đợt gọi vốn:',{exact:false}).waitFor({state:'hidden'});await page.waitForFunction(()=>{const b=document.querySelector('details.funding-interest button');return b&&!b.disabled});assert.equal(await send.isEnabled(),true);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
