'use strict';
// Fictional identities and fully intercepted local browser traffic.
const {test}=require('node:test'),assert=require('node:assert/strict');
const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM,uid='11111111-1111-4111-8111-111111111111';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
const row={id:'fictional-id',studio_name:'Studio',titolo:'Game',url:'https://example.invalid/g',img:'https://example.invalid/i',desc:'Example',categoria:'puzzle',status:'pending',pr_url:null,created_at:'2026-01-01T00:00:00Z'};
test('a refresh begun before an uncertain rejection cannot unlock it',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.ok(origin.port);assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,writes=0,heldWrite,writeStarted,holdRead=false,heldRead,readStarted;
 try{context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const u=new URL(route.request().url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/rpc/game9k_reject_submission'){writes++;heldWrite=route;writeStarted();return}
   if(u.pathname==='/rest/v1/rpc/game9k_admin_submissions'){if(holdRead){heldRead=route;readStarted();return}return json([row])}
   if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>{localStorage.setItem('playcombo-language','vi');window.__fakeChannels=[];window.BroadcastChannel=class{constructor(name){this.name=name;this.listeners=[];window.__fakeChannels.push(this)}addEventListener(type,listener){if(type==='message')this.listeners.push(listener)}removeEventListener(){}postMessage(){}close(){}emit(event,session){for(const listener of this.listeners)listener({data:{event,session}})}}});
  await page.goto(origin.origin+'/admin/review/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const card=page.locator('[data-admin-submission="fictional-id"]');await card.locator('details.review-rejection summary').click();await card.locator('textarea').fill('Fictional reason');const sent=new Promise(resolve=>writeStarted=resolve);await card.getByRole('button',{name:'Từ chối có lý do'}).click();await sent;
  holdRead=true;const reading=new Promise(resolve=>readStarted=resolve);await page.evaluate(uid=>window.__fakeChannels.find(c=>c.name==='sb-project-auth-token').emit('TOKEN_REFRESHED',{user:{id:uid,email:'a@example.invalid'}}),uid);await reading;await heldWrite.fulfill({status:400,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:{message:'fictional response loss'}});holdRead=false;await heldRead.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[row]});
  const unlock=card.getByRole('button',{name:/Tôi đã kiểm tra/});await unlock.waitFor();await page.waitForFunction(()=>{const c=document.querySelector('[data-admin-submission="fictional-id"]'),b=[...(c?.querySelectorAll('button')||[])].find(b=>b.textContent.includes('Thử tải lại'));return b&&!b.disabled});assert.equal(await unlock.isDisabled(),true);assert.equal(writes,1);
  await card.getByRole('button',{name:'Thử tải lại'}).click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Tôi đã kiểm tra')&&!b.disabled));
  // An old enabled button may still exist before React renders an auth refresh.
  // The same-turn click must not clear the synchronous uncertainty fence.
  holdRead=true;const again=new Promise(resolve=>readStarted=resolve);await page.evaluate(uid=>{window.__fakeChannels.find(c=>c.name==='sb-project-auth-token').emit('TOKEN_REFRESHED',{user:{id:uid,email:'a@example.invalid'}});[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Tôi đã kiểm tra'))?.click()},uid);await again;holdRead=false;await heldRead.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*'},json:[row]});await unlock.waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Tôi đã kiểm tra')&&!b.disabled));assert.equal(writes,1);
 }finally{await context?.close();await browser.close()}
});
