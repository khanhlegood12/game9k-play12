'use strict';
// Fictional intercepted registrations only; no live requests.
const {test}=require('node:test'),assert=require('node:assert/strict');const endpoint=process.env.FAMILY_TEST_STUDIO_URL,executable=process.env.FAMILY_TEST_CHROMIUM;
const uid='11111111-1111-4111-8111-111111111111',a='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333';
const jwt=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'signature'].join('.');
test('contact search filters loaded registrations and combines with round before pagination',{skip:!endpoint||!executable,timeout:30000},async()=>{
 const origin=new URL(endpoint);assert.equal(origin.protocol,'http:');assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.pathname,'/');assert.equal(origin.search,'');assert.equal(origin.hash,'');
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});let context,reads=0,writes=0;
 try{
  context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort());
  await context.route('https://project.invalid/**',route=>{const req=route.request(),u=new URL(req.url()),headers={'content-type':'application/json','access-control-allow-origin':'*'},json=value=>route.fulfill({status:200,headers,json:value});
   if(u.pathname==='/auth/v1/token')return json({access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'fictional',user:{id:uid,aud:'authenticated',role:'authenticated',email:'a@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}});
   if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
   if(u.pathname==='/rest/v1/rpc/game9k_is_admin')return json(true);
   if(u.pathname==='/rest/v1/game9k_funding_rounds')return json([a,b].map((id,i)=>({id,studio_name:'Studio',game_title:'Game '+i,version:'v1',description:'Sample',status:'open',created_at:'2026-01-01T00:00:00Z'})));
   if(u.pathname==='/rest/v1/game9k_funding_interest'){reads++;return json([...Array.from({length:9},(_,i)=>({id:'a'+i,round_id:a,contact:`alpha${i}@example.invalid`,message:'',created_at:'2026-01-01T00:00:00Z'})),{id:'b',round_id:b,contact:'Alpha-extra@example.invalid',message:'',created_at:'2026-01-01T00:00:00Z'}])}
   if(req.method()!=='GET')writes++;if(u.pathname.startsWith('/rest/v1/'))return json([]);return route.fulfill({status:404,headers,json:{}});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);await page.addInitScript(()=>localStorage.setItem('playcombo-language','vi'));await page.goto(origin.origin+'/funding/');async function login(){await page.locator('details.auth-email summary').click();await page.getByLabel('Email',{exact:true}).fill('a@example.invalid');await page.getByLabel('Mật khẩu',{exact:true}).fill('fictional-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click()};await login();
  const search=page.getByLabel('Tìm theo email liên hệ'),filter=page.getByLabel('Lọc đăng ký theo đợt'),cards=page.locator('.funding-registration');await cards.first().waitFor();let before=reads;await page.getByRole('navigation',{name:'Phân trang đăng ký quan tâm'}).getByRole('button',{name:'Sau'}).click();await search.fill(' ALPHA ');await cards.first().getByText('alpha0@example.invalid').waitFor();assert.equal(await cards.count(),8);await filter.selectOption(b);await cards.first().getByText('Alpha-extra@example.invalid').waitFor();assert.equal(await cards.count(),1);await search.fill('does-not-exist');await page.getByText('Không có đăng ký phù hợp với bộ lọc.').waitFor();assert.equal(await cards.count(),0);assert.equal(reads,before);assert.equal(writes,0);
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục với Google'}).waitFor();await login();await cards.first().waitFor();assert.equal(await search.inputValue(),'');assert.equal(await filter.inputValue(),'');assert.equal(writes,0);
 }finally{await context?.close();await browser.close()}
});
