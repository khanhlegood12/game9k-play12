'use strict';
// Mock HTTP only: no production requests or actual registrations.
const {test}=require('node:test'),assert=require('node:assert/strict');const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',round='22222222-2222-4222-8222-222222222222';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('admin refreshes interest list without writes and sees warning for retained stale records',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,reads=0,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([{id:round,studio_name:'Studio',game_title:'Game',version:'v1',description:'Sample',status:'open',created_at:'2026-01-01T00:00:00Z'}]);
   if(u.pathname==='/rest/v1/game9k_funding_interest'){reads++;if(reads===3)return route.fulfill({status:400,headers,json:{message:'fictional failure'}});return json((reads===1?['old']:['new','old']).map(id=>({id,round_id:round,contact:id+'@example.invalid',message:'Sample',created_at:'2026-01-01T00:00:00Z'})))}
   if(req.method()!=='GET')writes++;if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  const cards=page.locator('.funding-registration'),filter=page.getByLabel('Lọc đăng ký theo đợt'),refresh=page.getByRole('button',{name:'Tải lại danh sách Funding'});await cards.first().getByText('old@example.invalid').waitFor();await filter.selectOption(round);await refresh.click();await cards.first().getByText('new@example.invalid').waitFor();assert.equal(await filter.inputValue(),round);assert.equal(await cards.count(),2);
  await refresh.click();await page.getByText('Danh sách bên dưới có thể đã cũ.',{exact:false}).waitFor();assert.equal(await cards.count(),2);assert.equal(await filter.inputValue(),round);assert.equal(writes,0);const finalRead=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/game9k_funding_interest'&&r.request().method()==='GET');await refresh.click();await finalRead;await page.getByText('Danh sách bên dưới có thể đã cũ.',{exact:false}).waitFor({state:'hidden'});await cards.first().getByText('new@example.invalid').waitFor();assert.equal(reads,4);assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
